/**
 * Pure helper utilities for Split PDF page ranges, filenames, and output metadata.
 */

export function sanitizeOutputFilename(rawName, fallback = 'document') {
    const safeChars = Array.from(String(rawName || ''))
        .map((ch) => (ch.charCodeAt(0) < 32 ? '_' : ch))
        .join('');
    const stripped = safeChars
        .replace(/[<>:"/\\|?*]/g, '_')
        .replace(/\s+/g, ' ')
        .replace(/^[.\s]+|[.\s]+$/g, '');
    return stripped || fallback;
}

export function hasReversedPageRange(text) {
    if (!text) return false;
    const segments = String(text).replace(/\s+/g, '').split(',');
    for (const segment of segments) {
        if (!segment || !segment.includes('-')) continue;
        const [startStr, endStr] = segment.split('-');
        const start = parseInt(startStr, 10);
        const end = parseInt(endStr, 10);
        if (!Number.isNaN(start) && !Number.isNaN(end) && start > end) {
            return true;
        }
    }
    return false;
}

export function parsePageRange(text, maxPages) {
    const activePages = new Set();
    const limit = Math.max(0, Number(maxPages) || 0);
    if (!text || limit === 0) return activePages;

    const segments = String(text).replace(/\s+/g, '').split(',');
    for (const segment of segments) {
        if (!segment) continue;
        if (segment.includes('-')) {
            const [startStr, endStr] = segment.split('-');
            const start = parseInt(startStr, 10);
            const end = parseInt(endStr, 10);
            if (!Number.isNaN(start) && !Number.isNaN(end) && start <= end) {
                const s = Math.max(1, start);
                const e = Math.min(limit, end);
                for (let i = s; i <= e; i++) {
                    activePages.add(i);
                }
            }
        } else {
            const val = parseInt(segment, 10);
            if (!Number.isNaN(val) && val >= 1 && val <= limit) {
                activePages.add(val);
            }
        }
    }
    return activePages;
}

export function formatPageRangeString(pagesSet) {
    if (!pagesSet) return '';
    const sortedPages = Array.from(pagesSet)
        .filter((n) => Number.isFinite(n) && n >= 1)
        .sort((a, b) => a - b);

    if (sortedPages.length === 0) return '';

    const ranges = [];
    let start = sortedPages[0];
    let end = sortedPages[0];

    for (let i = 1; i <= sortedPages.length; i++) {
        if (i < sortedPages.length && sortedPages[i] === end + 1) {
            end = sortedPages[i];
        } else {
            ranges.push(start === end ? `${start}` : `${start}-${end}`);
            if (i < sortedPages.length) {
                start = sortedPages[i];
                end = sortedPages[i];
            }
        }
    }

    return ranges.join(', ');
}

export function buildSplitOutputFilename(rawName, ext = 'pdf', fallback = 'split_document') {
    const safeExt = ext === 'zip' ? 'zip' : 'pdf';
    const base = sanitizeOutputFilename(
        String(rawName || '').trim().replace(/\.(pdf|zip)$/i, ''),
        fallback
    );
    return safeExt === 'zip' && !base.endsWith('_pages') ? `${base}_pages.zip` : `${base}.${safeExt}`;
}
