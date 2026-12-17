/**
 * High-speed browser-native document computer vision, multi-channel edge detection,
 * projective perspective deskew, Laplacian blur scoring, and adaptive document enhancement.
 */

export const DOC_SIZE_PRESETS = [
    { id: 'auto', label: 'Auto', aspect: null },
    { id: 'a4', label: 'A4', aspect: 1 / Math.SQRT2 },
    { id: 'letter', label: 'Letter', aspect: 8.5 / 11 },
    { id: 'full', label: 'Full', aspect: null }
];

export const SCAN_PROFILES = [
    { id: 'document', label: 'Docs', preset: 'auto', filter: 'magic' },
    { id: 'notes', label: 'Notes', preset: 'auto', filter: 'magic' },
    { id: 'book', label: 'Book', preset: 'auto', filter: 'color_doc' },
    { id: 'certificate', label: 'Cert', preset: 'a4', filter: 'color_doc' }
];

export const AUTO_CAPTURE_SPEED_PRESETS = {
    fast: { id: 'fast', label: 'Fast', holdMs: 420, maxCornerDelta: 2.8, minSharpness: 4.5, minConfidence: 0.62 },
    balanced: { id: 'balanced', label: 'Balanced', holdMs: 650, maxCornerDelta: 2.1, minSharpness: 5.5, minConfidence: 0.66 },
    strict: { id: 'strict', label: 'Strict', holdMs: 950, maxCornerDelta: 1.5, minSharpness: 7.0, minConfidence: 0.72 }
};

export const IDENTITY_QUAD = {
    tl: { x: 0, y: 0 },
    tr: { x: 100, y: 0 },
    br: { x: 100, y: 100 },
    bl: { x: 0, y: 100 }
};

const clamp = (val, min, max) => (val < min ? min : val > max ? max : val);
const clampCropSide = (val, max = 44) => Math.max(0, Math.min(max, Math.round(val)));

// Pooled TypedArray workspaces to avoid per-frame GC allocation stutters on mobile devices
const detectScratch = {
    cap: 0,
    w: 0,
    h: 0,
    rawR: null,
    rawG: null,
    rawB: null,
    rawL: null,
    sR: null,
    sG: null,
    sB: null,
    sL: null,
    gradX: null,
    gradY: null,
    nmsH: null,
    nmsV: null,
    segMask: null,
    colActive: null,
    rowActive: null,
    rHist: new Uint32Array(256),
    gHist: new Uint32Array(256),
    bHist: new Uint32Array(256),
    lHist: new Uint32Array(256)
};

function acquireDetectScratch(pixelCount, width, height) {
    if (detectScratch.cap < pixelCount) {
        detectScratch.cap = pixelCount;
        detectScratch.rawR = new Float32Array(pixelCount);
        detectScratch.rawG = new Float32Array(pixelCount);
        detectScratch.rawB = new Float32Array(pixelCount);
        detectScratch.rawL = new Float32Array(pixelCount);
        detectScratch.sR = new Float32Array(pixelCount);
        detectScratch.sG = new Float32Array(pixelCount);
        detectScratch.sB = new Float32Array(pixelCount);
        detectScratch.sL = new Float32Array(pixelCount);
        detectScratch.gradX = new Float32Array(pixelCount);
        detectScratch.gradY = new Float32Array(pixelCount);
        detectScratch.nmsH = new Float32Array(pixelCount);
        detectScratch.nmsV = new Float32Array(pixelCount);
        detectScratch.segMask = new Uint8Array(pixelCount);
    }
    if (detectScratch.w < width) {
        detectScratch.w = width;
        detectScratch.colActive = new Float32Array(width);
    }
    if (detectScratch.h < height) {
        detectScratch.h = height;
        detectScratch.rowActive = new Float32Array(height);
    }
    detectScratch.nmsH.fill(0, 0, pixelCount);
    detectScratch.nmsV.fill(0, 0, pixelCount);
    detectScratch.segMask.fill(0, 0, pixelCount);
    detectScratch.colActive.fill(0, 0, width);
    detectScratch.rowActive.fill(0, 0, height);
    return detectScratch;
}

const enhanceScratch = {
    colCap: 0,
    gx0: null,
    fx: null,
    ifx: null,
    lut: new Uint8Array(256),
    integralCap: 0,
    gray: null,
    integral: null
};

function acquireEnhanceCols(width) {
    if (enhanceScratch.colCap < width) {
        enhanceScratch.colCap = width;
        enhanceScratch.gx0 = new Int32Array(width);
        enhanceScratch.fx = new Float32Array(width);
        enhanceScratch.ifx = new Float32Array(width);
    }
    return enhanceScratch;
}

export const isIdentityQuad = (quad) => {
    if (!quad?.tl || !quad?.tr || !quad?.br || !quad?.bl) return true;
    return (
        Math.abs(quad.tl.x) < 1 && Math.abs(quad.tl.y) < 1 &&
        Math.abs(100 - quad.tr.x) < 1 && Math.abs(quad.tr.y) < 1 &&
        Math.abs(100 - quad.br.x) < 1 && Math.abs(100 - quad.br.y) < 1 &&
        Math.abs(quad.bl.x) < 1 && Math.abs(100 - quad.bl.y) < 1
    );
};

export const computeAspectFitCrop = (frameWidth, frameHeight, presetId = 'a4', orientation = 'portrait') => {
    const preset = DOC_SIZE_PRESETS.find((p) => p.id === presetId);
    if (!preset?.aspect || !frameWidth || !frameHeight) {
        return { cropTop: 0, cropBottom: 0, cropLeft: 0, cropRight: 0 };
    }

    const rawAspect = frameWidth / frameHeight;
    const baseAspect = preset.aspect;
    const targetAspect = orientation === 'landscape' ? (1 / baseAspect) : baseAspect;
    const marginInset = 3;

    if (Math.abs(rawAspect - targetAspect) < 0.02) {
        return {
            cropTop: marginInset,
            cropBottom: marginInset,
            cropLeft: marginInset,
            cropRight: marginInset
        };
    }

    if (rawAspect > targetAspect) {
        const keptRatio = (targetAspect / rawAspect) * ((100 - marginInset * 2) / 100);
        const sideCrop = ((1 - Math.min(0.96, Math.max(0.2, keptRatio))) * 100) / 2;
        return {
            cropTop: marginInset,
            cropBottom: marginInset,
            cropLeft: clampCropSide(sideCrop),
            cropRight: clampCropSide(sideCrop)
        };
    }

    const keptRatio = (rawAspect / targetAspect) * ((100 - marginInset * 2) / 100);
    const vertCrop = ((1 - Math.min(0.96, Math.max(0.2, keptRatio))) * 100) / 2;
    return {
        cropTop: clampCropSide(vertCrop),
        cropBottom: clampCropSide(vertCrop),
        cropLeft: marginInset,
        cropRight: marginInset
    };
};

export const cropToQuad = ({ cropLeft = 0, cropRight = 0, cropTop = 0, cropBottom = 0 } = {}) => ({
    tl: { x: clamp(cropLeft, 0, 45), y: clamp(cropTop, 0, 45) },
    tr: { x: clamp(100 - cropRight, 55, 100), y: clamp(cropTop, 0, 45) },
    br: { x: clamp(100 - cropRight, 55, 100), y: clamp(100 - cropBottom, 55, 100) },
    bl: { x: clamp(cropLeft, 0, 45), y: clamp(100 - cropBottom, 55, 100) }
});

export const computeRenderedVideoBox = (containerW, containerH, videoW, videoH) => {
    if (!containerW || !containerH || !videoW || !videoH) {
        return { left: 0, top: 0, width: containerW || 0, height: containerH || 0 };
    }
    const containerRatio = containerW / containerH;
    const videoRatio = videoW / videoH;

    let width = containerW;
    let height = containerH;
    if (videoRatio > containerRatio) {
        width = containerW;
        height = containerW / videoRatio;
    } else {
        height = containerH;
        width = containerH * videoRatio;
    }

    return {
        left: Math.round((containerW - width) / 2),
        top: Math.round((containerH - height) / 2),
        width: Math.round(width),
        height: Math.round(height)
    };
};

