import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';
import { PDFDocument, degrees, rgb } from 'pdf-lib';

import {
    parsePageRange,
    hasReversedPageRange,
    sanitizeOutputFilename,
    buildSplitOutputFilename
} from '../src/utils/pdfSplitHelpers.js';
import { buildCroppedOutputFilename } from '../src/utils/pdfCropHelpers.js';
import { applyPageTransformsToExportDoc } from '../src/utils/pdfTransformHelpers.js';
import { encryptPdfSafe } from '../src/utils/pdfEncryptSafe.js';

const readWorkspaceFile = (relPath) =>
    fs.readFile(new URL(`../${relPath}`, import.meta.url), 'utf8');

test('parsePageRange rejects reversed intervals and flags invalid order', () => {
    assert.deepEqual(Array.from(parsePageRange('5-1', 10)), []);
    assert.equal(hasReversedPageRange('5-1'), true);
    assert.equal(hasReversedPageRange('1-3, 10-8'), true);
    assert.deepEqual(Array.from(parsePageRange('1-3, 10-8, 9', 10)), [1, 2, 3, 9]);
    assert.equal(hasReversedPageRange('1-3, 8-10'), false);
});

test('sanitizeOutputFilename strips OS-illegal characters across PDF tools', () => {
    assert.equal(sanitizeOutputFilename('  my:note*<1>?/\\|"  ', 'fallback'), 'my_note__1______');
    assert.equal(sanitizeOutputFilename('...   ', 'safe_doc'), 'safe_doc');
    assert.equal(buildSplitOutputFilename('bad:name?.pdf', 'pdf'), 'bad_name_.pdf');
    assert.equal(buildCroppedOutputFilename('lecture:01*.pdf'), 'lecture_01__cropped.pdf');
});

test('applyPageTransformsToExportDoc preserves flipH/flipV and rotated CropBox geometry', async () => {
    const srcPdf = await PDFDocument.create();
    const page0 = srcPdf.addPage([200, 100]);
    page0.drawRectangle({ x: 10, y: 10, width: 40, height: 20, color: rgb(0, 0, 1) });
    page0.setRotation(degrees(90));

    // Flipped page embeds source page, bakes flip matrix + rotation, and crops cleanly
    const flippedPdf = await PDFDocument.create();
    const flippedOut = await applyPageTransformsToExportDoc(flippedPdf, srcPdf, 0, {
        flipH: true,
        flipV: false,
        rotation: 90,
        crop: { x: 10, y: 20, w: 50, h: 50 }
    });
    const flippedMedia = flippedOut.getMediaBox();
    // Source 200x100 rotated 90 CW has upright dimensions 100x200 before user 90 rotation
    assert.equal(flippedMedia.width, 100);
    assert.equal(flippedMedia.height, 200);
    assert.equal(flippedOut.getRotation().angle, 90);
    const flippedCrop = flippedOut.getCropBox();
    assert.ok(flippedCrop.width > 0 && flippedCrop.height > 0);
    assert.ok(flippedCrop.width < flippedMedia.width || flippedCrop.height < flippedMedia.height);
    const savedBytes = await flippedPdf.save();
    assert.ok(savedBytes.byteLength > 200);

    // Unflipped rotated crop transforms coordinates relative to rotated orientation
    const rotCropPdf = await PDFDocument.create();
    srcPdf.addPage([400, 200]); // unrotated landscape 400x200
    const rotatedOut = await applyPageTransformsToExportDoc(rotCropPdf, srcPdf, 1, {
        flipH: false,
        flipV: false,
        rotation: 90,
        crop: { x: 0, y: 0, w: 50, h: 100 }
    });
    // Rotating 400x200 by 90° makes visual width 200 (mapped to PDF Y) and height 400 (mapped to PDF X)
    const cropBox = rotatedOut.getCropBox();
    assert.equal(rotatedOut.getRotation().angle, 90);
    assert.equal(cropBox.width, 400);
    assert.equal(cropBox.height, 100);
});

test('encryptPdfSafe invokes onFallback when AES is requested without crypto.subtle', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([120, 120]);
    const pdfBytes = await doc.save();

    const cryptoDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
    let fallbackPayload = null;
    try {
        Object.defineProperty(globalThis, 'crypto', {
            configurable: true,
            value: {
                getRandomValues: (arr) => {
                    for (let i = 0; i < arr.length; i += 1) arr[i] = (i * 17 + 3) & 0xff;
                    return arr;
                }
            }
        });

        const encrypted = await encryptPdfSafe(pdfBytes, 'secret123', {
            algorithm: 'AES-256',
            onFallback: (info) => {
                fallbackPayload = info;
            }
        });
        assert.ok(encrypted instanceof Uint8Array && encrypted.length > 0);
        assert.equal(fallbackPayload?.requestedAlgorithm, 'AES-256');
        assert.equal(fallbackPayload?.effectiveAlgorithm, 'RC4');
    } finally {
        if (cryptoDescriptor) {
            Object.defineProperty(globalThis, 'crypto', cryptoDescriptor);
        }
    }
});

