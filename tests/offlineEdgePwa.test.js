import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

import {
    fetchNoteMetadata,
    buildCachedResponse
} from '../functions/_shared.js';
import { consumeSharedPdfFromCache } from '../src/services/pdfLaunchHandler.js';

const readWorkspaceFile = (relPath) =>
    fs.readFile(new URL(`../${relPath}`, import.meta.url), 'utf8');

test('All PDF workspace tools use bundled local PDF.js worker without unpkg CDN', async () => {
    const toolPaths = [
        'src/pages/tools/MicroPdf.jsx',
        'src/pages/tools/PdfCompressor.jsx',
        'src/pages/tools/PdfCrop.jsx',
        'src/pages/tools/PdfMerge.jsx',
        'src/pages/tools/PdfRearrange.jsx',
        'src/pages/tools/PdfSplit.jsx',
        'src/pages/tools/PdfToImg.jsx',
        'src/pages/tools/PdfWatermark.jsx',
        'src/pages/tools/PdfViewer.jsx'
    ];

    for (const relPath of toolPaths) {
        const src = await readWorkspaceFile(relPath);
        assert.doesNotMatch(src, /unpkg\.com\/pdfjs-dist/i, `${relPath} must not reference unpkg.com`);
        assert.match(src, /configurePdfWorker|pdf\.worker\.min\.mjs\?url/, `${relPath} must configure local worker`);
    }

    const [workerSrc, mainSrc, swSrc] = await Promise.all([
        readWorkspaceFile('src/utils/pdfWorker.js'),
        readWorkspaceFile('src/main.jsx'),
        readWorkspaceFile('public/sw.js')
    ]);
    assert.match(workerSrc, /from 'pdfjs-dist\/build\/pdf\.worker\.min\.mjs\?url'/);
    assert.match(mainSrc, /PRECACHE_URLS/);
    assert.match(swSrc, /event\.data\.type === 'PRECACHE_URLS'/);
});

test('Edge SSR never caches transient Firestore errors as 200 OK or Note Not Found', async () => {
    const originalFetch = globalThis.fetch;
    try {
        // Simulate HTTP 503 outage from Firestore REST on slug query
        globalThis.fetch = async () => new Response('Upstream Unavailable', { status: 503 });
        const slugOutage = await fetchNoteMetadata({ slug: 'physics-notes' });
        assert.equal(slugOutage.transientError, true);
        assert.equal(slugOutage.notFound, false);
        assert.equal(slugOutage.noteDetails, null);

        // Simulate thrown network exception on id lookup
        globalThis.fetch = async () => {
            throw new Error('ECONNRESET');
        };
        const idOutage = await fetchNoteMetadata({ id: 'note123' });
        assert.equal(idOutage.transientError, true);
        assert.equal(idOutage.notFound, false);
        assert.equal(idOutage.noteDetails, null);

        // Simulate real 404 on id lookup
        globalThis.fetch = async () => new Response('Not Found', { status: 404 });
        const idMissing = await fetchNoteMetadata({ id: 'missing123' });
        assert.equal(idMissing.notFound, true);
        assert.equal(idMissing.transientError, false);
    } finally {
        globalThis.fetch = originalFetch;
    }

    // buildCachedResponse enforces no-store and 503 Retry-After even if caller passed maxAge > 0
    const errRes = buildCachedResponse(new Response('<html></html>', { status: 200 }), 3600, 503);
    assert.equal(errRes.status, 503);
    assert.equal(errRes.headers.get('Cache-Control'), 'no-store');
    assert.equal(errRes.headers.get('Retry-After'), '30');

    const [slugFnSrc, idFnSrc] = await Promise.all([
        readWorkspaceFile('functions/notes/[[slug]].js'),
        readWorkspaceFile('functions/note/[[id]].js')
    ]);
    assert.match(slugFnSrc, /isTransientMiss[\s\S]*Loading Academic Note/);
    assert.match(slugFnSrc, /isTransientMiss \? 503 : null/);
    assert.match(idFnSrc, /isTransientMiss \? 503 : null/);
});

