import test from 'node:test';
import assert from 'node:assert/strict';
import {
    CHAIN_TOOLS,
    getChainTargets,
    createToolHandoffStore
} from '../src/services/toolHandoffStore.js';

test('getChainTargets excludes current tool and respects multi-file capability', () => {
    const singleTargets = getChainTargets('pdf-compressor', 1);
    assert.equal(singleTargets.some((t) => t.id === 'pdf-compressor'), false);
    assert.equal(singleTargets.length, CHAIN_TOOLS.length - 1);
    assert.ok(singleTargets.some((t) => t.id === 'pdf-viewer'));

    const multiTargets = getChainTargets('pdf-watermark', 3);
    assert.equal(multiTargets.some((t) => t.id === 'pdf-watermark'), false);
    assert.equal(multiTargets.some((t) => t.id === 'pdf-viewer'), false);
    assert.equal(multiTargets.some((t) => t.id === 'pdf-compressor'), false);
    assert.ok(multiTargets.some((t) => t.id === 'pdf-protect'));
    assert.ok(multiTargets.some((t) => t.id === 'pdf-unlock'));
});

test('createToolHandoffStore handles set, peek, single-consume, and clear lifecycle', () => {
    const store = createToolHandoffStore();
    assert.equal(store.peekHandoff(), null);
    assert.equal(store.consumeHandoffFiles(), null);

    const blob = new Blob([new Uint8Array([37, 80, 68, 70])], { type: 'application/pdf' });
    const entry = store.setHandoffFiles([{ blob, name: 'lecture_notes' }], 'pdf-compressor');
    assert.equal(entry.files.length, 1);
    assert.equal(entry.id, 1);

    const peeked = store.peekHandoff();
    assert.ok(peeked);
    assert.equal(peeked.sourceTool, 'pdf-compressor');
    assert.equal(peeked.files.length, 1);

    const consumed = store.consumeHandoffFiles();
    assert.ok(consumed);
    assert.equal(consumed.sourceTool, 'pdf-compressor');
    assert.equal(consumed.files.length, 1);
    assert.equal(consumed.files[0].name, 'lecture_notes.pdf');
    assert.equal(consumed.files[0].type, 'application/pdf');

    // Single-consume clears queue
    assert.equal(store.peekHandoff(), null);
    assert.equal(store.consumeHandoffFiles(), null);
});

test('createToolHandoffStore normalizes Uint8Array payloads and rejects empty batches', () => {
    const store = createToolHandoffStore();
    assert.throws(() => store.setHandoffFiles([], 'pdf-viewer'), /At least one non-empty PDF file/i);

    const rawBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46]);
    store.setHandoffFiles([{ bytes: rawBytes, name: 'chapter-2.PDF' }], 'pdf-watermark');

    const payload = store.consumeHandoffFiles();
    assert.equal(payload.files.length, 1);
    assert.equal(payload.files[0].name, 'chapter-2.PDF');
    assert.equal(payload.files[0].size, 4);

    store.setHandoffFiles([{ bytes: rawBytes, name: 'temp' }], 'pdf-protect');
    store.clearHandoff();
    assert.equal(store.peekHandoff(), null);
});
