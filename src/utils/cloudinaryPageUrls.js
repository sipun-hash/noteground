export const MAX_DISCOVERY_PAGES = 500;

/**
 * Checks whether a URL points to a Cloudinary-hosted PDF upload capable of pg_N transforms.
 */
export function isCloudinaryPdfUrl(fileURL) {
    return typeof fileURL === 'string' && fileURL.includes('/upload/') && /\.pdf($|\?)/i.test(fileURL);
}

/**
 * Builds a Cloudinary raster page URL (pg_N) for a PDF upload, returning null for missing
 * or non-PDF URLs so page discovery cannot spin infinitely.
 */
export function buildCloudinaryPageUrl(fileURL, pageNum = 1, transform = 'w_900,c_limit,q_auto,f_auto') {
    if (!isCloudinaryPdfUrl(fileURL)) return null;
    const safePage = Math.max(1, Number(pageNum) || 1);
    return fileURL
        .replace(/\.pdf($|\?)/i, '.jpg$1')
        .replace('/upload/', `/upload/${transform},pg_${safePage}/`);
}