test('SW Web Share Target validates PDF magic header/size and preserves concurrent share keys', async () => {
    const swCode = await readWorkspaceFile('public/sw.js');
    const listeners = {};
    const store = new Map();

    const makeCacheApi = () => ({
        open: async (name) => {
            if (!store.has(name)) store.set(name, new Map());
            const bucket = store.get(name);
            return {
                put: async (k, res) => {
                    const key = typeof k === 'string' ? k : new URL(k.url).pathname;
                    bucket.set(key, res);
                },
                match: async (k) => {
                    const key = typeof k === 'string' ? k : new URL(k.url).pathname;
                    return bucket.get(key) || bucket.get(`https://noteground.in${key}`) || undefined;
                },
                delete: async (k) => {
                    const key = typeof k === 'string' ? k : new URL(k.url).pathname;
                    return bucket.delete(key);
                },
                keys: async () =>
                    Array.from(bucket.keys()).map((pathname) => ({
                        url: `https://noteground.in${pathname}`
                    })),
                add: async () => {}
            };
        }
    });

    const sandboxCaches = makeCacheApi();
    const swSelf = {
        location: { origin: 'https://noteground.in' },
        addEventListener: (type, fn) => {
            listeners[type] = fn;
        },
        skipWaiting: () => {},
        clients: { claim: () => {} }
    };

    vm.runInNewContext(swCode, {
        self: swSelf,
        caches: sandboxCaches,
        Response: class MockResponse extends Response {
            static redirect(url, status = 302) {
                return new Response(null, { status, headers: { Location: url } });
            }
        },
        URL,
        crypto: globalThis.crypto,
        fetch: globalThis.fetch,
        console
    });

    const makeSharedPostEvent = (files) => {
        let responded;
        const mockFileList = files;
        const event = {
            request: {
                method: 'POST',
                url: 'https://noteground.in/workspace/pdf-viewer?shared=1',
                formData: async () => ({
                    getAll: (field) => (field === 'pdf' ? mockFileList : [])
                })
            },
            respondWith: (promise) => {
                responded = promise;
            }
        };
        listeners.fetch(event);
        return responded;
    };

    const fakePdfA = new File(['%PDF-1.4\nfirst-pdf'], 'notes1.pdf', { type: 'application/pdf' });
    const fakePdfB = new File(['%PDF-1.7\nsecond-pdf'], 'notes2.pdf', { type: 'application/pdf' });
    const spoofedHtml = new File(['<html><script>alert(1)</script></html>'], 'evil.pdf', {
        type: 'application/pdf'
    });

    const resA = await makeSharedPostEvent([fakePdfA]);
    const resB = await makeSharedPostEvent([fakePdfB]);
    const resBad = await makeSharedPostEvent([spoofedHtml]);

    assert.equal(resA.status, 303);
    assert.equal(resB.status, 303);
    assert.equal(resBad.status, 303);

    const locA = resA.headers.get('Location');
    const locB = resB.headers.get('Location');
    const locBad = resBad.headers.get('Location');
    assert.match(locA, /\/workspace\/pdf-viewer\?shared=1&shareKey=/);
    assert.match(locB, /\/workspace\/pdf-viewer\?shared=1&shareKey=/);
    assert.notEqual(locA, locB, 'Rapid shares must store distinct keys');
    assert.equal(locBad, '/workspace/pdf-viewer?shared=invalid');

    const sharedBucket = store.get('noteground-shared-files');
    assert.equal(sharedBucket.size, 2, 'Invalid non-PDF must not enter shared cache');

    // Consumer consumes targeted key cleanly without dropping the queued second PDF
    const origWindow = globalThis.window;
    try {
        globalThis.window = { caches: sandboxCaches };
        const keyB = decodeURIComponent(new URL(`https://noteground.in${locB}`).searchParams.get('shareKey'));
        const consumedB = await consumeSharedPdfFromCache(keyB);
        assert.equal(consumedB?.name, 'notes2.pdf');
        assert.equal(sharedBucket.size, 1);

        const consumedA = await consumeSharedPdfFromCache();
        assert.equal(consumedA?.name, 'notes1.pdf');
        assert.equal(sharedBucket.size, 0);
    } finally {
        if (origWindow === undefined) delete globalThis.window;
        else globalThis.window = origWindow;
    }
});
