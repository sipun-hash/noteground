import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { loadEditablePdfDoc } from './pdfLoadSafe.js';
import { drawPdfTextSafe } from './pdfTextSafe.js';

export const HIGHLIGHT_COLORS = [
    { id: 'yellow', label: 'Yellow', hex: '#facc15', r: 0.98, g: 0.8, b: 0.08 },
    { id: 'green', label: 'Mint', hex: '#4ade80', r: 0.29, g: 0.87, b: 0.5 },
    { id: 'blue', label: 'Sky', hex: '#38bdf8', r: 0.22, g: 0.74, b: 0.97 },
    { id: 'pink', label: 'Rose', hex: '#fb7185', r: 0.98, g: 0.44, b: 0.52 }
];

export const hexToPdfRgb = (hex) => {
    const match = HIGHLIGHT_COLORS.find((c) => c.hex.toLowerCase() === String(hex || '').toLowerCase());
    if (match) return { r: match.r, g: match.g, b: match.b };

    const clean = String(hex || '').replace('#', '');
    if (clean.length === 6) {
        const num = parseInt(clean, 16);
        if (!Number.isNaN(num)) {
            return {
                r: ((num >> 16) & 255) / 255,
                g: ((num >> 8) & 255) / 255,
                b: (num & 255) / 255
            };
        }
    }
    return { r: 0.98, g: 0.8, b: 0.08 };
};

const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));

/**
 * Converts a normalized [0..1] screen canvas point to unrotated [0..1] PDF top-left space.
 */
export const screenNormToPdfNorm = (nx, ny, viewerRotation = 0) => {
    const rot = ((Number(viewerRotation) % 360) + 360) % 360;
    const x = clamp01(nx);
    const y = clamp01(ny);
    switch (rot) {
        case 90:
            return { rx: y, ry: 1 - x };
        case 180:
            return { rx: 1 - x, ry: 1 - y };
        case 270:
            return { rx: 1 - y, ry: x };
        default:
            return { rx: x, ry: y };
    }
};

/**
 * Converts a normalized [0..1] unrotated PDF top-left point back to current rotated screen canvas space.
 */
export const pdfNormToScreenNorm = (rx, ry, viewerRotation = 0) => {
    const rot = ((Number(viewerRotation) % 360) + 360) % 360;
    const x = clamp01(rx);
    const y = clamp01(ry);
    switch (rot) {
        case 90:
            return { nx: 1 - y, ny: x };
        case 180:
            return { nx: 1 - x, ny: 1 - y };
        case 270:
            return { nx: y, ny: 1 - x };
        default:
            return { nx: x, ny: y };
    }
};

export const normalizeRectToPdf = (x1, y1, x2, y2, viewerRotation = 0) => {
    const p1 = screenNormToPdfNorm(x1, y1, viewerRotation);
    const p2 = screenNormToPdfNorm(x2, y2, viewerRotation);
    const left = Math.min(p1.rx, p2.rx);
    const top = Math.min(p1.ry, p2.ry);
    const w = Math.abs(p2.rx - p1.rx);
    const h = Math.abs(p2.ry - p1.ry);
    return { x: left, y: top, w, h };
};

export const countTotalAnnotations = (annotationsByPage) => {
    if (!annotationsByPage || typeof annotationsByPage !== 'object') return 0;
    return Object.values(annotationsByPage).reduce((sum, list) => sum + (Array.isArray(list) ? list.length : 0), 0);
};

const wrapPdfNoteText = (text, maxCharsPerLine = 28) => {
    const words = String(text || '').trim().replace(/\s+/g, ' ').split(' ');
    const lines = [];
    let current = '';
    for (const w of words) {
        if (!w) continue;
        if (!current) current = w;
        else if (current.length + 1 + w.length <= maxCharsPerLine) current += ` ${w}`;
        else {
            lines.push(current);
            current = w;
        }
        if (lines.length >= 4) break;
    }
    if (current && lines.length < 4) lines.push(current);
    return lines.length ? lines : ['Note'];
};

/**
 * Flattens rect highlights, freehand strokes, and sticky margin notes cleanly into PDF bytes using pdf-lib.
 */
