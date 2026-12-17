import { isSafeHttpsUrl } from '../utils/adminAuth';

/**
 * Utility to trigger a file download with a specific name.
 * Validates URLs to HTTPS only and handles Cloudinary URL transformations
 * to force download with attachment flag while preventing reverse tabnabbing.
 */
export const downloadFile = async (url, title) => {
    if (!isSafeHttpsUrl(url)) {
        console.warn('Blocked unsafe download URL');
        return;
    }

    const safeUrl = url.trim();
    const cleanTitle = title
        ? title.replace(/[^a-z0-9]/gi, '_').replace(/_{2,}/g, '_').toLowerCase()
        : 'notes-download';
    
    const filename = `${cleanTitle}.pdf`;

    try {
        // Method 1: Browser Blob method (Best for custom filenames if CORS is allowed)
        try {
            const response = await fetch(safeUrl);
            if (response.ok) {
                const blob = await response.blob();
                const blobUrl = window.URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = blobUrl;
                link.download = filename;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                setTimeout(() => window.URL.revokeObjectURL(blobUrl), 100);
                return;
            }
        } catch {
            console.warn('Direct fetch failed (likely CORS), falling back to Cloudinary specific download.');
        }

        // Method 2: Cloudinary fl_attachment method (Safe for CORS/cross-origin)
        const parsed = new URL(safeUrl);
        if (parsed.hostname.toLowerCase() === 'res.cloudinary.com' && safeUrl.includes('/upload/')) {
            const parts = safeUrl.split('/upload/');
            // Use fl_attachment to force download. Removed dn_ as it causes connection errors in some browsers.
            const downloadUrl = `${parts[0]}/upload/fl_attachment/${parts[1]}`;
            
            const link = document.createElement('a');
            link.href = downloadUrl;
            link.setAttribute('download', filename);
            link.setAttribute('rel', 'noopener noreferrer');
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            return;
        }

        // Method 3: Final Fallback (may not have custom filename)
        const link = document.createElement('a');
        link.href = safeUrl;
        link.setAttribute('download', filename);
        link.setAttribute('target', '_blank');
        link.setAttribute('rel', 'noopener noreferrer');
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    } catch (error) {
        console.error('Download error:', error);
        window.open(safeUrl, '_blank', 'noopener,noreferrer');
    }
};
