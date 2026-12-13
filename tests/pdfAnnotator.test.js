import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';
import {
    HIGHLIGHT_COLORS,
    hexToPdfRgb,
    screenNormToPdfNorm,
    pdfNormToScreenNorm,
    normalizeRectToPdf,
    countTotalAnnotations,
    flattenAnnotationsToPdfBytes
} from '../src/utils/pdfAnnotator.js';

test('hexToPdfRgb parses hex colors and falls back cleanly', () => {
    assert.ok(HIGHLIGHT_COLORS.length >= 4);
    const yellow = hexToPdfRgb('#facc15');
    assert.equal(yellow.r, 0.98);
    assert.equal(yellow.g, 0.8);
    assert.equal(yellow.b, 0.08);

    const custom = hexToPdfRgb('#336699');
    assert.ok(Math.abs(custom.r - 0x33 / 255) < 1e-4);
    assert.ok(Math.abs(custom.g - 0x66 / 255) < 1e-4);
    assert.ok(Math.abs(custom.b - 0x99 / 255) < 1e-4);

    const fallback = hexToPdfRgb('invalid');
    assert.equal(typeof fallback.r, 'number');
    assert.equal(typeof fallback.g, 'number');
    assert.equal(typeof fallback.b, 'number');
});

test('screenNormToPdfNorm and pdfNormToScreenNorm invert across all viewer rotations', () => {
    const sample = { nx: 0.25, ny: 0.7 };
    for (const rotation of [0, 90, 180, 270, 360, -90]) {
        const pdfPt = screenNormToPdfNorm(sample.nx, sample.ny, rotation);
        assert.ok(pdfPt.rx >= 0 && pdfPt.rx <= 1);
        assert.ok(pdfPt.ry >= 0 && pdfPt.ry <= 1);

        const roundTrip = pdfNormToScreenNorm(pdfPt.rx, pdfPt.ry, rotation);
        assert.ok(Math.abs(roundTrip.nx - sample.nx) < 1e-6, `nx mismatch at rotation ${rotation}`);
        assert.ok(Math.abs(roundTrip.ny - sample.ny) < 1e-6, `ny mismatch at rotation ${rotation}`);
    }
});

test('normalizeRectToPdf produces positive bounds regardless of drag direction', () => {
    const forward = normalizeRectToPdf(0.2, 0.3, 0.6, 0.5, 0);
    const reverse = normalizeRectToPdf(0.6, 0.5, 0.2, 0.3, 0);

    assert.ok(Math.abs(forward.x - 0.2) < 1e-6);
    assert.ok(Math.abs(forward.y - 0.3) < 1e-6);
    assert.ok(Math.abs(forward.w - 0.4) < 1e-6);
    assert.ok(Math.abs(forward.h - 0.2) < 1e-6);
    assert.deepEqual(forward, reverse);

    const rotated = normalizeRectToPdf(0.1, 0.2, 0.4, 0.8, 90);
    assert.ok(rotated.w > 0 && rotated.h > 0);
});

test('countTotalAnnotations totals annotations across sparse page maps', () => {
    assert.equal(countTotalAnnotations(null), 0);
    assert.equal(countTotalAnnotations({}), 0);
    assert.equal(countTotalAnnotations({ 1: [{ type: 'rect' }], 3: [{ type: 'note' }, { type: 'freehand' }] }), 3);
});

test('flattenAnnotationsToPdfBytes returns original bytes untouched when no annotations exist', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([600, 800]);
    const originalBytes = await doc.save();

    const out = await flattenAnnotationsToPdfBytes(originalBytes, {});
    assert.equal(out.byteLength, originalBytes.byteLength);
});

test('flattenAnnotationsToPdfBytes embeds rect, freehand, and margin notes cleanly into PDF', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([600, 800]);
    doc.addPage([600, 800]);
    const originalBytes = await doc.save();

    const annotationsByPage = {
        1: [
            {
                id: 'r1',
                type: 'rect',
                color: '#facc15',
                opacity: 0.34,
                x: 0.1,
                y: 0.2,
                w: 0.45,
                h: 0.08
            },
            {
                id: 'f1',
                type: 'freehand',
                color: '#38bdf8',
                strokeWidth: 3,
                points: [
                    { rx: 0.15, ry: 0.5 },
                    { rx: 0.35, ry: 0.52 },
                    { rx: 0.55, ry: 0.49 }
                ]
            },
            {
                id: 'n1',
                type: 'note',
                color: '#4ade80',
                rx: 0.72,
                ry: 0.25,
                text: 'Important exam theorem with a longer explanation that wraps neatly onto multiple lines.'
            }
        ],
        2: [
            {
                id: 'n2',
                type: 'note',
                color: '#fb7185',
                rx: 0.5,
                ry: 0.5,
                text: 'Verify formula units'
            }
        ],
        99: [
            {
                id: 'ignored',
                type: 'rect',
                x: 0.1,
                y: 0.1,
                w: 0.2,
                h: 0.2
            }
        ]
    };

    const annotatedBytes = await flattenAnnotationsToPdfBytes(originalBytes, annotationsByPage);
    assert.ok(annotatedBytes instanceof Uint8Array);
    assert.ok(annotatedBytes.byteLength > originalBytes.byteLength);

    const header = String.fromCharCode(...annotatedBytes.slice(0, 5));
    assert.equal(header, '%PDF-');

    const reloaded = await PDFDocument.load(annotatedBytes);
    assert.equal(reloaded.getPageCount(), 2);
});