export const flattenAnnotationsToPdfBytes = async (originalPdfBytes, annotationsByPage = {}, options = {}) => {
    const totalCount = countTotalAnnotations(annotationsByPage);
    if (!totalCount) {
        return originalPdfBytes instanceof Uint8Array
            ? originalPdfBytes
            : new Uint8Array(originalPdfBytes);
    }

    const pdfDoc = await loadEditablePdfDoc(originalPdfBytes, 'this PDF', options?.password || '');
    const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const pdfPages = pdfDoc.getPages();

    for (const [pageKey, items] of Object.entries(annotationsByPage)) {
        const pageIndex = Number(pageKey) - 1;
        if (Number.isNaN(pageIndex) || pageIndex < 0 || pageIndex >= pdfPages.length || !Array.isArray(items) || !items.length) {
            continue;
        }

        const pdfPage = pdfPages[pageIndex];
        const { width: ptW, height: ptH } = pdfPage.getSize();

        for (const ann of items) {
            if (!ann) continue;
            const c = hexToPdfRgb(ann.color);
            const colorRgb = rgb(c.r, c.g, c.b);

            if (ann.type === 'rect') {
                const wPt = clamp01(ann.w) * ptW;
                const hPt = clamp01(ann.h) * ptH;
                if (wPt < 2 || hPt < 2) continue;

                const xPt = clamp01(ann.x) * ptW;
                const yPt = (1 - clamp01(ann.y + ann.h)) * ptH;
                pdfPage.drawRectangle({
                    x: xPt,
                    y: yPt,
                    width: wPt,
                    height: hPt,
                    color: colorRgb,
                    opacity: typeof ann.opacity === 'number' ? ann.opacity : 0.36
                });
            } else if (ann.type === 'freehand' && Array.isArray(ann.points) && ann.points.length >= 2) {
                const strokePt = Math.max(4, Math.min(24, (Number(ann.strokeRatio) || 0.014) * ptW));
                const opacity = typeof ann.opacity === 'number' ? ann.opacity : 0.42;

                for (let i = 1; i < ann.points.length; i++) {
                    const pPrev = ann.points[i - 1];
                    const pCurr = ann.points[i];
                    pdfPage.drawLine({
                        start: {
                            x: clamp01(pPrev.x) * ptW,
                            y: (1 - clamp01(pPrev.y)) * ptH
                        },
                        end: {
                            x: clamp01(pCurr.x) * ptW,
                            y: (1 - clamp01(pCurr.y)) * ptH
                        },
                        thickness: strokePt,
                        color: colorRgb,
                        opacity
                    });
                }
            } else if (ann.type === 'note' && ann.text) {
                const lines = wrapPdfNoteText(ann.text, 28);
                const boxW = Math.min(200, Math.max(118, ptW * 0.3));
                const lineH = 12;
                const boxH = 22 + lines.length * lineH;

                const anchorX = clamp01(ann.x) * ptW;
                const anchorY = (1 - clamp01(ann.y)) * ptH;

                const boxX = Math.max(8, Math.min(ptW - boxW - 8, anchorX));
                const boxY = Math.max(8, Math.min(ptH - boxH - 8, anchorY - boxH));

                // Draw warm sticky margin note box with colored top accent strip
                pdfPage.drawRectangle({
                    x: boxX,
                    y: boxY,
                    width: boxW,
                    height: boxH,
                    color: rgb(0.99, 0.98, 0.91),
                    borderColor: colorRgb,
                    borderWidth: 1.5,
                    opacity: 0.96
                });

                pdfPage.drawRectangle({
                    x: boxX,
                    y: boxY + boxH - 15,
                    width: boxW,
                    height: 15,
                    color: colorRgb,
                    opacity: 0.88
                });

                await drawPdfTextSafe({
                    pdfDoc,
                    page: pdfPage,
                    text: 'NOTE',
                    x: boxX + 6,
                    y: boxY + boxH - 11.5,
                    size: 7.5,
                    font: fontBold,
                    color: rgb(0.06, 0.09, 0.16),
                    bold: true
                });

                for (let lIdx = 0; lIdx < lines.length; lIdx++) {
                    await drawPdfTextSafe({
                        pdfDoc,
                        page: pdfPage,
                        text: lines[lIdx],
                        x: boxX + 6,
                        y: boxY + boxH - 27 - lIdx * lineH,
                        size: 9,
                        font: fontRegular,
                        color: rgb(0.06, 0.09, 0.16)
                    });
                }
            }
        }
    }

    return pdfDoc.save();
};