test('Report deletion rule and bounty/upload/appeal handlers prevent UX data-loss traps', async () => {
    const [rulesSrc, bountiesSrc, uploadSrc, adminSrc] = await Promise.all([
        readWorkspaceFile('firestore.rules'),
        readWorkspaceFile('src/pages/Bounties.jsx'),
        readWorkspaceFile('src/pages/Upload.jsx'),
        readWorkspaceFile('src/pages/AdminPanel.jsx')
    ]);

    // Uploader can delete report only when the referenced note no longer exists
    assert.match(rulesSrc, /isOwner\(resource\.data\.uploaderId\)[\s\S]*!exists\(/);
    assert.match(rulesSrc, /!existsAfter\(/);

    // Bounties pre-clamps fulfillment title/description/subject within rule limits
    assert.match(bountiesSrc, /180 - fulfillSuffix\.length/);
    assert.match(bountiesSrc, /2000 - fulfillPrefix\.length - 1/);

    // Upload validates max lengths (180 / 2000 / 80) before uploadToCloudinary
    assert.match(uploadSrc, /titleTrimmed\.length > 180/);
    assert.match(uploadSrc, /descTrimmed\.length > 2000/);
    assert.match(uploadSrc, /subjectTrimmed\.length > 80/);

    // AdminPanel uses runTransaction and clamps reinstated strikes to <= 4
    assert.match(adminSrc, /Math\.min\(4,\s*Math\.max\(0,\s*liveReports - 1\)\)/);
    assert.match(adminSrc, /runTransaction\(db,\s*async\s*\(transaction\)/);
});

test('Chat draft, notifications concurrency/unmount flush, double-download guard, and PWA trigger are fixed', async () => {
    const [chatSrc, notifSrc, noteDetailsSrc, pwaSrc] = await Promise.all([
        readWorkspaceFile('src/pages/ChatRoom.jsx'),
        readWorkspaceFile('src/pages/Notifications.jsx'),
        readWorkspaceFile('src/pages/NoteDetails.jsx'),
        readWorkspaceFile('src/components/InstallPwaPrompt.jsx')
    ]);

    // ChatRoom clears draft ONLY after addDoc resolves
    const addDocIdx = chatSrc.indexOf("await addDoc(collection(roomRef, 'messages')");
    const clearDraftIdx = chatSrc.indexOf('clearMessageDraft();', addDocIdx);
    assert.ok(addDocIdx > -1 && clearDraftIdx > addDocIdx);

    // Notifications flushes pending undo deletion on unmount & uses runTransaction for array updates
    assert.match(notifSrc, /pendingUndoRef\.current\s*&&\s*finalizeDeleteRef\.current/);
    assert.match(notifSrc, /mutateDocNotificationsTx/);
    assert.match(notifSrc, /runTransaction\(db,\s*async\s*\(transaction\)/);

    // NoteDetails still enforces lock + transactional downloadHistory deduplication
    assert.match(noteDetailsSrc, /if\s*\(downloadingFile\)\s*return;/);
    assert.match(noteDetailsSrc, /runTransaction\(db,\s*async\s*\(transaction\)/);

    // InstallPwaPrompt registers window.__openPwaInstallPrompt unconditionally before mobile timer branch
    const registerIdx = pwaSrc.indexOf('window.__openPwaInstallPrompt =');
    const mobileBranchIdx = pwaSrc.indexOf('if (!dismissed && isMobileScreen)');
    assert.ok(registerIdx > -1 && mobileBranchIdx > registerIdx);
});

test('PDF tools wire shared transforms, filename sanitization, range warnings, and AES fallback UI', async () => {
    const [splitSrc, rearrangeSrc, protectSrc, unlockSrc] = await Promise.all([
        readWorkspaceFile('src/pages/tools/PdfSplit.jsx'),
        readWorkspaceFile('src/pages/tools/PdfRearrange.jsx'),
        readWorkspaceFile('src/pages/tools/PdfProtect.jsx'),
        readWorkspaceFile('src/pages/tools/PdfUnlock.jsx')
    ]);

    assert.match(splitSrc, /applyPageTransformsToExportDoc/);
    assert.match(splitSrc, /hasReversedPageRange\(rangeInput\)/);
    assert.match(rearrangeSrc, /applyPageTransformsToExportDoc/);
    assert.match(protectSrc, /sanitizeOutputFilename/);
    assert.match(protectSrc, /onFallback:/);
    assert.match(unlockSrc, /sanitizeOutputFilename/);
});