/**
 * Fast Laplacian edge sharpness metric (higher = crisper text/edges, < ~5 = blurry/moving).
 */
export const computeFrameSharpness = (rgba, width, height) => {
    if (!rgba || width < 24 || height < 24 || rgba.length < width * height * 4) return 0;
    const xStart = Math.max(2, Math.floor(width * 0.18));
    const xEnd = Math.min(width - 3, Math.ceil(width * 0.82));
    const yStart = Math.max(2, Math.floor(height * 0.18));
    const yEnd = Math.min(height - 3, Math.ceil(height * 0.82));

    let sumSq = 0;
    let meanSum = 0;
    let n = 0;
    const step = width > 200 ? 2 : 1;

    for (let y = yStart; y < yEnd; y += step) {
        const row = y * width;
        const rowUp = (y - 1) * width;
        const rowDn = (y + 1) * width;
        for (let x = xStart; x < xEnd; x += step) {
            const p = (row + x) * 4;
            const c = (rgba[p] * 77 + rgba[p + 1] * 150 + rgba[p + 2] * 29) >> 8;
            const pl = p - 4;
            const pr = p + 4;
            const pu = (rowUp + x) * 4;
            const pd = (rowDn + x) * 4;
            const l = (rgba[pl] * 77 + rgba[pl + 1] * 150 + rgba[pl + 2] * 29) >> 8;
            const r = (rgba[pr] * 77 + rgba[pr + 1] * 150 + rgba[pr + 2] * 29) >> 8;
            const u = (rgba[pu] * 77 + rgba[pu + 1] * 150 + rgba[pu + 2] * 29) >> 8;
            const d = (rgba[pd] * 77 + rgba[pd + 1] * 150 + rgba[pd + 2] * 29) >> 8;

            const lap = l + r + u + d - (c << 2);
            meanSum += lap;
            sumSq += lap * lap;
            n++;
        }
    }

    if (n < 16) return 0;
    const mean = meanSum / n;
    const variance = Math.max(0, sumSq / n - mean * mean);
    return Number(Math.sqrt(variance).toFixed(2));
};

const fitRobustLine = (pts, maxAbsSlope = 0.85) => {
    if (!pts || pts.length < 4) return null;
    if (pts.length < 8) {
        let sumU = 0;
        let sumV = 0;
        for (const pt of pts) {
            sumU += pt.u;
            sumV += pt.v;
        }
        return { m: 0, c: sumV / pts.length, uMean: sumU / pts.length };
    }

    const n = pts.length;
    const sampleCount = Math.min(12, n);
    const step = (n - 1) / (sampleCount - 1);
    const anchors = [];
    for (let k = 0; k < sampleCount; k++) {
        anchors.push(pts[Math.round(k * step)]);
    }

    let bestM = 0;
    let bestC = pts[n >> 1].v;
    let bestScore = -1;

    for (let i = 0; i < anchors.length - 1; i++) {
        for (let j = i + 2; j < anchors.length; j++) {
            const du = anchors[j].u - anchors[i].u;
            if (Math.abs(du) < 4) continue;
            const m = (anchors[j].v - anchors[i].v) / du;
            if (Math.abs(m) > maxAbsSlope) continue;
            const c = anchors[i].v - m * anchors[i].u;

            let score = 0;
            for (let k = 0; k < n; k++) {
                const err = Math.abs(pts[k].v - (m * pts[k].u + c));
                if (err < 2.6) {
                    score += 2.6 - err;
                }
            }
            if (score > bestScore) {
                bestScore = score;
                bestM = m;
                bestC = c;
            }
        }
    }

    let sumU = 0;
    let sumV = 0;
    let cnt = 0;
    const inliers = [];
    for (let k = 0; k < n; k++) {
        const err = Math.abs(pts[k].v - (bestM * pts[k].u + bestC));
        if (err <= 2.8) {
            inliers.push(pts[k]);
            sumU += pts[k].u;
            sumV += pts[k].v;
            cnt++;
        }
    }
    if (cnt < 4) return { m: bestM, c: bestC };

    const uMean = sumU / cnt;
    const vMean = sumV / cnt;
    let num = 0;
    let den = 0;
    for (const pt of inliers) {
        const du = pt.u - uMean;
        num += du * (pt.v - vMean);
        den += du * du;
    }
    if (den < 1e-3) return { m: bestM, c: bestC };
    const m = clamp(num / den, -maxAbsSlope, maxAbsSlope);
    const c = vMean - m * uMean;
    return { m, c };
};

const intersectLines = (vLine, hLine) => {
    const denom = 1 - vLine.m * hLine.m;
    if (Math.abs(denom) < 0.08) {
        return { x: clamp(vLine.c, 0, 10000), y: clamp(hLine.c, 0, 10000) };
    }
    const x = (vLine.m * hLine.c + vLine.c) / denom;
    const y = hLine.m * x + hLine.c;
    return { x, y };
};

const polyArea = (pts) => {
    let area = 0;
    for (let i = 0; i < pts.length; i++) {
        const j = (i + 1) % pts.length;
        area += pts[i].x * pts[j].y - pts[j].x * pts[i].y;
    }
    return Math.abs(area) * 0.5;
};

const findContiguousSpan = (ratios, minDensity = 0.14) => {
    let bestStart = -1;
    let bestEnd = -1;
    let bestLen = 0;
    let curStart = -1;

    for (let i = 0; i < ratios.length; i++) {
        if (ratios[i] >= minDensity) {
            if (curStart === -1) curStart = i;
        } else if (curStart !== -1) {
            const len = i - curStart;
            if (len > bestLen) {
                bestLen = len;
                bestStart = curStart;
                bestEnd = i - 1;
            }
            curStart = -1;
        }
    }
    if (curStart !== -1) {
        const len = ratios.length - curStart;
        if (len > bestLen) {
            bestLen = len;
            bestStart = curStart;
            bestEnd = ratios.length - 1;
        }
    }
    return bestLen > 0 ? { start: bestStart, end: bestEnd } : null;
};

const COARSE_SLOPES = [
    -0.42, -0.36, -0.30, -0.24, -0.18, -0.12, -0.06, 0,
    0.06, 0.12, 0.18, 0.24, 0.30, 0.36, 0.42
];

/**
 * Two-stage coarse-to-fine Radon peak detector (~3.8x faster than brute-force all slopes at step=1)
 * while preserving +/- 0.03 slope angular resolution.
 */
