// In-memory handoff store for chaining PDF outputs directly between Workspace tools without re-uploading

export const CHAIN_TOOLS = [
    { id: 'pdf-viewer', label: 'Open in Viewer', route: '/workspace/pdf-viewer', acceptsMulti: false },
    { id: 'pdf-crop', label: 'Crop Pages', route: '/workspace/pdf-crop', acceptsMulti: false },
    { id: 'pdf-compressor', label: 'Compress', route: '/workspace/pdf-compressor', acceptsMulti: false },
    { id: 'pdf-watermark', label: 'Watermark', route: '/workspace/pdf-watermark', acceptsMulti: true },
    { id: 'pdf-protect', label: 'Protect', route: '/workspace/pdf-protect', acceptsMulti: true },
    { id: 'pdf-unlock', label: 'Unlock', route: '/workspace/pdf-unlock', acceptsMulti: true }
];

export const getChainTargets = (currentToolId, fileCount = 1) => {
    const count = Number(fileCount) || 1;
    return CHAIN_TOOLS.filter((tool) => {
        if (tool.id === currentToolId) return false;
        if (count > 1 && !tool.acceptsMulti) return false;
        return true;
    });
};

const normalizePdfFile = (item, fallbackName = 'document.pdf') => {
    if (!item) return null;
    if (typeof File !== 'undefined' && item instanceof File) {
        return item;
    }
    if (typeof Blob !== 'undefined' && item instanceof Blob) {
        return new File([item], fallbackName, { type: 'application/pdf' });
    }
    if (item.blob && typeof Blob !== 'undefined' && item.blob instanceof Blob) {
        const rawName = String(item.name || fallbackName);
        const safeName = rawName.toLowerCase().endsWith('.pdf') ? rawName : `${rawName}.pdf`;
        return new File([item.blob], safeName, { type: 'application/pdf' });
    }
    if (item.bytes) {
        return new File([item.bytes], item.name || fallbackName, { type: 'application/pdf' });
    }
    return null;
};

export const createToolHandoffStore = () => {
    let pendingHandoff = null;
    let seq = 0;

    return {
        setHandoffFiles(items, sourceTool = '') {
            const list = Array.isArray(items) ? items : [items];
            const files = list
                .map((item, idx) => normalizePdfFile(item, `document_${idx + 1}.pdf`))
                .filter((f) => f && f.size > 0);

            if (!files.length) {
                throw new Error('At least one non-empty PDF file is required to send to the next tool.');
            }

            seq += 1;
            pendingHandoff = {
                id: seq,
                files,
                sourceTool: String(sourceTool || ''),
                createdAt: Date.now()
            };
            return pendingHandoff;
        },

        peekHandoff() {
            return pendingHandoff;
        },

        consumeHandoffFiles() {
            if (!pendingHandoff) return null;
            const payload = pendingHandoff;
            pendingHandoff = null;
            return payload;
        },

        clearHandoff() {
            pendingHandoff = null;
        }
    };
};

const defaultHandoffStore = createToolHandoffStore();

export const setHandoffFiles = (items, sourceTool) => defaultHandoffStore.setHandoffFiles(items, sourceTool);
export const peekHandoff = () => defaultHandoffStore.peekHandoff();
export const consumeHandoffFiles = () => defaultHandoffStore.consumeHandoffFiles();
export const clearHandoff = () => defaultHandoffStore.clearHandoff();
