/**
 * Precision target-size image optimization engine.
 * Prioritizes keeping full dimensions first, then maximizes resolution and quality
 * via binary search so output lands as close as possible under `targetBytes`.
 */

const MIN_TARGET_BYTES = 1024;
const FULL_SCALE_QUALITY_FLOOR = 0.42;
const SCALED_QUALITY_FLOOR = 0.72;

export function computeTargetBytes(targetValue, unit = 'KB') {
    const numeric = Number(targetValue);
    if (!Number.isFinite(numeric) || numeric <= 0) return MIN_TARGET_BYTES;
    const multiplier = unit === 'MB' ? 1024 * 1024 : 1024;
    return Math.max(MIN_TARGET_BYTES, Math.round(numeric * multiplier));
}

function dimsForScale(origWidth, origHeight, scale, minDim = 24) {
    const clamped = Math.max(0.02, Math.min(1, scale));
    const safeMinW = Math.min(origWidth, minDim);
    const safeMinH = Math.min(origHeight, minDim);
    const w = Math.max(safeMinW, Math.round(origWidth * clamped));
    const h = Math.max(safeMinH, Math.round(origHeight * clamped));
    return { width: w, height: h, scale: w / origWidth };
}

function isBetterCandidate(next, current, targetBytes) {
    if (!next?.blob) return false;
    if (!current?.blob) return true;

    const nextFits = next.size <= targetBytes;
    const curFits = current.size <= targetBytes;

    // Any fitting result always beats an oversized result
    if (nextFits && !curFits) return true;
    if (!nextFits && curFits) return false;

    if (nextFits && curFits) {
        // Both fit under budget: prefer larger byte size (higher fidelity) up to targetBytes
        if (next.size !== current.size) return next.size > current.size;
        if (next.scale !== current.scale) return next.scale > current.scale;
        return next.quality >= current.quality;
    }

    // Both exceed budget: prefer smallest byte size closest to targetBytes
    return next.size < current.size;
}

export async function optimizeImageToTarget({
    origWidth,
    origHeight,
    targetBytes,
    format = 'image/jpeg',
    renderBlob,
    isCancelled = () => false
}) {
    const safeTarget = Math.max(MIN_TARGET_BYTES, Math.round(Number(targetBytes) || MIN_TARGET_BYTES));
    let best = null;

    const tryCandidate = async (width, height, quality, scale) => {
        if (isCancelled()) return null;
        const blob = await renderBlob(width, height, format, quality);
        if (isCancelled() || !blob) return null;
        const entry = { blob, size: blob.size, width, height, quality, scale };
        if (isBetterCandidate(entry, best, safeTarget)) {
            best = entry;
        }
        return entry;
    };

    // Lossless PNG: file size depends purely on pixel dimensions
    if (format === 'image/png') {
        const full = await tryCandidate(origWidth, origHeight, 1, 1);
        if (isCancelled()) return null;
        if (full && full.size <= safeTarget) return full;

        let lo = 0.04;
        let hi = 0.99;
        for (let step = 0; step < 10; step++) {
            const mid = (lo + hi) / 2;
            const dims = dimsForScale(origWidth, origHeight, mid);
            const cand = await tryCandidate(dims.width, dims.height, 1, dims.scale);
            if (!cand || isCancelled()) return best;
            if (cand.size <= safeTarget) {
                lo = mid;
            } else {
                hi = mid;
            }
        }
        return best;
    }

    // Lossy formats (JPG / WebP):
    // 1) Try maximum quality at 100% scale first
    const maxFull = await tryCandidate(origWidth, origHeight, 1, 1);
    if (isCancelled()) return null;
    if (maxFull && maxFull.size <= safeTarget) {
        return maxFull;
    }

    // 2) Try crisp quality floor at 100% scale; if it fits, binary search quality in [floor, 1.0]
    const floorFull = await tryCandidate(origWidth, origHeight, FULL_SCALE_QUALITY_FLOOR, 1);
    if (isCancelled()) return null;
    if (floorFull && floorFull.size <= safeTarget) {
        let lo = FULL_SCALE_QUALITY_FLOOR;
        let hi = 1.0;
        for (let step = 0; step < 10; step++) {
            const mid = Number(((lo + hi) / 2).toFixed(3));
            const cand = await tryCandidate(origWidth, origHeight, mid, 1);
            if (!cand || isCancelled()) return best;
            if (cand.size <= safeTarget) {
                lo = mid;
            } else {
                hi = mid;
            }
            if (hi - lo < 0.004) break;
        }
        return best;
    }

    // 3) Target requires scaling down: maximize dimensions first at sharp reference quality, then tune quality up
    let bestFittingScale = null;
    let loScale = 0.06;
    let hiScale = 0.98;
    for (let step = 0; step < 9; step++) {
        const midScale = (loScale + hiScale) / 2;
        const dims = dimsForScale(origWidth, origHeight, midScale);
        const cand = await tryCandidate(dims.width, dims.height, SCALED_QUALITY_FLOOR, dims.scale);
        if (!cand || isCancelled()) return best;
        if (cand.size <= safeTarget) {
            bestFittingScale = dims;
            loScale = midScale;
        } else {
            hiScale = midScale;
        }
    }

    if (bestFittingScale) {
        // Refine quality upward inside [SCALED_QUALITY_FLOOR, 1.0] to match targetBytes tightly
        let loQ = SCALED_QUALITY_FLOOR;
        let hiQ = 1.0;
        for (let step = 0; step < 8; step++) {
            const midQ = Number(((loQ + hiQ) / 2).toFixed(3));
            const cand = await tryCandidate(bestFittingScale.width, bestFittingScale.height, midQ, bestFittingScale.scale);
            if (!cand || isCancelled()) return best;
            if (cand.size <= safeTarget) {
                loQ = midQ;
            } else {
                hiQ = midQ;
            }
            if (hiQ - loQ < 0.004) break;
        }
        return best;
    }

    // 4) Extreme small target fallback: drop dimensions further and binary search quality down to 0.12
    const tinyDims = dimsForScale(origWidth, origHeight, 0.03, 16);
    let loQ = 0.12;
    let hiQ = SCALED_QUALITY_FLOOR;
    for (let step = 0; step < 8; step++) {
        const midQ = Number(((loQ + hiQ) / 2).toFixed(3));
        const cand = await tryCandidate(tinyDims.width, tinyDims.height, midQ, tinyDims.scale);
        if (!cand || isCancelled()) return best;
        if (cand.size <= safeTarget) {
            loQ = midQ;
        } else {
            hiQ = midQ;
        }
    }

    return best;
}
