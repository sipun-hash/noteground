import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';

import {
    AUTO_CAPTURE_SPEED_PRESETS,
    computeFrameSharpness,
    warpRgbaPerspective,
    enhanceScannedRgba
} from '../src/utils/scannerAutoFit.js';
import {
    detectDocumentInWorker,
    processScanPixelsInWorker
} from '../src/services/scannerWorkerClient.js';

const readWorkspaceFile = (relPath) =>
    fs.readFile(new URL(`../${relPath}`, import.meta.url), 'utf8');

function createSyntheticDocumentRgba(w, h, { blurPass = false } = {}) {
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const p = (y * w + x) * 4;
            const inDoc = x >= w * 0.14 && x <= w * 0.86 && y >= h * 0.12 && y <= h * 0.88;
            let val = inDoc ? 238 : 42;
            if (inDoc && !blurPass && y > h * 0.25 && y < h * 0.75 && y % 8 === 0 && x > w * 0.22 && x < w * 0.78) {
                val = 30; // high-contrast printed text strokes
            }
            rgba[p] = val;
            rgba[p + 1] = val;
            rgba[p + 2] = val;
            rgba[p + 3] = 255;
        }
    }
    return rgba;
}

test('computeFrameSharpness distinguishes crisp text frames from blurry/flat frames', () => {
    const crisp = createSyntheticDocumentRgba(160, 200, { blurPass: false });
    const blurry = createSyntheticDocumentRgba(160, 200, { blurPass: true });

    const crispScore = computeFrameSharpness(crisp, 160, 200);
    const blurryScore = computeFrameSharpness(blurry, 160, 200);

    assert.ok(crispScore >= AUTO_CAPTURE_SPEED_PRESETS.balanced.minSharpness, `Expected crisp score >= threshold, got ${crispScore}`);
    assert.ok(blurryScore < crispScore, `Blurry frame (${blurryScore}) must score lower than crisp frame (${crispScore})`);
});

test('scannerWorkerClient fallback executes detect + single-pass warp & filter pipeline accurately', async () => {
    const sampleW = 160;
    const sampleH = 200;
    const rgba = createSyntheticDocumentRgba(sampleW, sampleH);

    const det = await detectDocumentInWorker(rgba, sampleW, sampleH, { measureSharpness: true });
    assert.equal(det.detected, true);
    assert.ok(det.sharpness > 0);

    // Combined single-pass warp + magic filter on higher-resolution capture
    const capW = 320;
    const capH = 400;
    const capRgba = createSyntheticDocumentRgba(capW, capH);
    const processed = await processScanPixelsInWorker({
        rgba: capRgba,
        width: capW,
        height: capH,
        hasWarp: true,
        quadPct: det.quad,
        maxDim: 400,
        filter: 'magic',
        brightness: 100,
        contrast: 105
    });

    assert.ok(processed.width >= 180 && processed.height >= 220);
    assert.equal(processed.data.length, processed.width * processed.height * 4);

    // Direct CV functions match consistency under repeated runs
    const warpedDirect = warpRgbaPerspective(capRgba, capW, capH, det.quad, null, 400);
    assert.equal(warpedDirect.width, processed.width);
    enhanceScannedRgba(warpedDirect.data, warpedDirect.width, warpedDirect.height, { filter: 'grayscale' });
    const midIdx = ((warpedDirect.height >> 1) * warpedDirect.width + (warpedDirect.width >> 1)) * 4;
    assert.equal(warpedDirect.data[midIdx], warpedDirect.data[midIdx + 1]);
});

test('Scanner integrates Web Worker CV, rAF non-overlapping detection, anti-blur gate, memory release, and batch rotate', async () => {
    const [scannerSrc, workerSrc, clientSrc] = await Promise.all([
        readWorkspaceFile('src/pages/tools/Scanner.jsx'),
        readWorkspaceFile('src/workers/scannerCvWorker.js'),
        readWorkspaceFile('src/services/scannerWorkerClient.js')
    ]);

    // Worker defines detect + single-pass process handlers
    assert.match(workerSrc, /msg\.type === 'detect'/);
    assert.match(workerSrc, /msg\.type === 'process'/);
    assert.match(workerSrc, /computeFrameSharpness/);

    // Client manages singleton worker & transferable buffers
    assert.match(clientSrc, /new Worker\(new URL\('\.\.\/workers\/scannerCvWorker\.js'/);
    assert.match(clientSrc, /terminateScannerWorker/);

    // Scanner wires non-overlapping rAF detection loop, stability speed presets, anti-blur gate, and cleanup
    assert.match(scannerSrc, /detectBusyRef\.current/);
    assert.match(scannerSrc, /awaitResetAfterCaptureRef\.current/);
    assert.match(scannerSrc, /requestAnimationFrame\(tickDetect\)/);
    assert.match(scannerSrc, /document\.hidden/);
    assert.match(scannerSrc, /AUTO_CAPTURE_SPEED_PRESETS/);
    assert.match(scannerSrc, /terminateScannerWorker\(\)/);
    assert.match(scannerSrc, /releaseCanvasMemory/);
    assert.match(scannerSrc, /handleRotateDeckPage/);
    assert.match(scannerSrc, /sc-fs-shutter-ring/);
    assert.match(scannerSrc, /Auto Enhance/);
    assert.match(scannerSrc, /Black & White/);
    assert.match(scannerSrc, /Color Document/);
});
