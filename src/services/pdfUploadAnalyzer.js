import {
    classifyPdfClarity,
    extractHeadingsAndKeywords
} from '../utils/pdfMetadata';

let pdfjsLoaderPromise = null;

const getPdfJs = () => {
    if (!pdfjsLoaderPromise) {
        pdfjsLoaderPromise = Promise.all([
            import('pdfjs-dist'),
            import('pdfjs-dist/build/pdf.worker.min.mjs?url')
        ]).then(([pdfjsLib, workerMod]) => {
            pdfjsLib.GlobalWorkerOptions.workerSrc = workerMod.default;
            return pdfjsLib;
        });
    }
    return pdfjsLoaderPromise;
};

/**
 * Runs a fast browser-side pass over the first pages of an uploaded PDF
 * using pdfjs-dist (loaded lazily on demand) to extract clarity specs,
 * headings/TOC, and keywords.
 */
export const inspectPdfForUpload = async (file, { maxPagesToScan = 6 } = {}) => {
    if (!file) {
        return {
            detectedPages: 1,
            fileSizeBytes: 0,
            clarityMode: 'unknown',
            clarityLabel: 'PDF Document',
            headings: [],
            keywords: [],
            searchIndexText: ''
        };
    }

    let pdf = null;
    try {
        const [pdfjsLib, buffer] = await Promise.all([
            getPdfJs(),
            file.arrayBuffer()
        ]);
        const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
        pdf = await loadingTask.promise;

        const pagesToScan = Math.min(pdf.numPages, Math.max(1, maxPagesToScan));
        const pagesItems = [];
        let searchablePages = 0;
        let totalChars = 0;

        for (let p = 1; p <= pagesToScan; p++) {
            const page = await pdf.getPage(p);
            const content = await page.getTextContent();
            const normalized = (content.items || []).map((item) => {
                const tr = item.transform || [11, 0, 0, 11, 0, 0];
                const fontHeight = Math.hypot(tr[0], tr[1]) || item.height || 11;
                return {
                    str: item.str || '',
                    fontHeight,
                    y: tr[5],
                    hasEOL: Boolean(item.hasEOL)
                };
            });

            const pageTextLen = normalized.reduce((sum, it) => sum + it.str.trim().length, 0);
            totalChars += pageTextLen;
            if (pageTextLen >= 30) {
                searchablePages += 1;
            }
            pagesItems.push(normalized);
        }

        const { clarityMode, clarityLabel } = classifyPdfClarity({
            pagesInspected: pagesToScan,
            searchablePages,
            totalChars
        });
        const { headings, keywords, searchIndexText } = extractHeadingsAndKeywords(pagesItems);

        return {
            detectedPages: pdf.numPages,
            fileSizeBytes: file.size || 0,
            clarityMode,
            clarityLabel,
            headings,
            keywords,
            searchIndexText
        };
    } catch (err) {
        console.warn('[PDF Indexer] Inspection fallback (possibly encrypted PDF):', err);
        return {
            detectedPages: 1,
            fileSizeBytes: file.size || 0,
            clarityMode: 'unknown',
            clarityLabel: 'PDF Document',
            headings: [],
            keywords: [],
            searchIndexText: ''
        };
    } finally {
        if (pdf && typeof pdf.destroy === 'function') {
            pdf.destroy().catch(() => {});
        }
    }
};
