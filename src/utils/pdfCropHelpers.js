import { screenNormToPdfNorm } from './pdfAnnotator.js';
import { sanitizeOutputFilename } from './pdfSplitHelpers.js';
import {
    detectDocumentQuad,
    hasPerspectiveSkew,
    cropToQuad,
    isIdentityQuad,
    IDENTITY_QUAD
} from './scannerAutoFit.js';

export const DEFAULT_CROP_BOX = {
    mode: 'rect',
    x: 0,
    y: 0,
    w: 100,
    h: 100,
    quad: IDENTITY_QUAD
};

const clamp = (val, min, max) => Math.max(min, Math.min(max, val));

export const cropBoxToQuad = (box) => cropToQuad({
    cropLeft: clamp(Number(box?.x ?? 0), 0, 95),
    cropTop: clamp(Number(box?.y ?? 0), 0, 95),
    cropRight: clamp(100 - Number(box?.x ?? 0) - Number(box?.w ?? 100), 0, 95),
    cropBottom: clamp(100 - Number(box?.y ?? 0) - Number(box?.h ?? 100), 0, 95)
});

export const quadToBoundingBox = (quad = IDENTITY_QUAD) => {
    const q = quad || IDENTITY_QUAD;
    const minX = clamp(Math.min(q.tl.x, q.bl.x), 0, 95);
    const maxX = clamp(Math.max(q.tr.x, q.br.x), minX + 5, 100);
    const minY = clamp(Math.min(q.tl.y, q.tr.y), 0, 95);
    const maxY = clamp(Math.max(q.bl.y, q.br.y), minY + 5, 100);
    return {
        x: Number(minX.toFixed(1)),
        y: Number(minY.toFixed(1)),
        w: Number((maxX - minX).toFixed(1)),
        h: Number((maxY - minY).toFixed(1))
    };
};

export const isPerspectiveCropActive = (crop) => {
    if (!crop || crop.mode !== 'perspective' || !crop.quad) return false;
    return hasPerspectiveSkew(crop.quad);
};

export const isCustomCropBox = (box) => {
    if (!box) return false;
    if (box.mode === 'perspective' && box.quad && !isIdentityQuad(box.quad)) {
        return true;
    }
    return (
        Number(box.x) > 0.5 ||
        Number(box.y) > 0.5 ||
        Number(box.w) < 99.5 ||
        Number(box.h) < 99.5
    );
};

export const normalizeCropBox = (box = DEFAULT_CROP_BOX) => {
    const mode = box?.mode === 'perspective' ? 'perspective' : 'rect';
    if (mode === 'perspective' && box?.quad) {
        const cleanCorner = (pt) => ({
            x: Number(clamp(Number(pt?.x) || 0, 0, 100).toFixed(1)),
            y: Number(clamp(Number(pt?.y) || 0, 0, 100).toFixed(1))
        });
        const quad = {
            tl: cleanCorner(box.quad.tl || IDENTITY_QUAD.tl),
            tr: cleanCorner(box.quad.tr || IDENTITY_QUAD.tr),
            br: cleanCorner(box.quad.br || IDENTITY_QUAD.br),
            bl: cleanCorner(box.quad.bl || IDENTITY_QUAD.bl)
        };
        const bbox = quadToBoundingBox(quad);
        return { mode, ...bbox, quad };
    }
    const x = clamp(Number(box?.x) || 0, 0, 95);
    const y = clamp(Number(box?.y) || 0, 0, 95);
    const w = clamp(Number(box?.w) || 100, 5, 100 - x);
    const h = clamp(Number(box?.h) || 100, 5, 100 - y);
    const clean = {
        x: Number(x.toFixed(1)),
        y: Number(y.toFixed(1)),
        w: Number(w.toFixed(1)),
        h: Number(h.toFixed(1))
    };
    return {
        mode: 'rect',
        ...clean,
        quad: cropBoxToQuad(clean)
    };
};

