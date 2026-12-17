import {
    degrees,
    pushGraphicsState,
    popGraphicsState,
    concatTransformationMatrix,
    drawObject
} from 'pdf-lib';
import { computePdfCropBoxRect } from './pdfCropHelpers.js';

const normalizeQuarterRotation = (deg = 0) => {
    const snapped = Math.round((Number(deg) || 0) / 90) * 90;
    return ((snapped % 360) + 360) % 360;
};

export const hasActiveCrop = (crop) =>
    Boolean(crop && (crop.x > 0 || crop.y > 0 || crop.w < 100 || crop.h < 100));

/**
 * Computes the 2D PDF transformation matrix [a, b, c, d, e, f] that draws an
 * embedded PDF Form XObject (`embWidth x embHeight`) onto an upright page of
 * size `visW x visH` with source `/Rotate` (`existingRot`) and optional flips.
 */
function buildFlippedUprightMatrix(embWidth, embHeight, existingRot, flipH, flipV) {
    const rot = normalizeQuarterRotation(existingRot);
    const swap = rot === 90 || rot === 270;
    const visW = swap ? embHeight : embWidth;
    const visH = swap ? embWidth : embHeight;

    const mapCorner = (tx, ty) => {
        let sx = tx;
        let sy = ty;
        if (rot === 90) {
            sx = ty;
            sy = 1 - tx;
        } else if (rot === 180) {
            sx = 1 - tx;
            sy = 1 - ty;
        } else if (rot === 270) {
            sx = 1 - ty;
            sy = tx;
        }
        const fx = flipH ? 1 - sx : sx;
        const fy = flipV ? 1 - sy : sy;
        return { x: fx * visW, y: fy * visH };
    };

    const p00 = mapCorner(0, 0);
    const p10 = mapCorner(1, 0);
    const p01 = mapCorner(0, 1);

    return {
        visW,
        visH,
        matrix: [
            (p10.x - p00.x) / embWidth,
            (p10.y - p00.y) / embWidth,
            (p01.x - p00.x) / embHeight,
            (p01.y - p00.y) / embHeight,
            p00.x,
            p00.y
        ]
    };
}

/**
 * Copies (or embeds when flipped) `pageIndex` from `srcPdf` into `outPdf` and
 * applies rotation, horizontal/vertical flips, and rotation-aware CropBox.
 */
export async function applyPageTransformsToExportDoc(outPdf, srcPdf, pageIndex, pageState = {}) {
    const flipH = Boolean(pageState?.flipH);
    const flipV = Boolean(pageState?.flipV);
    const userRot = normalizeQuarterRotation(pageState?.rotation || 0);

    if (!flipH && !flipV) {
        const [copiedPage] = await outPdf.copyPages(srcPdf, [pageIndex]);
        const existingRot = normalizeQuarterRotation(copiedPage.getRotation().angle || 0);
        const finalRot = (existingRot + userRot) % 360;
        if (userRot) {
            copiedPage.setRotation(degrees(finalRot));
        }
        if (hasActiveCrop(pageState?.crop)) {
            const baseBox = copiedPage.getCropBox() || copiedPage.getMediaBox();
            const rect = computePdfCropBoxRect(baseBox, finalRot, pageState.crop);
            copiedPage.setCropBox(rect.x, rect.y, rect.width, rect.height);
        }
        outPdf.addPage(copiedPage);
        return copiedPage;
    }

    const srcPage = srcPdf.getPage(pageIndex);
    const existingRot = normalizeQuarterRotation(srcPage.getRotation().angle || 0);
    const embeddedPage = await outPdf.embedPage(srcPage);
    const { visW, visH, matrix } = buildFlippedUprightMatrix(
        embeddedPage.width,
        embeddedPage.height,
        existingRot,
        flipH,
        flipV
    );

    const outPage = outPdf.addPage([visW, visH]);
    const xObjectKey = outPage.node.newXObject('EmbeddedPdfPage', embeddedPage.ref);
    outPage.getContentStream().push(
        pushGraphicsState(),
        concatTransformationMatrix(...matrix),
        drawObject(xObjectKey),
        popGraphicsState()
    );

    if (userRot) {
        outPage.setRotation(degrees(userRot));
    }

    if (hasActiveCrop(pageState?.crop)) {
        const rect = computePdfCropBoxRect(outPage.getMediaBox(), userRot, pageState.crop);
        outPage.setCropBox(rect.x, rect.y, rect.width, rect.height);
    }

    return outPage;
}
