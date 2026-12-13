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

const CLOUD_NAME    = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
const UPLOAD_PRESET = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;
const CLOUDINARY_URL = `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/upload`;

// Dev-time validation
if (import.meta.env.DEV && (!CLOUD_NAME || !UPLOAD_PRESET)) {
  console.error(
    '[cloudinary.js] Missing VITE_CLOUDINARY_CLOUD_NAME or VITE_CLOUDINARY_UPLOAD_PRESET.\n' +
    'Copy .env.example → .env and fill in your values.'
  );
}

export const uploadToCloudinary = async (file, onProgress) => {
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
        return {
            url: response.data.secure_url,
            publicId: response.data.public_id,
            pages: response.data.pages || 1,
        };
    } catch (error) {
        console.error('Cloudinary Upload Error:', error);
        throw error;
    }
};