/**
 * Automatically detects the content bounding box on a rendered PDF page RGBA buffer.
 * Handles both blank paper margins (typeset PDFs/slides/notes) and dark/colored outer
 * scanner frames (scanned PDFs) with configurable padding percentage.
 */
export const detectPdfPageContentBounds = (rgba, width, height, { paddingPct = 1.8 } = {}) => {
    const fallback = { ...DEFAULT_CROP_BOX, detected: false };
    if (!rgba || width < 16 || height < 16 || rgba.length < width * height * 4) {
        return fallback;
    }

    const total = width * height;
    const luma = new Float32Array(total);

    // 1. Sample outer 4% perimeter ring to classify background uniformity
    const ringX = Math.max(1, Math.floor(width * 0.04));
    const ringY = Math.max(1, Math.floor(height * 0.04));
    const rSamples = [];
    const gSamples = [];
    const bSamples = [];
    const lSamples = [];

    for (let y = 0; y < height; y++) {
        const onEdgeY = y < ringY || y >= height - ringY;
        const rowOff = y * width;
        for (let x = 0; x < width; x++) {
            const idx = rowOff + x;
            const p = idx * 4;
            const r = rgba[p];
            const g = rgba[p + 1];
            const b = rgba[p + 2];
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            luma[idx] = lum;

            if (onEdgeY || x < ringX || x >= width - ringX) {
                rSamples.push(r);
                gSamples.push(g);
                bSamples.push(b);
                lSamples.push(lum);
            }
        }
    }

    const medianOf = (arr) => {
        if (!arr.length) return 255;
        const sorted = Float32Array.from(arr).sort();
        return sorted[sorted.length >> 1];
    };

    const edgeR = medianOf(rSamples);
    const edgeG = medianOf(gSamples);
    const edgeB = medianOf(bSamples);
    const edgeL = medianOf(lSamples);

    let edgeMadSum = 0;
    for (let i = 0; i < lSamples.length; i++) {
        edgeMadSum += Math.abs(lSamples[i] - edgeL);
    }
    const edgeMad = edgeMadSum / Math.max(1, lSamples.length);

    // Sample interior center luma to detect dark scanner/photo borders around bright pages
    let innerSum = 0;
    let innerCnt = 0;
    const ix0 = Math.floor(width * 0.25);
    const ix1 = Math.ceil(width * 0.75);
    const iy0 = Math.floor(height * 0.25);
    const iy1 = Math.ceil(height * 0.75);
    for (let y = iy0; y < iy1; y++) {
        const rowOff = y * width;
        for (let x = ix0; x < ix1; x++) {
            innerSum += luma[rowOff + x];
            innerCnt++;
        }
    }
    const innerMeanL = innerSum / Math.max(1, innerCnt);

    // 2. If scanned PDF has dark/cluttered borders around the paper sheet, isolate the inner sheet first
    let searchLeft = 0;
    let searchTop = 0;
    let searchRight = width - 1;
    let searchBottom = height - 1;
    let usedSheetClip = false;
    let skewedSheetQuad = null;

    const hasDarkOrClutteredFrame = edgeMad > 18 || (innerMeanL - edgeL > 28);
    if (hasDarkOrClutteredFrame) {
        const sheetQuad = detectDocumentQuad(rgba, width, height);
        if (sheetQuad.detected && sheetQuad.quad) {
            const q = sheetQuad.quad;
            // Require clear trapezoid skew (>= 2.4%) before switching scanned PDFs out of lossless vector CropBox mode
            const maxEdgeSkew = Math.max(
                Math.abs(q.tl.x - q.bl.x),
                Math.abs(q.tr.x - q.br.x),
                Math.abs(q.tl.y - q.tr.y),
                Math.abs(q.bl.y - q.br.y)
            );
            if (hasPerspectiveSkew(q) && maxEdgeSkew >= 2.4) {
                skewedSheetQuad = q;
            }
            searchLeft = clamp(Math.floor((Math.min(q.tl.x, q.bl.x) / 100) * (width - 1)) + 1, 0, width - 3);
            searchRight = clamp(Math.ceil((Math.max(q.tr.x, q.br.x) / 100) * (width - 1)) - 1, searchLeft + 4, width - 1);
            searchTop = clamp(Math.floor((Math.min(q.tl.y, q.tr.y) / 100) * (height - 1)) + 1, 0, height - 3);
            searchBottom = clamp(Math.ceil((Math.max(q.bl.y, q.br.y) / 100) * (height - 1)) - 1, searchTop + 4, height - 1);
            usedSheetClip = true;
        }
    }

    // If the scanned PDF page is genuinely tilted/trapezoidal, return the 4-corner perspective quad automatically
    if (skewedSheetQuad) {
        const pBox = normalizeCropBox({
            mode: 'perspective',
            quad: skewedSheetQuad
        });
        return { ...pBox, detected: true };
    }

    // 3. Re-estimate clean paper background color inside [searchLeft..searchRight, searchTop..searchBottom]
    let paperR = edgeR;
    let paperG = edgeG;
    let paperB = edgeB;
    let paperL = edgeL;
    if (usedSheetClip) {
        const sr = [];
        const sg = [];
        const sb = [];
        const sl = [];
        const insetX = Math.max(1, Math.floor((searchRight - searchLeft) * 0.08));
        const insetY = Math.max(1, Math.floor((searchBottom - searchTop) * 0.08));
        for (let y = searchTop; y <= searchBottom; y++) {
            const inEdgeY = y <= searchTop + insetY || y >= searchBottom - insetY;
            const rowOff = y * width;
            for (let x = searchLeft; x <= searchRight; x++) {
                if (inEdgeY || x <= searchLeft + insetX || x >= searchRight - insetX) {
                    const p = (rowOff + x) * 4;
                    sr.push(rgba[p]);
                    sg.push(rgba[p + 1]);
                    sb.push(rgba[p + 2]);
                    sl.push(luma[rowOff + x]);
                }
            }
        }
        paperR = medianOf(sr);
        paperG = medianOf(sg);
        paperB = medianOf(sb);
        paperL = medianOf(sl);
    }

    // 4. Scan for ink/content pixels distinct from sheet paper (filtering single-pixel noise specks)
    const inkThresh = usedSheetClip ? 24 : 18;
    const isInk = (x, y) => {
        if (x < searchLeft || x > searchRight || y < searchTop || y > searchBottom) return false;
        const p = (y * width + x) * 4;
        const lDiff = Math.abs(luma[y * width + x] - paperL);
        const rgbMax = Math.max(
            Math.abs(rgba[p] - paperR),
            Math.abs(rgba[p + 1] - paperG),
            Math.abs(rgba[p + 2] - paperB)
        );
        return lDiff >= inkThresh || rgbMax >= inkThresh + 4;
    };

    const rowCounts = new Int32Array(height);
    const colCounts = new Int32Array(width);
    let inkTotal = 0;

    for (let y = searchTop; y <= searchBottom; y++) {
        for (let x = searchLeft; x <= searchRight; x++) {
            if (!isInk(x, y)) continue;
            // Require at least 1 active neighbor in 8-neighborhood to suppress dust/JPEG specks
            const hasNeighbor =
                isInk(x + 1, y) || isInk(x - 1, y) ||
                isInk(x, y + 1) || isInk(x, y - 1) ||
                isInk(x + 1, y + 1) || isInk(x - 1, y + 1);
            if (hasNeighbor) {
                rowCounts[y]++;
                colCounts[x]++;
                inkTotal++;
            }
        }
    }

    // If page looks completely blank inside an isolated dark border, keep the trimmed sheet border itself
    if (inkTotal < 6) {
        if (usedSheetClip) {
            const box = normalizeCropBox({
                x: (searchLeft / Math.max(1, width - 1)) * 100,
                y: (searchTop / Math.max(1, height - 1)) * 100,
                w: ((searchRight - searchLeft) / Math.max(1, width - 1)) * 100,
                h: ((searchBottom - searchTop) / Math.max(1, height - 1)) * 100
            });
            return { ...box, detected: isCustomCropBox(box) };
        }
        return fallback;
    }

    let minY = searchBottom;
    let maxY = searchTop;
    let minX = searchRight;
    let maxX = searchLeft;

    for (let y = searchTop; y <= searchBottom; y++) {
        if (rowCounts[y] >= 2) {
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
        }
    }
    for (let x = searchLeft; x <= searchRight; x++) {
        if (colCounts[x] >= 2) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
        }
    }

    if (maxX <= minX + 4 || maxY <= minY + 4) {
        return fallback;
    }

    const padX = clamp(paddingPct, 0, 12);
    const padY = clamp(paddingPct, 0, 12);

    const rawLeftPct = (minX / Math.max(1, width - 1)) * 100;
    const rawRightPct = (maxX / Math.max(1, width - 1)) * 100;
    const rawTopPct = (minY / Math.max(1, height - 1)) * 100;
    const rawBotPct = (maxY / Math.max(1, height - 1)) * 100;

    // Clamp padded crop box safely inside [sheetBounds] when dark margins were stripped
    const boundLeft = usedSheetClip ? (searchLeft / Math.max(1, width - 1)) * 100 : 0;
    const boundRight = usedSheetClip ? (searchRight / Math.max(1, width - 1)) * 100 : 100;
    const boundTop = usedSheetClip ? (searchTop / Math.max(1, height - 1)) * 100 : 0;
    const boundBot = usedSheetClip ? (searchBottom / Math.max(1, height - 1)) * 100 : 100;

    const finalLeft = clamp(rawLeftPct - padX, boundLeft, 92);
    const finalRight = clamp(rawRightPct + padX, finalLeft + 8, boundRight);
    const finalTop = clamp(rawTopPct - padY, boundTop, 92);
    const finalBot = clamp(rawBotPct + padY, finalTop + 8, boundBot);

    const box = normalizeCropBox({
        x: finalLeft,
        y: finalTop,
        w: finalRight - finalLeft,
        h: finalBot - finalTop
    });

    if (!isCustomCropBox(box)) {
        return fallback;
    }

    return { ...box, detected: true };
};

