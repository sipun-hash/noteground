/**
 * Helper utilities for fast, safe client-side PDF merge preparation and state management.
 */

export function isPdfFile(file) {
    if (!file) return false;
    const type = typeof file.type === 'string' ? file.type.toLowerCase() : '';
    const name = typeof file.name === 'string' ? file.name.toLowerCase() : '';
    return type === 'application/pdf' || type === 'application/x-pdf' || name.endsWith('.pdf');
}

export function computeThumbnailScale(pageWidth, targetWidth = 260) {
    const safeWidth = Number(pageWidth) > 0 ? Number(pageWidth) : 595;
    const raw = targetWidth / safeWidth;
    return Number(Math.min(1, Math.max(0.38, raw)).toFixed(3));
}

export function reorderPagesByFileOrder(currentPages, reorderedFiles) {
    const pagesByFile = new Map();
    for (const page of currentPages) {
        const list = pagesByFile.get(page.fileId);
        if (list) list.push(page);
        else pagesByFile.set(page.fileId, [page]);
    }

    const sortedPages = [];
    for (const fileObj of reorderedFiles) {
        const group = pagesByFile.get(fileObj.id);
        if (group) sortedPages.push(...group);
    }
    return sortedPages;
}

export function formatBytesCompact(bytes) {
    const safe = Number(bytes) || 0;
    if (safe < 1024 * 1024) {
        return `${Math.max(1, Math.round(safe / 1024))} KB`;
    }
    return `${(safe / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Generates up to 4 clean, strictly-smaller target size preset pills scaled to the
 * uploaded file's size (avoiding useless 100 KB+ presets on small 27 KB files).
 */
export function buildSmartSizePresets(originalBytes) {
    const safeBytes = Number(originalBytes) || 0;
    if (safeBytes <= 0) {
        return [
            { val: '100', unit: 'KB', label: '100 KB' },
            { val: '200', unit: 'KB', label: '200 KB' },
            { val: '500', unit: 'KB', label: '500 KB' },
            { val: '1', unit: 'MB', label: '1 MB' }
        ];
    }

    const origKb = safeBytes / 1024;
    const ratios = [0.25, 0.45, 0.65, 0.85];
    const seen = new Set();
    const presets = [];

    for (const ratio of ratios) {
        const rawKb = origKb * ratio;
        let val;
        let unit;
        let approxBytes;

        if (rawKb >= 1024) {
            const rawMb = rawKb / 1024;
            const roundedMb = rawMb >= 5
                ? Math.round(rawMb)
                : Number((Math.round(rawMb * 2) / 2).toFixed(1));
            const finalMb = Math.max(1, roundedMb);
            if (finalMb * 1024 * 1024 >= safeBytes * 0.96) continue;
            val = String(finalMb);
            unit = 'MB';
            approxBytes = finalMb * 1024 * 1024;
        } else {
            let roundedKb;
            if (rawKb < 40) {
                roundedKb = Math.max(2, Math.round(rawKb));
            } else if (rawKb < 100) {
                roundedKb = Math.max(5, Math.round(rawKb / 5) * 5);
            } else if (rawKb < 400) {
                roundedKb = Math.round(rawKb / 25) * 25;
            } else {
                roundedKb = Math.round(rawKb / 50) * 50;
            }

            if (roundedKb * 1024 >= safeBytes * 0.96) {
                roundedKb = Math.max(2, Math.floor(origKb * 0.92));
            }
            if (roundedKb <= 1 || roundedKb * 1024 >= safeBytes) continue;
            val = String(roundedKb);
            unit = 'KB';
            approxBytes = roundedKb * 1024;
        }

        const key = `${val}-${unit}`;
        if (!seen.has(key) && approxBytes < safeBytes) {
            seen.add(key);
            presets.push({ val, unit, label: `${val} ${unit}` });
        }
    }

    if (presets.length === 0 && safeBytes > 2048) {
        const halfKb = Math.max(1, Math.floor(origKb * 0.5));
        const eightyKb = Math.max(halfKb + 1, Math.floor(origKb * 0.8));
        if (halfKb * 1024 < safeBytes) {
            presets.push({ val: String(halfKb), unit: 'KB', label: `${halfKb} KB` });
        }
        if (eightyKb * 1024 < safeBytes) {
            presets.push({ val: String(eightyKb), unit: 'KB', label: `${eightyKb} KB` });
        }
    }

    return presets;
}

export function buildMergedOutputFilename(rawName, fallback = 'merged_document') {
    const cleaned = String(rawName || '')
        .trim()
        .replace(/\.pdf$/i, '')
        .replace(/[<>:"/\\|?*]/g, '_');
    return `${cleaned || fallback}.pdf`;
}

export async function canvasToThumbnailUrl(canvas) {
    if (!canvas) return { url: '', isObjectUrl: false };

    if (typeof canvas.toBlob === 'function' && typeof URL?.createObjectURL === 'function') {
        const blob = await new Promise((resolve) => {
            canvas.toBlob((result) => resolve(result), 'image/webp', 0.8);
        });
        if (blob) {
            return { url: URL.createObjectURL(blob), isObjectUrl: true };
        }
    }

    return { url: canvas.toDataURL('image/webp', 0.8), isObjectUrl: false };
}

/**
 * Restores a single accidentally deleted page (and its parent file if auto-pruned)
 * back to its original position in the queue without losing ordering or file association.
 */
export function restoreDeletedPageEntry({ pages = [], files = [], entry }) {
    if (!entry?.page) {
        return { pages, files, restored: false };
    }

    const { page, pageIndex = pages.length, fileObj = null, fileIndex = files.length } = entry;

    let nextFiles = files;
    if (fileObj && !files.some((f) => f.id === fileObj.id)) {
        const clampedFileIdx = Math.max(0, Math.min(fileIndex, files.length));
        nextFiles = [
            ...files.slice(0, clampedFileIdx),
            fileObj,
            ...files.slice(clampedFileIdx)
        ];
    }

    if (pages.some((p) => p.id === page.id)) {
        return { pages, files: nextFiles, restored: false };
    }

    const clampedPageIdx = Math.max(0, Math.min(pageIndex, pages.length));
    const nextPages = [
        ...pages.slice(0, clampedPageIdx),
        page,
        ...pages.slice(clampedPageIdx)
    ];

    return { pages: nextPages, files: nextFiles, restored: true };
}

/**
 * Restores a LIFO stack of deleted page entries in reverse deletion order.
 */
export function restoreAllDeletedEntries({ pages = [], files = [], history = [] }) {
    if (!Array.isArray(history) || history.length === 0) {
        return { pages, files, restoredCount: 0 };
    }

    let currPages = pages;
    let currFiles = files;
    let restoredCount = 0;

    for (let i = history.length - 1; i >= 0; i--) {
        const result = restoreDeletedPageEntry({
            pages: currPages,
            files: currFiles,
            entry: history[i]
        });
        currPages = result.pages;
        currFiles = result.files;
        if (result.restored) restoredCount += 1;
    }

    return { pages: currPages, files: currFiles, restoredCount };
}

/**
 * Computes exact post-rotation stage frame bounds and pre-rotation <img> dimensions
 * so a page rotated by 0/90/180/270 degrees fits 100% inside the available viewport.
 */
export function computeRotatedStageSize(natW, natH, rotationDeg, availW, availH, padding = 16) {
    const safeW = Number(natW) > 0 ? Number(natW) : 595;
    const safeH = Number(natH) > 0 ? Number(natH) : 842;
    const maxW = Math.max(120, (Number(availW) || 320) - padding);
    const maxH = Math.max(120, (Number(availH) || 480) - padding);
    const normRot = ((Number(rotationDeg) || 0) % 360 + 360) % 360;
    const isSideways = normRot === 90 || normRot === 270;

    const effW = isSideways ? safeH : safeW;
    const effH = isSideways ? safeW : safeH;
    const scale = Math.min(maxW / effW, maxH / effH);

    const frameWidth = Math.max(1, Math.floor(effW * scale));
    const frameHeight = Math.max(1, Math.floor(effH * scale));
    const imgWidth = isSideways ? frameHeight : frameWidth;
    const imgHeight = isSideways ? frameWidth : frameHeight;

    return { frameWidth, frameHeight, imgWidth, imgHeight, isSideways };
}
