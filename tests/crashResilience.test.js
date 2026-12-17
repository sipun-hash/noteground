import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { encryptPDF } from '@pdfsmaller/pdf-encrypt';
import { toTimestampMs, formatRelativeTimeCompact } from '../src/utils/dateFormat.js';
import {
    MAX_DISCOVERY_PAGES,
    isCloudinaryPdfUrl,
    buildCloudinaryPageUrl
} from '../src/utils/cloudinaryPageUrls.js';
import { canEncodeWinAnsi, sanitizeWinAnsiFallback, measurePdfTextSafe } from '../src/utils/pdfTextSafe.js';
import { flattenAnnotationsToPdfBytes } from '../src/utils/pdfAnnotator.js';
import { loadEditablePdfDoc } from '../src/utils/pdfLoadSafe.js';

test('dateFormat handles Firestore Timestamps, serialized objects, ISO strings, numbers, and invalid inputs without throwing', () => {
    const fixedMs = Date.UTC(2026, 4, 10, 12, 0, 0);

    assert.equal(toTimestampMs({ toMillis: () => fixedMs }), fixedMs);
    assert.equal(toTimestampMs({ toDate: () => new Date(fixedMs) }), fixedMs);
    assert.equal(toTimestampMs({ seconds: Math.floor(fixedMs / 1000) }), fixedMs);
    assert.equal(toTimestampMs(new Date(fixedMs)), fixedMs);
    assert.equal(toTimestampMs(fixedMs), fixedMs);
    assert.equal(toTimestampMs('2026-05-10T12:00:00.000Z'), fixedMs);
    assert.equal(toTimestampMs(null), null);
    assert.equal(toTimestampMs(undefined), null);
    assert.equal(toTimestampMs('not-a-date'), null);
    assert.equal(toTimestampMs({ toDate: () => { throw new Error('bad'); } }), null);

    assert.equal(formatRelativeTimeCompact(null, fixedMs), 'Just now');
    assert.equal(formatRelativeTimeCompact(new Date(fixedMs - 5 * 60000).toISOString(), fixedMs), '5m ago');
    assert.equal(formatRelativeTimeCompact({ seconds: Math.floor((fixedMs - 3 * 3600000) / 1000) }, fixedMs), '3h ago');
});

test('cloudinaryPageUrls rejects non-PDF or missing URLs and builds bounded pg_N URLs', () => {
    assert.equal(MAX_DISCOVERY_PAGES, 500);
    assert.equal(isCloudinaryPdfUrl(null), false);
    assert.equal(isCloudinaryPdfUrl(''), false);
    assert.equal(isCloudinaryPdfUrl('https://res.cloudinary.com/dlka4woe2/image/upload/v1/pic.jpg'), false);
    assert.equal(isCloudinaryPdfUrl('https://example.com/notes.pdf'), false);
    assert.equal(isCloudinaryPdfUrl('https://res.cloudinary.com/dlka4woe2/image/upload/v1/doc.pdf'), true);

    assert.equal(buildCloudinaryPageUrl(undefined, 2), null);
    assert.equal(buildCloudinaryPageUrl('https://res.cloudinary.com/dlka4woe2/image/upload/v1/pic.png', 2), null);
    assert.equal(
        buildCloudinaryPageUrl('https://res.cloudinary.com/dlka4woe2/image/upload/v1/doc.pdf', 4, 'w_900,c_limit,q_auto,f_auto'),
        'https://res.cloudinary.com/dlka4woe2/image/upload/w_900,c_limit,q_auto,f_auto,pg_4/v1/doc.jpg'
    );
});

test('flattenAnnotationsToPdfBytes and pdfTextSafe handle emojis and non-Latin Unicode without WinAnsi crash', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([600, 800]);
    const font = await doc.embedFont(StandardFonts.Helvetica);

    assert.equal(canEncodeWinAnsi(font, 'Hello World 123'), true);
    assert.equal(canEncodeWinAnsi(font, 'Important ✓ 🔥 नमस्ते'), false);

    const sanitized = sanitizeWinAnsiFallback(font, 'Check ✓ → नमस्ते');
    assert.equal(typeof sanitized, 'string');
    assert.ok(canEncodeWinAnsi(font, sanitized));

    const metrics = measurePdfTextSafe({ text: 'Check ✓ 🔥', size: 14, font });
    assert.ok(metrics.width > 0);

    const bytes = await doc.save();
    const out = await flattenAnnotationsToPdfBytes(bytes, {
        1: [
            {
                id: 'u1',
                type: 'note',
                color: '#4ade80',
                rx: 0.25,
                ry: 0.25,
                text: 'Exam note ✓ 🔥 नमस्ते مرحبا α+β'
            }
        ]
    });
    assert.ok(out instanceof Uint8Array);
    assert.ok(out.byteLength > bytes.byteLength);
    const reloaded = await PDFDocument.load(out);
    assert.equal(reloaded.getPageCount(), 1);
});

