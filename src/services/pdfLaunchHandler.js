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

export const consumeSharedPdfFromCache = async () => {
    if (typeof window === 'undefined' || !('caches' in window)) return null;
    try {
        const cache = await window.caches.open('noteground-shared-files');
        const response = await cache.match('/__shared_pdf__');
        if (!response) return null;

        const encodedName = response.headers.get('X-File-Name');
        const fileName = encodedName ? decodeURIComponent(encodedName) : 'shared_document.pdf';
        const blob = await response.blob();
        await cache.delete('/__shared_pdf__');
        return new File([blob], fileName, { type: 'application/pdf' });
    } catch (err) {
        console.warn('[PWA FileHandler] Failed to consume shared PDF:', err);
        return null;
    }
};
