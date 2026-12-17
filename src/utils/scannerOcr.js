/**
 * Lazy-loaded client-side OCR utility powered by Tesseract.js.
 * Reuses a single worker across multi-page batches and normalizes extracted text.
 */

export const normalizeOcrText = (rawText) => {
    if (!rawText || typeof rawText !== 'string') return '';
    return rawText
        .replace(/\r\n/g, '\n')
        .replace(/[ \t]{2,}/g, ' ')
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
};

export const combineDeckOcrText = (pages = []) => {
    const sections = [];
    for (let i = 0; i < pages.length; i++) {
        const text = normalizeOcrText(pages[i]?.ocrText || '');
        if (text) {
            sections.push(`--- Page ${i + 1} ---\n${text}`);
        }
    }
    return sections.join('\n\n');
};

/**
 * Extracts text from one or multiple scanned page blobs/URLs cleanly using one reused worker.
 */
export const recognizePagesOcr = async (sources, { language = 'eng', onProgress } = {}) => {
    const list = Array.isArray(sources) ? sources : [sources];
    if (list.length === 0) return [];

    const { createWorker } = await import('tesseract.js');
    let activePageIdx = 0;
    const worker = await createWorker(language, 1, {
        logger: (m) => {
            if (typeof onProgress === 'function' && m?.status === 'recognizing text') {
                const overall = Math.round(((activePageIdx + (m.progress || 0)) / list.length) * 100);
                onProgress({
                    pageIndex: activePageIdx,
                    totalPages: list.length,
                    percent: Math.min(100, Math.max(0, overall)),
                    status: `Reading page ${activePageIdx + 1}/${list.length}...`
                });
            }
        }
    });

    const results = [];
    try {
        for (let i = 0; i < list.length; i++) {
            activePageIdx = i;
            if (typeof onProgress === 'function') {
                onProgress({
                    pageIndex: i,
                    totalPages: list.length,
                    percent: Math.round((i / list.length) * 100),
                    status: `Reading page ${i + 1}/${list.length}...`
                });
            }
            const res = await worker.recognize(list[i]);
            results.push({
                text: normalizeOcrText(res?.data?.text || ''),
                confidence: Math.round(res?.data?.confidence || 0)
            });
        }
        return results;
    } finally {
        await worker.terminate().catch(() => {});
    }
};