test('loadEditablePdfDoc auto-unlocks owner-locked PDFs, rejects corrupt bytes, and prompts clearly on user-locked PDFs', async () => {
    const src = await PDFDocument.create();
    src.addPage([500, 700]);
    const plainBytes = await src.save();

    // 1. Plain PDF loads normally
    const loadedPlain = await loadEditablePdfDoc(plainBytes, 'plain.pdf');
    assert.equal(loadedPlain.getPageCount(), 1);

    // 2. Owner-locked PDF (empty user password, permissions owner password) auto-unlocks cleanly
    const ownerLockedBytes = await encryptPDF(plainBytes, '', 'owner-secret-123');
    const loadedOwnerLocked = await loadEditablePdfDoc(ownerLockedBytes, 'owner_locked.pdf');
    assert.equal(loadedOwnerLocked.getPageCount(), 1);

    // 3. User-password-locked PDF throws clear error without password, succeeds when password passed
    const userLockedBytes = await encryptPDF(plainBytes, 'student-pass', 'owner-secret-123');
    await assert.rejects(
        () => loadEditablePdfDoc(userLockedBytes, 'locked.pdf'),
        /password-protected.*Unlock PDF/i
    );
    const unlockedWithPass = await loadEditablePdfDoc(userLockedBytes, 'locked.pdf', 'student-pass');
    assert.equal(unlockedWithPass.getPageCount(), 1);

    // 4. Corrupt bytes reject cleanly
    await assert.rejects(
        () => loadEditablePdfDoc(new Uint8Array([1, 2, 3, 4, 5, 6]), 'corrupt.pdf'),
        /corrupted|not a valid PDF/i
    );
});

test('Pages & PDF tools enforce OOM, discoverPages bounds, date guards, and corrupt/encrypted checks', async () => {
    const [
        noteDetailsSrc,
        profileSrc,
        bountiesSrc,
        adminSrc,
        compressorSrc,
        protectSrc,
        watermarkSrc,
        mergeSrc,
        splitSrc,
        rearrangeSrc,
        cropSrc,
        microPdfSrc
    ] = await Promise.all([
        fs.readFile(new URL('../src/pages/NoteDetails.jsx', import.meta.url), 'utf8'),
        fs.readFile(new URL('../src/pages/Profile.jsx', import.meta.url), 'utf8'),
        fs.readFile(new URL('../src/pages/Bounties.jsx', import.meta.url), 'utf8'),
        fs.readFile(new URL('../src/pages/AdminPanel.jsx', import.meta.url), 'utf8'),
        fs.readFile(new URL('../src/pages/tools/PdfCompressor.jsx', import.meta.url), 'utf8'),
        fs.readFile(new URL('../src/pages/tools/PdfProtect.jsx', import.meta.url), 'utf8'),
        fs.readFile(new URL('../src/pages/tools/PdfWatermark.jsx', import.meta.url), 'utf8'),
        fs.readFile(new URL('../src/pages/tools/PdfMerge.jsx', import.meta.url), 'utf8'),
        fs.readFile(new URL('../src/pages/tools/PdfSplit.jsx', import.meta.url), 'utf8'),
        fs.readFile(new URL('../src/pages/tools/PdfRearrange.jsx', import.meta.url), 'utf8'),
        fs.readFile(new URL('../src/pages/tools/PdfCrop.jsx', import.meta.url), 'utf8'),
        fs.readFile(new URL('../src/pages/tools/MicroPdf.jsx', import.meta.url), 'utf8')
    ]);

    assert.match(noteDetailsSrc, /isCloudinaryPdfUrl\(note\.fileURL\)/);
    assert.match(noteDetailsSrc, /MAX_DISCOVERY_PAGES/);
    assert.doesNotMatch(noteDetailsSrc, /note\.fileURL\.replace/);

    assert.match(profileSrc, /isCloudinaryPdfUrl\(noteToEdit\.fileURL\)/);
    assert.match(profileSrc, /MAX_DISCOVERY_PAGES/);

    assert.doesNotMatch(bountiesSrc, /timestamp\.toDate\(\)/);
    assert.doesNotMatch(adminSrc, /u\.createdAt\.toMillis\(\)|u\.lastSeen\.toMillis\(\)|q\.createdAt\.toMillis\(\)|appeal\.resolvedAt\.toMillis\(\)|broadcastHistory\[0\]\.sentAt\.toMillis\(\)|h\.sentAt\.toMillis\(\)/);

    // PdfCompressor uses single reusable canvas + compact masterBlob + createImageBitmap + bitmap.close()
    assert.match(compressorSrc, /masterBlob/);
    assert.match(compressorSrc, /createImageBitmap/);
    assert.match(compressorSrc, /bitmap\.close\?\.\(\)/);

    // PdfProtect rejects corrupt PDFs
    assert.match(protectSrc, /isCorruptPdf\s*\|\|\s*!pageCount\s*\|\|\s*pageCount < 1/);

    // Editing tools share safe encrypted/corrupt loader & Watermark uses drawPdfTextSafe
    for (const src of [watermarkSrc, mergeSrc, splitSrc, rearrangeSrc, cropSrc, microPdfSrc]) {
        assert.match(src, /loadEditablePdfDoc\(/);
    }
    assert.match(watermarkSrc, /drawPdfTextSafe\(/);
    assert.match(watermarkSrc, /measurePdfTextSafe\(/);
});
