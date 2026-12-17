import {
    detectDocumentQuad,
    computeFrameSharpness,
    warpRgbaPerspective,
    enhanceScannedRgba
} from '../utils/scannerAutoFit.js';

/**
 * Dedicated Computer Vision Web Worker for Quick Scanner:
 * Runs live 4-corner detection + Laplacian blur scoring AND full-resolution
 * perspective rectification + document filtering off the main UI thread.
 */
self.onmessage = (event) => {
    const msg = event.data;
    if (!msg || !msg.id) return;

    try {
        if (msg.type === 'detect') {
            const rgba = new Uint8ClampedArray(msg.buffer);
            const result = detectDocumentQuad(rgba, msg.width, msg.height);
            const sharpness = msg.measureSharpness
                ? computeFrameSharpness(rgba, msg.width, msg.height)
                : 0;
            self.postMessage({ id: msg.id, ok: true, result: { ...result, sharpness } });
            return;
        }

        if (msg.type === 'process') {
            let rgba = new Uint8ClampedArray(msg.buffer);
            let outW = msg.width;
            let outH = msg.height;

            if (msg.hasWarp && msg.quadPct) {
                const warped = warpRgbaPerspective(
                    rgba,
                    outW,
                    outH,
                    msg.quadPct,
                    msg.targetAspect ?? null,
                    msg.maxDim || 2400
                );
                rgba = warped.data;
                outW = warped.width;
                outH = warped.height;
            }

            const filter = msg.filter || 'magic';
            const brightness = msg.brightness ?? 100;
            const contrast = msg.contrast ?? 105;
            if (filter !== 'original' || brightness !== 100 || contrast !== 100) {
                enhanceScannedRgba(rgba, outW, outH, { filter, brightness, contrast });
            }

            const outBuffer = rgba.buffer;
            self.postMessage(
                { id: msg.id, ok: true, buffer: outBuffer, width: outW, height: outH },
                [outBuffer]
            );
            return;
        }

        self.postMessage({ id: msg.id, ok: false, error: `Unknown worker message type: ${msg.type}` });
    } catch (err) {
        self.postMessage({ id: msg.id, ok: false, error: err?.message || 'CV worker error' });
    }
};
