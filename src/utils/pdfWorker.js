import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

export const LOCAL_PDF_WORKER_URL = pdfWorkerUrl;

export function configurePdfWorker(pdfjsLib) {
    if (pdfjsLib?.GlobalWorkerOptions && pdfjsLib.GlobalWorkerOptions.workerSrc !== pdfWorkerUrl) {
        pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
    }
    return pdfWorkerUrl;
}
