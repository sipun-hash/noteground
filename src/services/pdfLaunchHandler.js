// Global handler for PWA File Handling API (window.launchQueue) & Share Target cached PDFs

let pendingLaunchedFile = null;
const listeners = new Set();

const notifyListeners = (file) => {
    listeners.forEach((cb) => {
        try {
            cb(file);
        } catch (err) {
            console.warn('[PWA FileHandler] Listener error:', err);
        }
    });
};

if (typeof window !== 'undefined' && 'launchQueue' in window) {
    try {
        window.launchQueue.setConsumer(async (launchParams) => {
            if (!launchParams?.files?.length) return;
            for (const handle of launchParams.files) {
                try {
                    const file = typeof handle.getFile === 'function' ? await handle.getFile() : handle;
                    if (file && (file.type === 'application/pdf' || file.name?.toLowerCase().endsWith('.pdf'))) {
                        pendingLaunchedFile = file;
                        notifyListeners(file);
                        break;
                    }
                } catch (err) {
                    console.warn('[PWA FileHandler] Unable to read launched file handle:', err);
                }
            }
        });
    } catch (err) {
        console.warn('[PWA FileHandler] launchQueue registration error:', err);
    }
}

export const getPendingLaunchedPdf = () => pendingLaunchedFile;

export const clearPendingLaunchedPdf = () => {
    pendingLaunchedFile = null;
};

export const subscribeLaunchedPdf = (listener) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

const SHARED_PDF_PREFIX = '/__shared_pdf__/';
const LEGACY_SHARED_PDF_KEY = '/__shared_pdf__';

export const consumeSharedPdfFromCache = async (preferredKey = null) => {
    if (typeof window === 'undefined' || !('caches' in window)) return null;
    try {
        const cache = await window.caches.open('noteground-shared-files');
        let matchedReq = null;
        let response = null;

        if (typeof preferredKey === 'string' && preferredKey.startsWith(SHARED_PDF_PREFIX)) {
            response = await cache.match(preferredKey);
            if (response) matchedReq = preferredKey;
        }

        if (!response) {
            const queuedRequests = (await cache.keys())
                .filter((req) => {
                    const pathname = new URL(req.url).pathname;
                    return pathname.startsWith(SHARED_PDF_PREFIX) || pathname === LEGACY_SHARED_PDF_KEY;
                })
                .sort((a, b) => new URL(a.url).pathname.localeCompare(new URL(b.url).pathname));

            if (queuedRequests.length > 0) {
                matchedReq = queuedRequests[0];
                response = await cache.match(matchedReq);
            }
        }

        if (!response || !matchedReq) return null;

        const encodedName = response.headers.get('X-File-Name');
        const fileName = encodedName ? decodeURIComponent(encodedName) : 'shared_document.pdf';
        const blob = await response.blob();
        await cache.delete(matchedReq);
        return new File([blob], fileName, { type: 'application/pdf' });
    } catch (err) {
        console.warn('[PWA FileHandler] Failed to consume shared PDF:', err);
        return null;
    }
};