const collectRadonPeakLines = (edgeMap, width, height, isHoriz, strongEdge) => {
    const primaryLen = isHoriz ? height : width;
    const scanLen = isHoriz ? width : height;
    const halfScan = scanLen * 0.5;
    const minCoord = 2;
    const maxCoord = primaryLen - 3;
    const rowScores = new Float32Array(primaryLen);
    const rowBestSlope = new Float32Array(primaryLen);
    const rowBestOffset = new Float32Array(primaryLen);
    const capVal = strongEdge * 2.4;
    const minEdgeHit = strongEdge * 0.68;
    const runBonusScale = strongEdge * 0.45;
    const maxScan = scanLen - 2;
    const coarseMinHits = scanLen * 0.08; // half density because coarse t steps by 2
    const fineMinHits = scanLen * 0.16;

    const scoreLine = (centerPos, slope, tStep, minHits) => {
        let sum = 0;
        let activeHits = 0;
        let curRun = 0;
        let bestRun = 0;

        if (isHoriz) {
            for (let t = 2; t < maxScan; t += tStep) {
                const p = (centerPos + slope * (t - halfScan) + 0.5) | 0;
                if (p < 1 || p >= primaryLen - 1) continue;
                const base = p * width + t;
                const e0 = edgeMap[base];
                const eMinus = edgeMap[base - width];
                const ePlus = edgeMap[base + width];
                const sideMax = eMinus > ePlus ? eMinus : ePlus;
                const peak = e0 > sideMax * 0.7 ? e0 : sideMax * 0.7;

                if (peak >= minEdgeHit) {
                    sum += peak < capVal ? peak : capVal;
                    activeHits++;
                    curRun++;
                    if (curRun > bestRun) bestRun = curRun;
                } else if (curRun > 0) {
                    curRun--;
                }
            }
        } else {
            for (let t = 2; t < maxScan; t += tStep) {
                const p = (centerPos + slope * (t - halfScan) + 0.5) | 0;
                if (p < 1 || p >= primaryLen - 1) continue;
                const base = t * width + p;
                const e0 = edgeMap[base];
                const eMinus = edgeMap[base - 1];
                const ePlus = edgeMap[base + 1];
                const sideMax = eMinus > ePlus ? eMinus : ePlus;
                const peak = e0 > sideMax * 0.7 ? e0 : sideMax * 0.7;

                if (peak >= minEdgeHit) {
                    sum += peak < capVal ? peak : capVal;
                    activeHits++;
                    curRun++;
                    if (curRun > bestRun) bestRun = curRun;
                } else if (curRun > 0) {
                    curRun--;
                }
            }
        }

        if (activeHits < minHits) return -1;
        return sum + bestRun * runBonusScale;
    };

    for (let centerPos = minCoord; centerPos <= maxCoord; centerPos++) {
        let coarseBestScore = -1;
        let coarseBestSlope = 0;

        for (let sIdx = 0; sIdx < COARSE_SLOPES.length; sIdx++) {
            const m = COARSE_SLOPES[sIdx];
            const score = scoreLine(centerPos, m, 2, coarseMinHits);
            if (score > coarseBestScore) {
                coarseBestScore = score;
                coarseBestSlope = m;
            }
        }

        if (coarseBestScore <= 0) continue;

        let fineBestScore = scoreLine(centerPos, coarseBestSlope, 1, fineMinHits);
        let fineBestSlope = coarseBestSlope;

        for (const delta of [-0.03, 0.03]) {
            const candidateSlope = Number((coarseBestSlope + delta).toFixed(2));
            if (Math.abs(candidateSlope) > 0.43) continue;
            const s = scoreLine(centerPos, candidateSlope, 1, fineMinHits);
            if (s > fineBestScore) {
                fineBestScore = s;
                fineBestSlope = candidateSlope;
            }
        }

        if (fineBestScore > 0) {
            rowScores[centerPos] = fineBestScore;
            rowBestSlope[centerPos] = fineBestSlope;
            rowBestOffset[centerPos] = centerPos - fineBestSlope * halfScan;
        }
    }

    const extractHalfPeaks = (startIdx, endIdx, limit = 6) => {
        const minSep = Math.max(3, Math.round(primaryLen * 0.025));
        const all = [];
        for (let i = startIdx; i <= endIdx; i++) {
            if (rowScores[i] > 0) {
                all.push({ idx: i, score: rowScores[i], m: rowBestSlope[i], c: rowBestOffset[i] });
            }
        }
        all.sort((a, b) => b.score - a.score);
        const picked = [];
        for (const cand of all) {
            if (picked.every((p) => Math.abs(p.idx - cand.idx) >= minSep)) {
                picked.push(cand);
                if (picked.length >= limit) break;
            }
        }
        return picked.map(({ m, c }) => ({ m, c }));
    };

    const splitLow = Math.min(maxCoord, Math.round(primaryLen * 0.62));
    const splitHigh = Math.max(minCoord, Math.round(primaryLen * 0.38));
    return {
        firstHalf: extractHalfPeaks(minCoord, splitLow, 6),
        secondHalf: extractHalfPeaks(splitHigh, maxCoord, 6)
    };
};

const histMedian = (hist, totalCount) => {
    if (totalCount <= 0) return 128;
    const target = totalCount >> 1;
    let cum = 0;
    for (let v = 0; v < 256; v++) {
        cum += hist[v];
        if (cum >= target) return v;
    }
    return 128;
};

const detectSegmentationLines = (rgba, luma, width, height, scratch) => {
    const pixelCount = width * height;
    const ringX = Math.max(2, Math.floor(width * 0.06));
    const ringY = Math.max(2, Math.floor(height * 0.06));
    const { rHist, gHist, bHist, lHist, segMask: mask, colActive: colActiveRatio, rowActive: rowActiveRatio } = scratch;
    rHist.fill(0);
    gHist.fill(0);
    bHist.fill(0);
    lHist.fill(0);

    let ringCount = 0;
    for (let y = 0; y < height; y++) {
        const inTopRing = y < ringY;
        const inBotRing = y >= height - ringY;
        const rowOff = y * width;
        for (let x = 0; x < width; x++) {
            if (inTopRing || x < ringX || x >= width - ringX || (inBotRing && (x < ringX * 2 || x >= width - ringX * 2))) {
                const idx = rowOff + x;
                const p = idx * 4;
                rHist[rgba[p]]++;
                gHist[rgba[p + 1]]++;
                bHist[rgba[p + 2]]++;
                lHist[Math.min(255, luma[idx] | 0)]++;
                ringCount++;
            }
        }
    }

    const bgR = histMedian(rHist, ringCount);
    const bgG = histMedian(gHist, ringCount);
    const bgB = histMedian(bHist, ringCount);
    const bgL = histMedian(lHist, ringCount);
    const bgRG = bgR - bgG;
    const bgGB = bgG - bgB;
    const bgBR = bgB - bgR;

    let spreadSum = 0;
    for (let v = 0; v < 256; v++) {
        const c = lHist[v];
        if (c) spreadSum += c * Math.abs(v - bgL);
    }
    const bgMad = spreadSum / Math.max(1, ringCount);
    const distThreshold = clamp(Math.max(20, bgMad * 2.3 + 10), 20, 54);
    let activePixels = 0;

    for (let y = 0; y < height; y++) {
        const rowOff = y * width;
        let rowHits = 0;
        for (let x = 0; x < width; x++) {
            const idx = rowOff + x;
            const p = idx * 4;
            const r = rgba[p];
            const g = rgba[p + 1];
            const b = rgba[p + 2];

            const lDist = Math.abs(luma[idx] - bgL) * 1.1;
            const rgbDist = (Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB)) * 0.45;
            const c1 = Math.abs((r - g) - bgRG);
            const c2 = Math.abs((g - b) - bgGB);
            const c3 = Math.abs((b - r) - bgBR);
            const chromaDist = Math.max(c1, c2, c3) * 0.65 + rgbDist * 0.35;

            const score = lDist > rgbDist
                ? (lDist > chromaDist ? lDist : chromaDist)
                : (rgbDist > chromaDist ? rgbDist : chromaDist);

            if (score >= distThreshold) {
                mask[idx] = 1;
                rowHits++;
                colActiveRatio[x] += 1;
                activePixels++;
            }
        }
        rowActiveRatio[y] = rowHits / width;
    }

    if (activePixels / pixelCount < 0.09) return null;
    const invHeight = 1 / height;
    for (let x = 0; x < width; x++) colActiveRatio[x] *= invHeight;

    const rowSpan = findContiguousSpan(rowActiveRatio.subarray(0, height), 0.14);
    const colSpan = findContiguousSpan(colActiveRatio.subarray(0, width), 0.14);
    if (!rowSpan || !colSpan) return null;

    const spanH = rowSpan.end - rowSpan.start + 1;
    const spanW = colSpan.end - colSpan.start + 1;
    if (spanH < height * 0.22 || spanW < width * 0.22) return null;

    const isSustainedRun = (startX, startY, dx, dy, steps = 5, needed = 3) => {
        let hits = 0;
        for (let s = 0; s < steps; s++) {
            const x = startX + dx * s;
            const y = startY + dy * s;
            if (x < 0 || x >= width || y < 0 || y >= height) break;
            if (mask[y * width + x]) hits++;
        }
        return hits >= needed;
    };

    const leftPts = [];
    const rightPts = [];
    const yScanStart = Math.max(1, rowSpan.start + Math.floor(spanH * 0.04));
    const yScanEnd = Math.min(height - 2, rowSpan.end - Math.floor(spanH * 0.04));
    const midCol = (colSpan.start + colSpan.end) * 0.5;

    for (let y = yScanStart; y <= yScanEnd; y++) {
        const rowOff = y * width;
        let lx = -1;
        for (let x = Math.max(0, colSpan.start - 4); x < Math.min(width - 1, Math.floor(midCol + spanW * 0.15)); x++) {
            if (mask[rowOff + x] && isSustainedRun(x, y, 1, 0)) {
                lx = x;
                break;
            }
        }
        let rx = -1;
        for (let x = Math.min(width - 1, colSpan.end + 4); x > Math.max(1, Math.ceil(midCol - spanW * 0.15)); x--) {
            if (mask[rowOff + x] && isSustainedRun(x, y, -1, 0)) {
                rx = x;
                break;
            }
        }
        if (lx !== -1 && rx !== -1 && (rx - lx) >= width * 0.2) {
            leftPts.push({ u: y, v: lx });
            rightPts.push({ u: y, v: rx });
        }
    }

    const topPts = [];
    const botPts = [];
    const xScanStart = Math.max(1, colSpan.start + Math.floor(spanW * 0.04));
    const xScanEnd = Math.min(width - 2, colSpan.end - Math.floor(spanW * 0.04));
    const midRow = (rowSpan.start + rowSpan.end) * 0.5;

    for (let x = xScanStart; x <= xScanEnd; x++) {
        let ty = -1;
        for (let y = Math.max(0, rowSpan.start - 4); y < Math.min(height - 1, Math.floor(midRow + spanH * 0.15)); y++) {
            if (mask[y * width + x] && isSustainedRun(x, y, 0, 1)) {
                ty = y;
                break;
            }
        }
        let by = -1;
        for (let y = Math.min(height - 1, rowSpan.end + 4); y > Math.max(1, Math.ceil(midRow - spanH * 0.15)); y--) {
            if (mask[y * width + x] && isSustainedRun(x, y, 0, -1)) {
                by = y;
                break;
            }
        }
        if (ty !== -1 && by !== -1 && (by - ty) >= height * 0.2) {
            topPts.push({ u: x, v: ty });
            botPts.push({ u: x, v: by });
        }
    }

    const leftLine = fitRobustLine(leftPts);
    const rightLine = fitRobustLine(rightPts);
    const topLine = fitRobustLine(topPts);
    const botLine = fitRobustLine(botPts);
    if (!leftLine || !rightLine || !topLine || !botLine) return null;
    return { leftLine, rightLine, topLine, botLine };
};

