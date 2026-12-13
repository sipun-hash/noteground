import test from 'node:test';
import assert from 'node:assert/strict';
import {
    OFFLINE_DB_NAME,
    OFFLINE_STORE_NAME,
    sanitizeOfflineFilename,
    formatOfflineSize,
    buildOfflineRecord,
    toOfflineFile,
    createOfflineLibrary
} from '../src/services/offlineLibrary.js';

// Lightweight in-memory IndexedDB factory implementing request/transaction semantics
const createInMemoryIdbFactory = () => {
    const stores = new Map();

    const makeRequest = (executor) => {
        const req = { result: undefined, error: null, onsuccess: null, onerror: null, onupgradeneeded: null };
        queueMicrotask(() => {
            try {
                req.result = executor(req);
                req.onsuccess?.();
            } catch (err) {
                req.error = err;
                req.onerror?.();
            }
        });
        return req;
    };

    const open = (name) => {
        const req = { result: null, error: null, onsuccess: null, onerror: null, onupgradeneeded: null };
        queueMicrotask(() => {
            if (!stores.has(name)) {
                stores.set(name, new Map());
            }
            const table = stores.get(name);
            let storeCreated = table.size > 0;

            const db = {
                objectStoreNames: {
                    contains: () => storeCreated
                },
                createObjectStore: (storeName) => {
                    assert.equal(storeName, OFFLINE_STORE_NAME);
                    storeCreated = true;
                },
                close: () => {},
                transaction: () => {
                    const tx = { oncomplete: null, onerror: null, onabort: null };
                    const finishTx = () => setTimeout(() => tx.oncomplete?.(), 0);
                    return {
                        get oncomplete() { return tx.oncomplete; },
                        set oncomplete(fn) { tx.oncomplete = fn; },
                        get onerror() { return tx.onerror; },
                        set onerror(fn) { tx.onerror = fn; },
                        get onabort() { return tx.onabort; },
                        set onabort(fn) { tx.onabort = fn; },
                        objectStore: (storeName) => {
                            assert.equal(storeName, OFFLINE_STORE_NAME);
                            return {
                                put: (record) => makeRequest(() => {
                                    table.set(record.id, record);
                                    finishTx();
                                    return record.id;
                                }),
                                get: (key) => makeRequest(() => {
                                    const val = table.get(key);
                                    finishTx();
                                    return val;
                                }),
                                getAll: () => makeRequest(() => {
                                    const list = Array.from(table.values());
                                    finishTx();
                                    return list;
                                }),
                                delete: (key) => makeRequest(() => {
                                    table.delete(key);
                                    finishTx();
                                }),
                                clear: () => makeRequest(() => {
                                    table.clear();
                                    finishTx();
                                })
                            };
                        }
                    };
                }
            };

            req.result = db;
            if (!storeCreated) {
                req.onupgradeneeded?.();
            }
            req.onsuccess?.();
        });
        return req;
    };

    return { open, _stores: stores };
};

test('sanitizeOfflineFilename and formatOfflineSize handle normal and edge inputs cleanly', () => {
    assert.equal(sanitizeOfflineFilename('Physics Unit 2: Optics!'), 'physics_unit_2_optics.pdf');
    assert.equal(sanitizeOfflineFilename('   '), 'noteground_note.pdf');

    assert.equal(formatOfflineSize(0), '0 B');
    assert.equal(formatOfflineSize(512), '512 B');
    assert.equal(formatOfflineSize(1500), '1.5 KB');
    assert.equal(formatOfflineSize(2450000), '2.45 MB');
});

test('buildOfflineRecord and toOfflineFile validate input and construct PDF File instances', () => {
    assert.throws(() => buildOfflineRecord({ note: {}, blob: new Blob(['%PDF']) }), /Note id is required/);
    assert.throws(() => buildOfflineRecord({ note: { id: 'n1' }, blob: new Blob([]) }), /Non-empty PDF blob/);

    const blob = new Blob(['%PDF-1.7 sample'], { type: 'application/pdf' });
    const record = buildOfflineRecord(
        {
            note: { id: 'note_42', title: 'DSA Notes', subject: 'CS', userName: 'Alex', pages: 18 },
            blob,
            thumbnailDataUrl: 'data:image/jpeg;base64,abc'
        },
        1700000000000
    );

    assert.equal(record.id, 'note_42');
    assert.equal(record.fileName, 'dsa_notes.pdf');
    assert.equal(record.sizeBytes, blob.size);
    assert.equal(record.pages, 18);
    assert.equal(record.savedAt, 1700000000000);

    const file = toOfflineFile(record);
    assert.ok(file instanceof File);
    assert.equal(file.name, 'dsa_notes.pdf');
    assert.equal(file.type, 'application/pdf');
    assert.equal(file.size, blob.size);
    assert.equal(toOfflineFile(null), null);
});

test('createOfflineLibrary persists, sorts newest-first, removes, and clears offline notes', async () => {
    const idbFactory = createInMemoryIdbFactory();
    const lib = createOfflineLibrary(() => idbFactory);

    const blobA = new Blob(['A'.repeat(1024)], { type: 'application/pdf' });
    const blobB = new Blob(['B'.repeat(2048)], { type: 'application/pdf' });

    await lib.saveOfflineNote({ note: { id: 'a', title: 'Old Note', pages: 5 }, blob: blobA }, 1000);
    await lib.saveOfflineNote({ note: { id: 'b', title: 'Newer Note', pages: 12 }, blob: blobB }, 2000);

    assert.ok(idbFactory._stores.has(OFFLINE_DB_NAME));
    assert.equal(await lib.hasOfflineNote('a'), true);
    assert.equal(await lib.hasOfflineNote('missing'), false);

    const fetched = await lib.getOfflineNote('b');
    assert.equal(fetched.title, 'Newer Note');
    assert.equal(fetched.pages, 12);

    const list = await lib.listOfflineNotes();
    assert.equal(list.items.length, 2);
    assert.deepEqual(list.items.map((x) => x.id), ['b', 'a']);
    assert.equal(list.totalBytes, 3072);

    await lib.removeOfflineNote('a');
    assert.equal(await lib.hasOfflineNote('a'), false);
    const afterRemove = await lib.listOfflineNotes();
    assert.equal(afterRemove.items.length, 1);
    assert.equal(afterRemove.totalBytes, 2048);

    await lib.clearOfflineLibrary();
    const afterClear = await lib.listOfflineNotes();
    assert.equal(afterClear.items.length, 0);
    assert.equal(afterClear.totalBytes, 0);
});

test('createOfflineLibrary throws clear error when IndexedDB is unavailable', async () => {
    const lib = createOfflineLibrary(() => null);
    await assert.rejects(() => lib.listOfflineNotes(), /IndexedDB is unavailable/);
});
