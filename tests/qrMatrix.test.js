import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeQrMatrix } from '../src/utils/qrMatrix.js';

const hasFinderPattern = (modules, top, left) => {
    for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 7; c++) {
            const onOuter = r === 0 || r === 6 || c === 0 || c === 6;
            const onInner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
            const expected = (onOuter || onInner) ? 1 : 0;
            if (modules[top + r][left + c] !== expected) {
                return false;
            }
        }
    }
    return true;
};

test('encodeQrMatrix produces valid square QR matrix with 3 finder patterns and timing belts', () => {
    const qr = encodeQrMatrix('https://noteground.in/notes/ai-automation-roadmap-2026');

    assert.ok(qr.version >= 1 && qr.version <= 9);
    assert.equal(qr.size, qr.version * 4 + 17);
    assert.equal(qr.modules.length, qr.size);
    for (const row of qr.modules) {
        assert.equal(row.length, qr.size);
    }

    // Top-left, top-right, bottom-left 7x7 finder patterns
    assert.equal(hasFinderPattern(qr.modules, 0, 0), true);
    assert.equal(hasFinderPattern(qr.modules, 0, qr.size - 7), true);
    assert.equal(hasFinderPattern(qr.modules, qr.size - 7, 0), true);

    // Mandatory dark module at (4*version + 9, 8)
    assert.equal(qr.modules[4 * qr.version + 9][8], 1);

    // Alternating timing belts along row 6 and column 6
    for (let i = 8; i < qr.size - 8; i++) {
        const expected = i % 2 === 0 ? 1 : 0;
        assert.equal(qr.modules[6][i], expected);
        assert.equal(qr.modules[i][6], expected);
    }
});

test('encodeQrMatrix scales version deterministically for short and long URLs', () => {
    const shortQr = encodeQrMatrix('https://noteground.in');
    const mediumQr = encodeQrMatrix('https://noteground.in/notes/complete-dsa-handwritten-notes-2026-part-1');
    const longQr = encodeQrMatrix('https://noteground.in/notes/' + 'study-guide-'.repeat(10));

    assert.ok(shortQr.version <= mediumQr.version);
    assert.ok(mediumQr.version <= longQr.version);

    // Deterministic output for identical input
    const shortQrCopy = encodeQrMatrix('https://noteground.in');
    assert.deepEqual(shortQr.modules, shortQrCopy.modules);
});

test('encodeQrMatrix supports UTF-8 payloads and throws cleanly on invalid/oversized input', () => {
    const utf8Qr = encodeQrMatrix('https://noteground.in/notes/notes-₹0-free');
    assert.ok(utf8Qr.size >= 21);

    assert.throws(() => encodeQrMatrix(''), /non-empty/i);
    assert.throws(() => encodeQrMatrix(null), /non-empty/i);
    assert.throws(() => encodeQrMatrix('x'.repeat(200)), /exceeds Version 9 capacity/i);
});