/**
 * Converts a normalized screen crop rectangle ({ x, y, w, h } in %)
 * into exact PDF CropBox coordinates accounting for viewBox offset and page rotation (0/90/180/270).
 */
export const computePdfCropBoxRect = (viewBox, rotationDeg = 0, cropPct = DEFAULT_CROP_BOX) => {
    const vx = Number(viewBox?.x) || 0;
    const vy = Number(viewBox?.y) || 0;
    const vw = Math.max(1, Number(viewBox?.width) || 595);
    const vh = Math.max(1, Number(viewBox?.height) || 842);
    const box = normalizeCropBox(cropPct);

    const p1 = screenNormToPdfNorm(box.x / 100, box.y / 100, rotationDeg);
    const p2 = screenNormToPdfNorm((box.x + box.w) / 100, (box.y + box.h) / 100, rotationDeg);

    const minRx = Math.min(p1.rx, p2.rx);
    const maxRx = Math.max(p1.rx, p2.rx);
    const minRy = Math.min(p1.ry, p2.ry);
    const maxRy = Math.max(p1.ry, p2.ry);

    const pdfX = vx + minRx * vw;
    const pdfY = vy + (1 - maxRy) * vh;
    const pdfW = Math.max(10, (maxRx - minRx) * vw);
    const pdfH = Math.max(10, (maxRy - minRy) * vh);

    return {
        x: Number(pdfX.toFixed(2)),
        y: Number(pdfY.toFixed(2)),
        width: Number(pdfW.toFixed(2)),
        height: Number(pdfH.toFixed(2))
    };
};

export const buildCroppedOutputFilename = (originalName = '') => {
    const clean = sanitizeOutputFilename(
        String(originalName || '').trim().replace(/\.pdf$/i, ''),
        'document'
    );
    return `${clean}_cropped.pdf`;
};
