import {
    detectDocumentQuad,
    computeFrameSharpness,
    warpRgbaPerspective,
    enhanceScannedRgba
} from '../utils/scannerAutoFit.js';

let workerInstance = null;
let workerDisabled = false;
let nextRequestId = 1;
const pendingRequests = new Map();

function rejectAllPending(reason) {
    for (const [id, entry] of pendingRequests.entries()) {
        pendingRequests.delete(id);
        entry.reject(new Error(reason));
    }
}

function getOrCreateWorker() {
    if (workerDisabled || typeof Worker === 'undefined') return null;
    if (workerInstance) return workerInstance;

    try {
        const w = new Worker(new URL('../workers/scannerCvWorker.js', import.meta.url), {
            type: 'module'
        });
        w.onmessage = (event) => {
            const payload = event.data;
            if (!payload || !payload.id) return;
            const pending = pendingRequests.get(payload.id);
            if (!pending) return;
            pendingRequests.delete(payload.id);
            if (payload.ok) {
                pending.resolve(payload);
            } else {
                pending.reject(new Error(payload.error || 'Scanner worker task failed'));
            }
        };
        w.onerror = () => {
            workerDisabled = true;
            if (workerInstance === w) {
                workerInstance = null;
            }
            w.terminate();
            rejectAllPending('Scanner CV worker encountered an error');
        };
        workerInstance = w;
        return workerInstance;
    } catch {
        workerDisabled = true;
        return null;
    }
}

/**
 * Releases background CV worker threads when the Scanner page unmounts.
 */
export function terminateScannerWorker() {
    if (workerInstance) {
        workerInstance.terminate();
        workerInstance = null;
    }
    rejectAllPending('Scanner worker terminated');
}

/**
 * Runs real-time 4-corner detection & sharpness estimation in the background CV worker
 * (falling back gracefully when Web Workers are unavailable).
 */
export async function detectDocumentInWorker(
    rgba,
    width,
    height,
    { measureSharpness = true, transfer = false } = {}
) {
    const worker = getOrCreateWorker();
    if (!worker) {
        const result = detectDocumentQuad(rgba, width, height);
        const sharpness = measureSharpness ? computeFrameSharpness(rgba, width, height) : 0;
        return { ...result, sharpness };
    }

    const id = nextRequestId++;
    const payloadBuf = transfer && rgba?.buffer ? rgba.buffer : new Uint8ClampedArray(rgba).buffer;

    return new Promise((resolve, reject) => {
        pendingRequests.set(id, {
            resolve: (payload) => resolve(payload.result),
            reject
        });
        try {
            worker.postMessage(
                { id, type: 'detect', buffer: payloadBuf, width, height, measureSharpness },
                [payloadBuf]
            );
        } catch (err) {
            pendingRequests.delete(id);
            reject(err);
        }
    });
}

/**
 * Executes perspective rectification + adaptive scan filtering inside the CV worker in
 * a single zero-copy Transferable pass so the main UI stays responsive at 60fps.
 */
export async function processScanPixelsInWorker({
    rgba,
    width,
    height,
    hasWarp = false,
    quadPct = null,
    targetAspect = null,
    maxDim = 2400,
    filter = 'magic',
    brightness = 100,
    contrast = 105,
    transfer = false
}) {
    const worker = getOrCreateWorker();
    if (!worker) {
        let out = rgba instanceof Uint8ClampedArray && transfer ? rgba : new Uint8ClampedArray(rgba);
        let outW = width;
        let outH = height;
        if (hasWarp && quadPct) {
            const warped = warpRgbaPerspective(out, outW, outH, quadPct, targetAspect, maxDim);
            out = warped.data;
            outW = warped.width;
            outH = warped.height;
        }
        if (filter !== 'original' || brightness !== 100 || contrast !== 100) {
            enhanceScannedRgba(out, outW, outH, { filter, brightness, contrast });
        }
        return { data: out, width: outW, height: outH };
    }

    const id = nextRequestId++;
    const payloadBuf = transfer && rgba?.buffer ? rgba.buffer : new Uint8ClampedArray(rgba).buffer;

    return new Promise((resolve, reject) => {
        pendingRequests.set(id, {
            resolve: (payload) =>
                resolve({
                    data: new Uint8ClampedArray(payload.buffer),
                    width: payload.width,
                    height: payload.height
                }),
            reject
        });
        try {
            worker.postMessage(
                {
                    id,
                    type: 'process',
                    buffer: payloadBuf,
                    width,
                    height,
                    hasWarp,
                    quadPct,
                    targetAspect,
                    maxDim,
                    filter,
                    brightness,
                    contrast
                },
                [payloadBuf]
            );
        } catch (err) {
            pendingRequests.delete(id);
            reject(err);
        }
    });
}