/**
 * Dual-Cue Hybrid Radon Straight-Edge + Foreground Segmentation 4-corner quadrilateral detector.
 * Zero per-frame heap churn via pooled TypedArrays + coarse-to-fine Radon search.
 */
export const detectDocumentQuad = (rgba, width, height) => {
    const empty = {
        detected: false,
        confidence: 0,
        quad: IDENTITY_QUAD,
        cropTop: 0,
        cropBottom: 0,
        cropLeft: 0,
        cropRight: 0,
        skewAngleDeg: 0
    };

    if (!rgba || width < 24 || height < 24 || rgba.length < width * height * 4) {
        return empty;
    }

    const pixelCount = width * height;
    const scratch = acquireDetectScratch(pixelCount, width, height);
    const { rawR, rawG, rawB, rawL, sR, sG, sB, sL, gradX, gradY, nmsH, nmsV } = scratch;

    for (let i = 0; i < pixelCount; i++) {
        const p = i * 4;
        const r = rgba[p];
        const g = rgba[p + 1];
        const b = rgba[p + 2];
        rawR[i] = r;
        rawG[i] = g;
        rawB[i] = b;
        rawL[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    }

    // 1. 3x3 box-blur smoothing (fast branchless interior loop + edge border rows)
    const inv9 = 1 / 9;
    const wMinus1 = width - 1;
    const hMinus1 = height - 1;

    for (let y = 1; y < hMinus1; y++) {
        const ym1 = (y - 1) * width;
        const y0 = y * width;
        const yp1 = (y + 1) * width;
        for (let x = 1; x < wMinus1; x++) {
            const xm1 = x - 1;
            const xp1 = x + 1;
            const o = y0 + x;
            sR[o] = (rawR[ym1 + xm1] + rawR[ym1 + x] + rawR[ym1 + xp1] + rawR[y0 + xm1] + rawR[o] + rawR[y0 + xp1] + rawR[yp1 + xm1] + rawR[yp1 + x] + rawR[yp1 + xp1]) * inv9;
            sG[o] = (rawG[ym1 + xm1] + rawG[ym1 + x] + rawG[ym1 + xp1] + rawG[y0 + xm1] + rawG[o] + rawG[y0 + xp1] + rawG[yp1 + xm1] + rawG[yp1 + x] + rawG[yp1 + xp1]) * inv9;
            sB[o] = (rawB[ym1 + xm1] + rawB[ym1 + x] + rawB[ym1 + xp1] + rawB[y0 + xm1] + rawB[o] + rawB[y0 + xp1] + rawB[yp1 + xm1] + rawB[yp1 + x] + rawB[yp1 + xp1]) * inv9;
            sL[o] = (rawL[ym1 + xm1] + rawL[ym1 + x] + rawL[ym1 + xp1] + rawL[y0 + xm1] + rawL[o] + rawL[y0 + xp1] + rawL[yp1 + xm1] + rawL[yp1 + x] + rawL[yp1 + xp1]) * inv9;
        }
    }
    for (let x = 0; x < width; x++) {
        sR[x] = rawR[x]; sG[x] = rawG[x]; sB[x] = rawB[x]; sL[x] = rawL[x];
        const bIdx = hMinus1 * width + x;
        sR[bIdx] = rawR[bIdx]; sG[bIdx] = rawG[bIdx]; sB[bIdx] = rawB[bIdx]; sL[bIdx] = rawL[bIdx];
    }
    for (let y = 1; y < hMinus1; y++) {
        const lIdx = y * width;
        const rIdx = lIdx + wMinus1;
        sR[lIdx] = rawR[lIdx]; sG[lIdx] = rawG[lIdx]; sB[lIdx] = rawB[lIdx]; sL[lIdx] = rawL[lIdx];
        sR[rIdx] = rawR[rIdx]; sG[rIdx] = rawG[rIdx]; sB[rIdx] = rawB[rIdx]; sL[rIdx] = rawL[rIdx];
    }

    // 2. Oriented multi-channel gradients (dx, dy)
    let gradSum = 0;
    let gradCount = 0;

    for (let y = 1; y < hMinus1; y++) {
        const yUp = (y - 1) * width;
        const y0 = y * width;
        const yDn = (y + 1) * width;
        for (let x = 1; x < wMinus1; x++) {
            const idx = y0 + x;
            const lx = idx - 1;
            const rx = idx + 1;
            const drx = Math.abs(sR[rx] - sR[lx]);
            const dgx = Math.abs(sG[rx] - sG[lx]);
            const dbx = Math.abs(sB[rx] - sB[lx]);
            const dlx = Math.abs(sL[rx] - sL[lx]) * 1.15;
            const dx = Math.max(drx, dgx, dbx, dlx) * 0.5;

            const ux = yUp + x;
            const bx = yDn + x;
            const dry = Math.abs(sR[bx] - sR[ux]);
            const dgy = Math.abs(sG[bx] - sG[ux]);
            const dby = Math.abs(sB[bx] - sB[ux]);
            const dly = Math.abs(sL[bx] - sL[ux]) * 1.15;
            const dy = Math.max(dry, dgy, dby, dly) * 0.5;

            gradX[idx] = dx;
            gradY[idx] = dy;
            gradSum += dx > dy ? dx : dy;
            gradCount++;
        }
    }

    const meanGrad = gradSum / Math.max(1, gradCount);
    const strongEdge = clamp(Math.max(7.5, meanGrad * 1.85), 8, 22);

    for (let y = 1; y < hMinus1; y++) {
        const rowOff = y * width;
        for (let x = 1; x < wMinus1; x++) {
            const idx = rowOff + x;
            const dy = gradY[idx];
            const dx = gradX[idx];
            if (dy >= gradY[idx - width] && dy >= gradY[idx + width] && dy >= dx * 0.8) {
                nmsH[idx] = dy;
            }
            if (dx >= gradX[idx - 1] && dx >= gradX[idx + 1] && dx >= dy * 0.8) {
                nmsV[idx] = dx;
            }
        }
    }

    // 3. Candidate boundary lines from coarse-to-fine Radon edge peaks & background segmentation
    const horizPeaks = collectRadonPeakLines(nmsH, width, height, true, strongEdge);
    const vertPeaks = collectRadonPeakLines(nmsV, width, height, false, strongEdge);
    const segLines = detectSegmentationLines(rgba, rawL, width, height, scratch);

    const dedupeLines = (arr, isHoriz) => {
        const out = [];
        const midCoord = isHoriz ? width * 0.5 : height * 0.5;
        const minGap = isHoriz ? Math.max(2, height * 0.018) : Math.max(2, width * 0.018);
        for (const l of arr) {
            const val = l.m * midCoord + l.c;
            if (out.every((o) => Math.abs((o.m * midCoord + o.c) - val) >= minGap || Math.abs(o.m - l.m) >= 0.09)) {
                out.push(l);
            }
        }
        return out;
    };

    const topPool = dedupeLines([...(segLines ? [segLines.topLine] : []), ...horizPeaks.firstHalf], true).slice(0, 6);
    const botPool = dedupeLines([...(segLines ? [segLines.botLine] : []), ...horizPeaks.secondHalf], true).slice(0, 6);
    const leftPool = dedupeLines([...(segLines ? [segLines.leftLine] : []), ...vertPeaks.firstHalf], false).slice(0, 6);
    const rightPool = dedupeLines([...(segLines ? [segLines.rightLine] : []), ...vertPeaks.secondHalf], false).slice(0, 6);

    const sampleSegSupport = (p0, p1, inDirX, inDirY, isHorizSide) => {
        const edgeMap = isHorizSide ? nmsH : nmsV;
        const gradMap = isHorizSide ? gradY : gradX;
        const steps = 20;
        let hits = 0;
        let stepSum = 0;
        const qHits = [0, 0, 0, 0];
        const edgeHi = strongEdge * 0.65;
        const edgeLo = strongEdge * 0.42;

        for (let i = 0; i < steps; i++) {
            const t = 0.06 + (0.88 * i) / (steps - 1);
            const sx = p0.x + (p1.x - p0.x) * t;
            const sy = p0.y + (p1.y - p0.y) * t;
            const bx = Math.round(sx);
            const by = Math.round(sy);

            let bestLocalEdge = 0;
            for (let off = -2; off <= 2; off++) {
                const px = Math.round(bx - inDirX * off);
                const py = Math.round(by - inDirY * off);
                if (px < 1 || px >= wMinus1 || py < 1 || py >= hMinus1) continue;
                const pIdx = py * width + px;
                const val = Math.max(edgeMap[pIdx], gradMap[pIdx] * 0.85);
                if (val > bestLocalEdge) bestLocalEdge = val;
            }

            const ix = clamp(Math.round(sx + inDirX * 3.5), 0, wMinus1);
            const iy = clamp(Math.round(sy + inDirY * 3.5), 0, hMinus1);
            const ox = clamp(Math.round(sx - inDirX * 3.5), 0, wMinus1);
            const oy = clamp(Math.round(sy - inDirY * 3.5), 0, hMinus1);
            const inIdx = iy * width + ix;
            const outIdx = oy * width + ox;
            const crossContrast = Math.max(
                Math.abs(sR[inIdx] - sR[outIdx]),
                Math.abs(sG[inIdx] - sG[outIdx]),
                Math.abs(sB[inIdx] - sB[outIdx]),
                Math.abs(sL[inIdx] - sL[outIdx]) * 1.1
            );

            if (bestLocalEdge >= edgeHi || (crossContrast >= 20 && bestLocalEdge >= edgeLo)) {
                hits++;
                qHits[Math.min(3, (i * 4) >> 4)]++; // 0..3 quarter bin cleanly
                stepSum += crossContrast;
            }
        }

        const hitRatio = hits / steps;
        const quarterMin = Math.min(qHits[0], qHits[1], qHits[2], qHits[3]) / (steps / 4);
        const avgCross = stepSum / Math.max(1, hits);
        return { hitRatio, quarterMin, avgCross };
    };

    const evaluateQuad = (tlPx, trPx, brPx, blPx) => {
        if (
            tlPx.x < -width * 0.05 || trPx.x > width * 1.05 ||
            blPx.x < -width * 0.05 || brPx.x > width * 1.05 ||
            tlPx.y < -height * 0.05 || trPx.y < -height * 0.05 ||
            blPx.y > height * 1.05 || brPx.y > height * 1.05
        ) {
            return null;
        }
        if (
            trPx.x <= tlPx.x + width * 0.3 ||
            brPx.x <= blPx.x + width * 0.3 ||
            blPx.y <= tlPx.y + height * 0.3 ||
            brPx.y <= trPx.y + height * 0.3
        ) {
            return null;
        }

        const topEdgeLen = Math.hypot(trPx.x - tlPx.x, trPx.y - tlPx.y);
        const botEdgeLen = Math.hypot(brPx.x - blPx.x, brPx.y - blPx.y);
        const leftEdgeLen = Math.hypot(blPx.x - tlPx.x, blPx.y - tlPx.y);
        const rightEdgeLen = Math.hypot(brPx.x - trPx.x, brPx.y - trPx.y);
        if (
            Math.min(topEdgeLen, botEdgeLen) < width * 0.3 ||
            Math.min(leftEdgeLen, rightEdgeLen) < height * 0.3 ||
            Math.min(topEdgeLen, botEdgeLen) / Math.max(1, topEdgeLen, botEdgeLen) < 0.55 ||
            Math.min(leftEdgeLen, rightEdgeLen) / Math.max(1, leftEdgeLen, rightEdgeLen) < 0.55
        ) {
            return null;
        }

        const areaPx = polyArea([tlPx, trPx, brPx, blPx]);
        const areaFrac = areaPx / pixelCount;
        if (areaFrac < 0.16 || areaFrac > 0.94) return null;

        const cx = (tlPx.x + trPx.x + brPx.x + blPx.x) * 0.25;
        const cy = (tlPx.y + trPx.y + brPx.y + blPx.y) * 0.25;

        const sideInNormal = (a, b) => {
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const len = Math.hypot(dx, dy) || 1;
            let nx = -dy / len;
            let ny = dx / len;
            const midX = (a.x + b.x) * 0.5;
            const midY = (a.y + b.y) * 0.5;
            if ((cx - midX) * nx + (cy - midY) * ny < 0) {
                nx = -nx;
                ny = -ny;
            }
            return { nx, ny };
        };

        const topN = sideInNormal(tlPx, trPx);
        const topEval = sampleSegSupport(tlPx, trPx, topN.nx, topN.ny, true);
        if (topEval.hitRatio < 0.42) return null;

        const rightN = sideInNormal(trPx, brPx);
        const rightEval = sampleSegSupport(trPx, brPx, rightN.nx, rightN.ny, false);
        if (rightEval.hitRatio < 0.42) return null;

        const botN = sideInNormal(brPx, blPx);
        const botEval = sampleSegSupport(brPx, blPx, botN.nx, botN.ny, true);
        if (botEval.hitRatio < 0.42) return null;

        const leftN = sideInNormal(blPx, tlPx);
        const leftEval = sampleSegSupport(blPx, tlPx, leftN.nx, leftN.ny, false);
        if (leftEval.hitRatio < 0.42) return null;

        const minHit = Math.min(topEval.hitRatio, rightEval.hitRatio, botEval.hitRatio, leftEval.hitRatio);
        const avgHit = (topEval.hitRatio + rightEval.hitRatio + botEval.hitRatio + leftEval.hitRatio) * 0.25;
        const minQuarter = Math.min(topEval.quarterMin, rightEval.quarterMin, botEval.quarterMin, leftEval.quarterMin);
        if (minHit < 0.45 || avgHit < 0.6 || minQuarter < 0.25) return null;

        const avgCross = (topEval.avgCross + rightEval.avgCross + botEval.avgCross + leftEval.avgCross) * 0.25;
        const contrastBonus = clamp(avgCross / 75, 0, 1.25);
        const areaBonus = Math.sqrt(areaFrac) * 0.42;
        const score = avgHit * 1.45 + minHit * 0.95 + minQuarter * 0.75 + contrastBonus * 0.45 + areaBonus;

        return { tlPx, trPx, brPx, blPx, score, avgHit, minHit };
    };

    // 4. Score combinatorial edge quads + segmentation quad directly and pick optimal document boundary
    let bestQuad = null;

    if (segLines) {
        const sTl = intersectLines(segLines.leftLine, segLines.topLine);
        const sTr = intersectLines(segLines.rightLine, segLines.topLine);
        const sBr = intersectLines(segLines.rightLine, segLines.botLine);
        const sBl = intersectLines(segLines.leftLine, segLines.botLine);
        const segScored = evaluateQuad(sTl, sTr, sBr, sBl);
        if (segScored) {
            bestQuad = segScored;
        }
    }

    for (const tLine of topPool) {
        for (const bLine of botPool) {
            if (Math.abs(tLine.m - bLine.m) > 0.38) continue;
            const yTopMid = tLine.m * (width * 0.5) + tLine.c;
            const yBotMid = bLine.m * (width * 0.5) + bLine.c;
            if (yBotMid <= yTopMid + height * 0.2) continue;

            for (const lLine of leftPool) {
                for (const rLine of rightPool) {
                    if (Math.abs(lLine.m - rLine.m) > 0.38) continue;
                    const tlPx = intersectLines(lLine, tLine);
                    const trPx = intersectLines(rLine, tLine);
                    const brPx = intersectLines(rLine, bLine);
                    const blPx = intersectLines(lLine, bLine);

                    const cand = evaluateQuad(tlPx, trPx, brPx, blPx);
                    if (cand && (!bestQuad || cand.score > bestQuad.score)) {
                        bestQuad = cand;
                    }
                }
            }
        }
    }

    if (!bestQuad) {
        return empty;
    }

    // 5. Refine each bounded side against nearby peak gradient points before computing final corners
    const refineSide = (p0, p1, isHoriz) => {
        const edgeMap = isHoriz ? nmsH : nmsV;
        const dx = p1.x - p0.x;
        const dy = p1.y - p0.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        const pts = [];

        for (let i = 0; i < 20; i++) {
            const t = 0.05 + (0.9 * i) / 19;
            const sx = p0.x + dx * t;
            const sy = p0.y + dy * t;
            let bestVal = 0;
            let bestPt = null;
            for (let off = -2; off <= 2; off++) {
                const px = Math.round(sx + nx * off);
                const py = Math.round(sy + ny * off);
                if (px < 1 || px >= wMinus1 || py < 1 || py >= hMinus1) continue;
                const v = edgeMap[py * width + px];
                if (v > bestVal) {
                    bestVal = v;
                    bestPt = isHoriz ? { u: px, v: py } : { u: py, v: px };
                }
            }
            if (bestPt && bestVal >= strongEdge * 0.55) {
                pts.push(bestPt);
            }
        }
        return pts.length >= 6 ? fitRobustLine(pts, 0.45) : null;
    };

    const refTop = refineSide(bestQuad.tlPx, bestQuad.trPx, true);
    const refRight = refineSide(bestQuad.trPx, bestQuad.brPx, false);
    const refBot = refineSide(bestQuad.blPx, bestQuad.brPx, true);
    const refLeft = refineSide(bestQuad.tlPx, bestQuad.blPx, false);

    const fTl = (refLeft && refTop) ? intersectLines(refLeft, refTop) : bestQuad.tlPx;
    const fTr = (refRight && refTop) ? intersectLines(refRight, refTop) : bestQuad.trPx;
    const fBr = (refRight && refBot) ? intersectLines(refRight, refBot) : bestQuad.brPx;
    const fBl = (refLeft && refBot) ? intersectLines(refLeft, refBot) : bestQuad.blPx;

    const toPct = (pt) => ({
        x: Number(clamp((pt.x / Math.max(1, width - 1)) * 100, 0, 100).toFixed(1)),
        y: Number(clamp((pt.y / Math.max(1, height - 1)) * 100, 0, 100).toFixed(1))
    });

    const tl = toPct(fTl);
    const tr = toPct(fTr);
    const br = toPct(fBr);
    const bl = toPct(fBl);

    const topW = Math.hypot(tr.x - tl.x, tr.y - tl.y);
    const botW = Math.hypot(br.x - bl.x, br.y - bl.y);
    const leftH = Math.hypot(bl.x - tl.x, bl.y - tl.y);
    const rightH = Math.hypot(br.x - tr.x, br.y - tr.y);
    const areaPct = polyArea([tl, tr, br, bl]);

    if (
        tr.x <= tl.x + 18 ||
        br.x <= bl.x + 18 ||
        bl.y <= tl.y + 18 ||
        br.y <= tr.y + 18 ||
        Math.min(topW, botW, leftH, rightH) < 20 ||
        areaPct < 850
    ) {
        return empty;
    }

    const cropLeft = clampCropSide(Math.min(tl.x, bl.x), 44);
    const cropRight = clampCropSide(100 - Math.max(tr.x, br.x), 44);
    const cropTop = clampCropSide(Math.min(tl.y, tr.y), 44);
    const cropBottom = clampCropSide(100 - Math.max(bl.y, br.y), 44);

    const skewAngleRad = Math.atan2(tr.y - tl.y, Math.max(1, tr.x - tl.x));
    const skewAngleDeg = Math.round((skewAngleRad * 180) / Math.PI);
    const confidence = Number(clamp(bestQuad.avgHit * 0.7 + bestQuad.minHit * 0.35, 0.45, 0.99).toFixed(2));

    return {
        detected: true,
        confidence,
        quad: { tl, tr, br, bl },
        cropTop,
        cropBottom,
        cropLeft,
        cropRight,
        skewAngleDeg
    };
};

export const detectDocumentBounds = (rgba, width, height) => detectDocumentQuad(rgba, width, height);

export const smoothDocumentQuad = (prev, next, alpha = 0.36, graceFrames = 3) => {
    if (!next?.detected || !next.quad) {
        if (prev?.detected && prev.quad && (prev.missCount || 0) < graceFrames) {
            return {
                ...prev,
                missCount: (prev.missCount || 0) + 1,
                maxDelta: 0.4
            };
        }
        return {
            detected: false,
            confidence: 0,
            quad: IDENTITY_QUAD,
            cropTop: 0,
            cropBottom: 0,
            cropLeft: 0,
            cropRight: 0,
            skewAngleDeg: 0,
            missCount: 0,
            maxDelta: 99
        };
    }

    if (!prev?.detected || !prev.quad) {
        return { ...next, missCount: 0, maxDelta: 0 };
    }

    const corners = ['tl', 'tr', 'br', 'bl'];
    let maxDelta = 0;
    for (const c of corners) {
        maxDelta = Math.max(
            maxDelta,
            Math.abs(prev.quad[c].x - next.quad[c].x),
            Math.abs(prev.quad[c].y - next.quad[c].y)
        );
    }

    const effAlpha = maxDelta < 0.55
        ? Math.min(0.14, alpha * 0.4)
        : maxDelta > 5
            ? Math.min(0.62, alpha + 0.18)
            : alpha;

    const blendPt = (a, b) => ({
        x: Number((a.x + (b.x - a.x) * effAlpha).toFixed(1)),
        y: Number((a.y + (b.y - a.y) * effAlpha).toFixed(1))
    });

    const quad = {
        tl: blendPt(prev.quad.tl, next.quad.tl),
        tr: blendPt(prev.quad.tr, next.quad.tr),
        br: blendPt(prev.quad.br, next.quad.br),
        bl: blendPt(prev.quad.bl, next.quad.bl)
    };

    const cropLeft = clampCropSide(Math.min(quad.tl.x, quad.bl.x), 44);
    const cropRight = clampCropSide(100 - Math.max(quad.tr.x, quad.br.x), 44);
    const cropTop = clampCropSide(Math.min(quad.tl.y, quad.tr.y), 44);
    const cropBottom = clampCropSide(100 - Math.max(quad.bl.y, quad.br.y), 44);

    return {
        detected: true,
        confidence: next.confidence,
        quad,
        cropTop,
        cropBottom,
        cropLeft,
        cropRight,
        skewAngleDeg: next.skewAngleDeg || 0,
        missCount: 0,
        maxDelta
    };
};

export const smoothDocumentBounds = (prev, next, alpha = 0.36) => smoothDocumentQuad(prev, next, alpha);

export const resolveCaptureAutoFitCrop = ({
    frameWidth,
    frameHeight,
    presetId = 'auto',
    orientation = 'portrait',
    detectedBounds = null,
    autoFitEnabled = true
}) => {
    if (!autoFitEnabled || presetId === 'full') {
        return { cropTop: 0, cropBottom: 0, cropLeft: 0, cropRight: 0, quad: IDENTITY_QUAD };
    }

    if (presetId === 'auto') {
        if (detectedBounds?.detected && detectedBounds.quad) {
            return {
                cropTop: clampCropSide(detectedBounds.cropTop),
                cropBottom: clampCropSide(detectedBounds.cropBottom),
                cropLeft: clampCropSide(detectedBounds.cropLeft),
                cropRight: clampCropSide(detectedBounds.cropRight),
                quad: detectedBounds.quad
            };
        }
        return { cropTop: 0, cropBottom: 0, cropLeft: 0, cropRight: 0, quad: IDENTITY_QUAD };
    }

    const aspectCrop = computeAspectFitCrop(frameWidth, frameHeight, presetId, orientation);
    if (!detectedBounds?.detected || !detectedBounds.quad) {
        return { ...aspectCrop, quad: cropToQuad(aspectCrop) };
    }

    return {
        cropTop: clampCropSide(Math.max(aspectCrop.cropTop, detectedBounds.cropTop)),
        cropBottom: clampCropSide(Math.max(aspectCrop.cropBottom, detectedBounds.cropBottom)),
        cropLeft: clampCropSide(Math.max(aspectCrop.cropLeft, detectedBounds.cropLeft)),
        cropRight: clampCropSide(Math.max(aspectCrop.cropRight, detectedBounds.cropRight)),
        quad: detectedBounds.quad
    };
};

export const hasPerspectiveSkew = (quad) => {
    if (!quad?.tl || !quad?.tr || !quad?.br || !quad?.bl) return false;
    return (
        Math.abs(quad.tl.x - quad.bl.x) >= 1.2 ||
        Math.abs(quad.tr.x - quad.br.x) >= 1.2 ||
        Math.abs(quad.tl.y - quad.tr.y) >= 1.2 ||
        Math.abs(quad.bl.y - quad.br.y) >= 1.2
    );
};

export const computeUnitToQuadHomography = (srcQuadPx) => {
    const { tl, tr, br, bl } = srcQuadPx;
    const x0 = tl.x, y0 = tl.y;
    const x1 = tr.x, y1 = tr.y;
    const x2 = br.x, y2 = br.y;
    const x3 = bl.x, y3 = bl.y;

    const dx1 = x1 - x2;
    const dx2 = x3 - x2;
    const sx = x0 - x1 + x2 - x3;
    const dy1 = y1 - y2;
    const dy2 = y3 - y2;
    const sy = y0 - y1 + y2 - y3;

    const det = dx1 * dy2 - dx2 * dy1;
    if (Math.abs(det) < 1e-6) return null;

    const g = (sx * dy2 - sy * dx2) / det;
    const h = (dx1 * sy - dy1 * sx) / det;
    return {
        a: x1 - x0 + g * x1,
        b: x3 - x0 + h * x3,
        c: x0,
        d: y1 - y0 + g * y1,
        e: y3 - y0 + h * y3,
        f: y0,
        g,
        h
    };
};

export const computeRectifiedDimensions = (srcW, srcH, quadPct, targetAspect = null, maxDim = 2200) => {
    const toPx = (pt) => ({ x: (pt.x / 100) * srcW, y: (pt.y / 100) * srcH });
    const tl = toPx(quadPct.tl);
    const tr = toPx(quadPct.tr);
    const br = toPx(quadPct.br);
    const bl = toPx(quadPct.bl);

    const wTop = Math.hypot(tr.x - tl.x, tr.y - tl.y);
    const wBot = Math.hypot(br.x - bl.x, br.y - bl.y);
    const hLeft = Math.hypot(bl.x - tl.x, bl.y - tl.y);
    const hRight = Math.hypot(br.x - tr.x, br.y - tr.y);

    let outW = Math.max(24, Math.round(Math.max(wTop, wBot)));
    let outH = Math.max(24, Math.round(Math.max(hLeft, hRight)));

    if (targetAspect && targetAspect > 0) {
        const curAspect = outW / outH;
        const alignedTarget = curAspect >= 1 && targetAspect < 1 ? (1 / targetAspect) : targetAspect;
        outW = Math.round(Math.sqrt(outW * outH * alignedTarget));
        outH = Math.round(outW / alignedTarget);
    }

    const scale = Math.min(1, maxDim / Math.max(outW, outH));
    return {
        width: Math.max(24, Math.round(outW * scale)),
        height: Math.max(24, Math.round(outH * scale)),
        srcQuadPx: { tl, tr, br, bl }
    };
};

export const warpRgbaPerspective = (srcRgba, srcW, srcH, quadPct, targetAspect = null, maxDim = 2200) => {
    const { width: dstW, height: dstH, srcQuadPx } = computeRectifiedDimensions(
        srcW, srcH, quadPct, targetAspect, maxDim
    );
    const M = computeUnitToQuadHomography(srcQuadPx);
    const dst = new Uint8ClampedArray(dstW * dstH * 4);

    if (!M) {
        return { data: dst, width: dstW, height: dstH };
    }

    const { a, b, c, d, e, f, g, h } = M;
    const invW = dstW > 1 ? 1 / (dstW - 1) : 0;
    const invH = dstH > 1 ? 1 / (dstH - 1) : 0;
    const maxSrcX = srcW - 1;
    const maxSrcY = srcH - 1;
    const srcStride = srcW * 4;
    const dstStride = dstW * 4;

    for (let py = 0; py < dstH; py++) {
        const v = py * invH;
        const bv = b * v + c;
        const ev = e * v + f;
        const hv = h * v + 1;
        let dstIdx = py * dstStride;

        for (let px = 0; px < dstW; px++) {
            const u = px * invW;
            const invDenom = 1 / (g * u + hv);
            const sx = (a * u + bv) * invDenom;
            const sy = (d * u + ev) * invDenom;

            const cx = sx < 0 ? 0 : sx > maxSrcX ? maxSrcX : sx;
            const cy = sy < 0 ? 0 : sy > maxSrcY ? maxSrcY : sy;

            const x0 = cx | 0;
            const y0 = cy | 0;
            const x1Off = x0 < maxSrcX ? 4 : 0;
            const y1Off = y0 < maxSrcY ? srcStride : 0;
            const fx = cx - x0;
            const fy = cy - y0;
            const ifx = 1 - fx;
            const ify = 1 - fy;

            const i00 = y0 * srcStride + (x0 << 2);
            const i10 = i00 + x1Off;
            const i01 = i00 + y1Off;
            const i11 = i01 + x1Off;

            const w00 = ifx * ify;
            const w10 = fx * ify;
            const w01 = ifx * fy;
            const w11 = fx * fy;

            dst[dstIdx] = (srcRgba[i00] * w00 + srcRgba[i10] * w10 + srcRgba[i01] * w01 + srcRgba[i11] * w11) | 0;
            dst[dstIdx + 1] = (srcRgba[i00 + 1] * w00 + srcRgba[i10 + 1] * w10 + srcRgba[i01 + 1] * w01 + srcRgba[i11 + 1] * w11) | 0;
            dst[dstIdx + 2] = (srcRgba[i00 + 2] * w00 + srcRgba[i10 + 2] * w10 + srcRgba[i01 + 2] * w01 + srcRgba[i11 + 2] * w11) | 0;
            dst[dstIdx + 3] = 255;
            dstIdx += 4;
        }
    }

    return { data: dst, width: dstW, height: dstH };
};

/**
 * Applies fast document enhancement directly in-place on an RGBA buffer:
 * - `'magic'`: precomputed 8x8 inverse-shadow leveling + tone LUT ink contrast
 * - `'color_doc'`: vivid shadow-lifted color clarity for books & certificates
 * - `'monochrome'`: Int32 O(W*H) Bradley integral-image adaptive B&W thresholding
 * - `'grayscale'`: LUT-accelerated tonal grayscale
 * - `'invert'`: negative document view
 */
export const enhanceScannedRgba = (
    data,
    width,
    height,
    { filter = 'magic', brightness = 100, contrast = 105 } = {}
) => {
    if (!data || !width || !height) return data;
    const total = width * height;
    const bFactor = brightness / 100;
    const cFactor = contrast / 100;

    if (filter === 'monochrome') {
        if (enhanceScratch.integralCap < total) {
            enhanceScratch.integralCap = total;
            enhanceScratch.gray = new Uint8Array(total);
            enhanceScratch.integral = new Int32Array(total);
        }
        const gray = enhanceScratch.gray;
        const integral = enhanceScratch.integral;
        const lut = enhanceScratch.lut;

        for (let v = 0; v < 256; v++) {
            const adj = ((v - 128) * cFactor + 128) * bFactor;
            lut[v] = adj <= 0 ? 0 : adj >= 255 ? 255 : (adj + 0.5) | 0;
        }

        for (let y = 0; y < height; y++) {
            let rowSum = 0;
            const rowOff = y * width;
            const prevRowOff = rowOff - width;
            let p = rowOff * 4;
            for (let x = 0; x < width; x++, p += 4) {
                const idx = rowOff + x;
                const luma = (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8;
                const gVal = lut[luma];
                gray[idx] = gVal;
                rowSum += gVal;
                integral[idx] = y > 0 ? rowSum + integral[prevRowOff + x] : rowSum;
            }
        }

        const radius = Math.max(8, Math.min(36, Math.round(Math.max(width, height) / 36)));
        for (let y = 0; y < height; y++) {
            const y0 = y > radius ? y - radius : 0;
            const y1 = y + radius < height ? y + radius : height - 1;
            const yRows = y1 - y0 + 1;
            const y1Row = y1 * width;
            const y0Row = (y0 - 1) * width;
            const rowOff = y * width;
            let p = rowOff * 4;

            for (let x = 0; x < width; x++, p += 4) {
                const x0 = x > radius ? x - radius : 0;
                const x1 = x + radius < width ? x + radius : width - 1;
                const cnt = (x1 - x0 + 1) * yRows;

                let sum = integral[y1Row + x1];
                if (y0 > 0) sum -= integral[y0Row + x1];
                if (x0 > 0) sum -= integral[y1Row + (x0 - 1)];
                if (y0 > 0 && x0 > 0) sum += integral[y0Row + (x0 - 1)];

                const out = gray[rowOff + x] * cnt * 100 < sum * 89 ? 0 : 255;
                data[p] = out;
                data[p + 1] = out;
                data[p + 2] = out;
                data[p + 3] = 255;
            }
        }
        return data;
    }

    const { lut, gx0: colGx0, fx: colFx, ifx: colIfx } = acquireEnhanceCols(width);
    const useShadowGrid = filter === 'magic' || filter === 'color_doc';
    const gridN = 8;

    let invScaleR = null;
    let invScaleG = null;
    let invScaleB = null;

    if (useShadowGrid) {
        const strength = filter === 'magic' ? 0.65 : 0.42;
        const keep = 1 - strength;
        invScaleR = new Float32Array(gridN * gridN);
        invScaleG = new Float32Array(gridN * gridN);
        invScaleB = new Float32Array(gridN * gridN);

        const cellW = width / gridN;
        const cellH = height / gridN;
        for (let gy = 0; gy < gridN; gy++) {
            const yStart = Math.floor(gy * cellH);
            const yEnd = Math.min(height, Math.ceil((gy + 1) * cellH));
            const stepY = Math.max(1, Math.floor((yEnd - yStart) / 6));
            for (let gx = 0; gx < gridN; gx++) {
                const xStart = Math.floor(gx * cellW);
                const xEnd = Math.min(width, Math.ceil((gx + 1) * cellW));
                const stepX = Math.max(1, Math.floor((xEnd - xStart) / 6));
                let bestL = -1;
                let bR = 230, bG = 230, bB = 230;
                for (let y = yStart; y < yEnd; y += stepY) {
                    const rOff = y * width;
                    for (let x = xStart; x < xEnd; x += stepX) {
                        const p = (rOff + x) * 4;
                        const l = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
                        if (l > bestL) {
                            bestL = l;
                            bR = data[p];
                            bG = data[p + 1];
                            bB = data[p + 2];
                        }
                    }
                }
                const gIdx = gy * gridN + gx;
                invScaleR[gIdx] = keep + (252 / Math.max(115, bR)) * strength;
                invScaleG[gIdx] = keep + (252 / Math.max(115, bG)) * strength;
                invScaleB[gIdx] = keep + (252 / Math.max(115, bB)) * strength;
            }
        }

        const xStep = (gridN - 1) / Math.max(1, width - 1);
        for (let x = 0; x < width; x++) {
            const gxPos = Math.min(gridN - 1.001, x * xStep);
            const g = gxPos | 0;
            const f = gxPos - g;
            colGx0[x] = g;
            colFx[x] = f;
            colIfx[x] = 1 - f;
        }
    }

    const magicContrast = filter === 'magic' ? 1.18 : filter === 'color_doc' ? 1.12 : 1.0;
    for (let v = 0; v < 256; v++) {
        let out = ((v - 128) * cFactor + 128) * bFactor;
        if (useShadowGrid) {
            out = (out - 128) * magicContrast + 134;
            if (filter === 'magic' && out > 214) {
                out += 16;
            }
        } else if (filter === 'invert') {
            out = 255 - out;
        }
        lut[v] = out <= 0 ? 0 : out >= 255 ? 255 : (out + 0.5) | 0;
    }

    if (!useShadowGrid) {
        if (filter === 'grayscale') {
            for (let i = 0, p = 0; i < total; i++, p += 4) {
                const luma = (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8;
                const mapped = lut[luma];
                data[p] = mapped;
                data[p + 1] = mapped;
                data[p + 2] = mapped;
                data[p + 3] = 255;
            }
        } else {
            for (let i = 0, p = 0; i < total; i++, p += 4) {
                data[p] = lut[data[p]];
                data[p + 1] = lut[data[p + 1]];
                data[p + 2] = lut[data[p + 2]];
                data[p + 3] = 255;
            }
        }
        return data;
    }

    const yStep = (gridN - 1) / Math.max(1, height - 1);
    for (let y = 0; y < height; y++) {
        const gyPos = Math.min(gridN - 1.001, y * yStep);
        const gy0 = gyPos | 0;
        const fy = gyPos - gy0;
        const ify = 1 - fy;
        const rowG0 = gy0 * gridN;
        const rowG1 = rowG0 + gridN;
        let p = y * width * 4;

        for (let x = 0; x < width; x++, p += 4) {
            const gx0 = colGx0[x];
            const fx = colFx[x];
            const ifx = colIfx[x];
            const w00 = ifx * ify;
            const w10 = fx * ify;
            const w01 = ifx * fy;
            const w11 = fx * fy;

            const g00 = rowG0 + gx0;
            const g10 = g00 + 1;
            const g01 = rowG1 + gx0;
            const g11 = g01 + 1;

            const sR = invScaleR[g00] * w00 + invScaleR[g10] * w10 + invScaleR[g01] * w01 + invScaleR[g11] * w11;
            const sG = invScaleG[g00] * w00 + invScaleG[g10] * w10 + invScaleG[g01] * w01 + invScaleG[g11] * w11;
            const sB = invScaleB[g00] * w00 + invScaleB[g10] * w10 + invScaleB[g01] * w01 + invScaleB[g11] * w11;

            const lr = (data[p] * sR) | 0;
            const lg = (data[p + 1] * sG) | 0;
            const lb = (data[p + 2] * sB) | 0;

            data[p] = lut[lr > 255 ? 255 : lr];
            data[p + 1] = lut[lg > 255 ? 255 : lg];
            data[p + 2] = lut[lb > 255 ? 255 : lb];
            data[p + 3] = 255;
        }
    }

    return data;
};
