// IndexedDB-backed Offline PDF Library for zero-network classroom & exam-hall reading

export const OFFLINE_DB_NAME = 'noteground-offline-db';
export const OFFLINE_DB_VERSION = 1;
export const OFFLINE_STORE_NAME = 'notes';

export const sanitizeOfflineFilename = (title) => {
    const clean = String(title || 'noteground_note')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 64) || 'noteground_note';
    return `${clean}.pdf`;
};

export const formatOfflineSize = (bytes) => {
    if (!bytes || bytes <= 0) return '0 B';
    const k = 1000;
    if (bytes < k) return `${bytes} B`;
    if (bytes < k * k) return `${parseFloat((bytes / k).toFixed(2))} KB`;
    return `${parseFloat((bytes / (k * k)).toFixed(2))} MB`;
};

export const buildOfflineRecord = ({ note, blob, thumbnailDataUrl = '' }, nowMs = Date.now()) => {
    if (!note?.id) {
        throw new Error('Note id is required to save for offline reading.');
    }
    if (!blob || typeof blob.size !== 'number' || blob.size <= 0) {
        throw new Error('Non-empty PDF blob is required for offline storage.');
    }

    return {
        id: String(note.id),
        title: String(note.title || 'Academic Note').trim(),
        subject: String(note.subject || 'General').trim(),
        userName: String(note.userName || 'Student').trim(),
        slug: note.slug || '',
        pages: Number(note.pages) || 1,
        fileName: sanitizeOfflineFilename(note.title),
        sizeBytes: blob.size,
        savedAt: Number(nowMs) || Date.now(),
        thumbnailDataUrl: String(thumbnailDataUrl || ''),
        fileBlob: blob
    };
};

export const toOfflineFile = (record) => {
    if (!record?.fileBlob) return null;
    const name = record.fileName || sanitizeOfflineFilename(record.title);
    return new File([record.fileBlob], name, { type: record.fileBlob.type || 'application/pdf' });
};

const runRequest = (req) => new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB request failed.'));
});

export const createOfflineLibrary = (getIdbFactory = () => (typeof indexedDB !== 'undefined' ? indexedDB : null)) => {
    const openDb = () => new Promise((resolve, reject) => {
        const factory = getIdbFactory();
        if (!factory) {
            reject(new Error('IndexedDB is unavailable in this environment.'));
            return;
        }

        const request = factory.open(OFFLINE_DB_NAME, OFFLINE_DB_VERSION);
        request.onupgradeneeded = () => {
            const db = request.result;
            if (!db.objectStoreNames.contains(OFFLINE_STORE_NAME)) {
                db.createObjectStore(OFFLINE_STORE_NAME, { keyPath: 'id' });
            }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error('Failed to open offline database.'));
    });

    const withStore = async (mode, fn) => {
        const db = await openDb();
        try {
            const tx = db.transaction(OFFLINE_STORE_NAME, mode);
            const store = tx.objectStore(OFFLINE_STORE_NAME);
            const result = await fn(store, tx);
            await new Promise((resolve, reject) => {
                tx.oncomplete = () => resolve();
                tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed.'));
                tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted.'));
            });
            return result;
        } finally {
            db.close?.();
        }
    };

    return {
        async saveOfflineNote({ note, blob, thumbnailDataUrl = '' }, nowMs = Date.now()) {
            const record = buildOfflineRecord({ note, blob, thumbnailDataUrl }, nowMs);
            await withStore('readwrite', (store) => runRequest(store.put(record)));
            return record;
        },

        async getOfflineNote(noteId) {
            if (!noteId) return null;
            const record = await withStore('readonly', (store) => runRequest(store.get(String(noteId))));
            return record || null;
        },

        async hasOfflineNote(noteId) {
            const record = await this.getOfflineNote(noteId);
            return Boolean(record);
        },

        async listOfflineNotes() {
            const rows = await withStore('readonly', (store) => runRequest(store.getAll()));
            const items = (rows || []).slice().sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
            const totalBytes = items.reduce((sum, item) => sum + (Number(item.sizeBytes) || 0), 0);
            return { items, totalBytes };
        },

        async removeOfflineNote(noteId) {
            if (!noteId) return;
            await withStore('readwrite', (store) => runRequest(store.delete(String(noteId))));
        },

        async clearOfflineLibrary() {
            await withStore('readwrite', (store) => runRequest(store.clear()));
        }
    };
};

const defaultLibrary = createOfflineLibrary();

export const saveOfflineNote = (payload) => defaultLibrary.saveOfflineNote(payload);
export const getOfflineNote = (noteId) => defaultLibrary.getOfflineNote(noteId);
export const hasOfflineNote = (noteId) => defaultLibrary.hasOfflineNote(noteId);
export const listOfflineNotes = () => defaultLibrary.listOfflineNotes();
export const removeOfflineNote = (noteId) => defaultLibrary.removeOfflineNote(noteId);
export const clearOfflineLibrary = () => defaultLibrary.clearOfflineLibrary();
