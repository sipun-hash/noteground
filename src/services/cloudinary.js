import axios from 'axios';

// ─── Security Note ─────────────────────────────────────────────────────────
// ✅ SAFE in frontend:  Cloud Name + Unsigned Upload Preset name
// ❌ NEVER in frontend: API Key, API Secret (those are server-side only)
//
// An unsigned preset allows uploads without authentication — it is designed
// for client-side use and does NOT expose your Cloudinary account credentials.
// Restrict what the preset allows via Cloudinary Console:
//   Settings → Upload → Upload Presets → your preset
//   → Allowed formats: pdf  |  Max file size: 5 MB
// ──────────────────────────────────────────────────────────────────────────

const CLOUD_NAME    = import.meta.env?.VITE_CLOUDINARY_CLOUD_NAME;
const UPLOAD_PRESET = import.meta.env?.VITE_CLOUDINARY_UPLOAD_PRESET;
const CLOUDINARY_URL = `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/upload`;
const MIN_PDF_BYTES = 100;

// Dev-time validation
if (import.meta.env?.DEV && (!CLOUD_NAME || !UPLOAD_PRESET)) {
  console.error(
    '[cloudinary.js] Missing VITE_CLOUDINARY_CLOUD_NAME or VITE_CLOUDINARY_UPLOAD_PRESET.\n' +
    'Copy .env.example → .env and fill in your values.'
  );
}

/**
 * Verifies a candidate upload is a genuine non-trivial PDF before calling Cloudinary.
 */
export const validatePdfUploadFile = async (file) => {
    if (!file || typeof file.size !== 'number' || file.size < MIN_PDF_BYTES) {
        throw new Error('Invalid PDF: file is empty or too small.');
    }
    const nameLower = String(file.name || '').toLowerCase();
    const mimeLower = String(file.type || '').toLowerCase();
    if (!nameLower.endsWith('.pdf') && mimeLower !== 'application/pdf') {
        throw new Error('Only genuine PDF documents (.pdf) are allowed.');
    }
    if (typeof file.slice === 'function') {
        const headerBytes = new Uint8Array(await file.slice(0, 5).arrayBuffer());
        const headerText = String.fromCharCode(...headerBytes);
        if (headerText !== '%PDF-') {
            throw new Error('Selected file is not a valid PDF document.');
        }
    }
};

export const isExpectedCloudinaryPdfUrl = (url, cloudName = CLOUD_NAME) => {
    if (typeof url !== 'string' || !cloudName) return false;
    const escapedCloud = cloudName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`^https://res\\.cloudinary\\.com/${escapedCloud}/(image|raw)/upload/[^\\s?#]+\\.pdf$`, 'i').test(url);
};

export const uploadToCloudinary = async (file, onProgressOrOptions, maybeOptions = {}) => {
    const onProgress = typeof onProgressOrOptions === 'function' ? onProgressOrOptions : undefined;
    const options = typeof onProgressOrOptions === 'object' && onProgressOrOptions !== null
        ? onProgressOrOptions
        : maybeOptions;

    if (options.expectPdf) {
        await validatePdfUploadFile(file);
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('upload_preset', UPLOAD_PRESET);

    try {
        const response = await axios.post(CLOUDINARY_URL, formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
            onUploadProgress: (progressEvent) => {
                if (onProgress && progressEvent.total) {
                    const percentCompleted = Math.round((progressEvent.loaded * 100) / progressEvent.total);
                    onProgress(percentCompleted);
                }
            }
        });
        const secureUrl = response?.data?.secure_url;
        if (options.expectPdf && !isExpectedCloudinaryPdfUrl(secureUrl)) {
            throw new Error('Upload rejected: storage did not return a valid PDF delivery URL.');
        }
        return {
            url: secureUrl,
            publicId: response.data.public_id,
            pages: response.data.pages || 1,
        };
    } catch (error) {
        console.error('Cloudinary Upload Error:', error);
        throw error;
    }
};

