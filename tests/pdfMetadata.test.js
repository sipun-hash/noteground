import test from 'node:test';
import assert from 'node:assert/strict';
import {
    formatNoteFileSize,
    classifyPdfClarity,
    extractHeadingsAndKeywords,
    buildPreDownloadSpecs,
    matchesSearchQuery
} from '../src/utils/pdfMetadata.js';

test('formatNoteFileSize formats bytes, rounded KB, and 2-decimal MB cleanly', () => {
    assert.equal(formatNoteFileSize(0), '');
    assert.equal(formatNoteFileSize(750), '750 B');
    assert.equal(formatNoteFileSize(840200), '840 KB');
    assert.equal(formatNoteFileSize(1420000), '1.42 MB');
});

test('classifyPdfClarity distinguishes searchable text, mixed, and scanned PDFs', () => {
    assert.deepEqual(
        classifyPdfClarity({ pagesInspected: 4, searchablePages: 4, totalChars: 3200 }),
        { clarityMode: 'searchable', clarityLabel: 'Searchable Text' }
    );

    assert.deepEqual(
        classifyPdfClarity({ pagesInspected: 4, searchablePages: 1, totalChars: 140 }),
        { clarityMode: 'mixed', clarityLabel: 'Mixed Text & Scans' }
    );

    assert.deepEqual(
        classifyPdfClarity({ pagesInspected: 4, searchablePages: 0, totalChars: 0 }),
        { clarityMode: 'scanned', clarityLabel: 'Scanned PDF' }
    );

    assert.deepEqual(
        classifyPdfClarity({ pagesInspected: 0, searchablePages: 0, totalChars: 0 }),
        { clarityMode: 'unknown', clarityLabel: 'PDF Document' }
    );
});

test('extractHeadingsAndKeywords detects chapter headings, ranks technical terms, and caps index string', () => {
    const mockPages = [
        [
            { str: 'Chapter 1: Laplace Transforms', fontHeight: 20, y: 760, hasEOL: true },
            { str: 'In engineering mathematics the Laplace transform converts functions', fontHeight: 11, y: 720, hasEOL: true },
            { str: 'from time domain to frequency domain using integration formulas.', fontHeight: 11, y: 700, hasEOL: true },
            { str: '1.2 Inverse Transform Properties', fontHeight: 15, y: 660, hasEOL: true },
            { str: 'Fourier series eigenvalues eigenvectors differential equations.', fontHeight: 11, y: 620, hasEOL: true }
        ],
        [
            { str: 'Chapter 1: Laplace Transforms', fontHeight: 20, y: 760, hasEOL: true },
            { str: 'Convolution theorem and pole-zero stability analysis', fontHeight: 11, y: 720, hasEOL: true }
        ]
    ];

    const res = extractHeadingsAndKeywords(mockPages, { maxHeadings: 6, maxKeywords: 10, maxIndexChars: 300 });

    // Deduplicates repeated headings
    assert.deepEqual(res.headings, [
        'Chapter 1: Laplace Transforms',
        '1.2 Inverse Transform Properties'
    ]);

    assert.ok(res.keywords.includes('laplace'));
    assert.ok(res.keywords.includes('transforms'));
    assert.ok(!res.keywords.includes('the'));
    assert.ok(!res.keywords.includes('from'));

    assert.ok(res.searchIndexText.length <= 300);
    assert.ok(res.searchIndexText.includes('laplace'));
    assert.ok(res.searchIndexText.includes('eigenvalues'));
});

test('buildPreDownloadSpecs formats clarity pills neatly from note metadata', () => {
    const specs = buildPreDownloadSpecs({
        pages: 12,
        clarityMode: 'searchable',
        clarityLabel: 'Searchable Text',
        fileSizeBytes: 840000
    });

    assert.deepEqual(specs.pills, ['12 Pages', 'Searchable Text', '840 KB']);
    assert.equal(specs.summaryLine, '12 Pages · Searchable Text · 840 KB');

    const legacyNote = buildPreDownloadSpecs({ pages: 1 });
    assert.deepEqual(legacyNote.pills, ['1 Page']);
});

test('matchesSearchQuery searches extracted PDF headings, keywords, and indexed text', () => {
    const note = {
        title: 'Engineering Mathematics 3',
        subject: 'mathematics',
        description: 'Complete semester module',
        headings: ['Chapter 2: Z-Transforms', 'Fourier Analysis'],
        keywords: ['laplace', 'residues', 'cauchy'],
        searchIndexText: 'laplace transform convolution theorem bayes theorem'
    };

    assert.equal(matchesSearchQuery(note, 'laplace'), true);
    assert.equal(matchesSearchQuery(note, 'z-transforms'), true);
    assert.equal(matchesSearchQuery(note, 'cauchy theorem'), true);
    assert.equal(matchesSearchQuery(note, 'thermodynamics'), false);
    assert.equal(matchesSearchQuery(note, ''), false);
});
