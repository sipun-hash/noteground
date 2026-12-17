import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {
    isPdfFile,
    computeThumbnailScale,
    reorderPagesByFileOrder,
    formatBytesCompact,
    buildMergedOutputFilename,
    restoreDeletedPageEntry,
    restoreAllDeletedEntries,
    buildSmartSizePresets,
    computeRotatedStageSize
} from '../src/utils/pdfMergeHelpers.js';
import {
    optimizeImageToTarget,
    computeTargetBytes
} from '../src/utils/imageOptimizerHelpers.js';
import {
    parsePageRange,
    formatPageRangeString,
    buildSplitOutputFilename
} from '../src/utils/pdfSplitHelpers.js';
import {
    SCAN_PROFILES,
    computeAspectFitCrop,
    computeRenderedVideoBox,
    detectDocumentBounds,
    detectDocumentQuad,
    smoothDocumentBounds,
    smoothDocumentQuad,
    hasPerspectiveSkew,
    resolveCaptureAutoFitCrop,
    warpRgbaPerspective,
    enhanceScannedRgba
} from '../src/utils/scannerAutoFit.js';
import {
    normalizeOcrText,
    combineDeckOcrText
} from '../src/utils/scannerOcr.js';
import { playCameraShutterSound } from '../src/utils/notificationSound.js';
import {
    detectPdfPageContentBounds,
    computePdfCropBoxRect,
    buildCroppedOutputFilename,
    isPerspectiveCropActive,
    cropBoxToQuad
} from '../src/utils/pdfCropHelpers.js';
import { PDFDocument, PDFName, PDFString, rgb } from 'pdf-lib';
import { decryptPDF } from '@pdfsmaller/pdf-decrypt';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { encryptPdfSafe } from '../src/utils/pdfEncryptSafe.js';

test('Workspace tool cards prevent mobile grid overflow and wrap titles cleanly', async () => {
    const workspaceSrc = await fs.readFile(new URL('../src/pages/Workspace.jsx', import.meta.url), 'utf8');

    assert.match(workspaceSrc, /grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)\s*!important/);
    assert.match(workspaceSrc, /@media\s*\(max-width:\s*360px\)[\s\S]*?minmax\(0,\s*1fr\)/);
    assert.match(workspaceSrc, /\.soft-card\s*\{[\s\S]*?min-width:\s*0;/);
    assert.match(workspaceSrc, /\.modern-card-hero\s*\{[\s\S]*?min-width:\s*0;/);
    assert.match(workspaceSrc, /@media\s*\(max-width:\s*640px\)[\s\S]*?\.modern-card-title[\s\S]*?white-space:\s*normal\s*!important/);

    // Preserves per-tool RGB colors while applying layered gradient and depth UI tokens
    assert.match(workspaceSrc, /const mixWithWhite =/);
    assert.match(workspaceSrc, /pastelBg:\s*`linear-gradient\(135deg,/);
    assert.match(workspaceSrc, /heroInsetShadow:\s*`inset 0 4px 10px/);
    assert.match(workspaceSrc, /cardSurface:\s*`linear-gradient\(180deg, #ffffff 0%/);
    assert.match(workspaceSrc, /fadedBtnBg:\s*`linear-gradient\(135deg,/);

    // Desktop single-row search + filter, clean partitions, no Student Workspace / X of Y counter
    assert.match(workspaceSrc, /\.workspace-toolbar\s*\{[\s\S]*?flex-direction:\s*row;/);
    assert.doesNotMatch(workspaceSrc, /Student Workspace/);
    assert.doesNotMatch(workspaceSrc, /workspace-results-count/);
    assert.match(workspaceSrc, /PDF & Document Tools/);
    assert.match(workspaceSrc, /Scan & Image Utilities/);
    assert.match(workspaceSrc, /Career Tools/);

    const navbarSrc = await fs.readFile(new URL('../src/components/Navbar.jsx', import.meta.url), 'utf8');
    const bottomBarSrc = await fs.readFile(new URL('../src/components/BottomBar.jsx', import.meta.url), 'utf8');
    assert.doesNotMatch(navbarSrc, /<LayoutGrid size=\{14\} \/>\s*Workspace\b/);
    assert.doesNotMatch(bottomBarSrc, />\s*Workspace\s*</);
    assert.match(navbarSrc, /<LayoutGrid size=\{14\} \/>\s*Tools\b/);
    assert.match(bottomBarSrc, />\s*Tools\s*</);
});

test('Tool upload pages stay compact with bounded empty wrappers and collapsible SEO guides', async () => {
    const seoSectionSrc = await fs.readFile(new URL('../src/components/ToolSeoSection.jsx', import.meta.url), 'utf8');
    assert.match(seoSectionSrc, /<details\b/);
    assert.match(seoSectionSrc, /Guide &amp; FAQs/);
    assert.match(seoSectionSrc, /maxWidth:\s*'680px'/);

    for (const [file, cls] of [
        ['../src/pages/tools/PdfWatermark.jsx', 'wm'],
        ['../src/pages/tools/PdfCompressor.jsx', 'pc'],
        ['../src/pages/tools/PdfProtect.jsx', 'pp'],
        ['../src/pages/tools/PdfUnlock.jsx', 'pu'],
        ['../src/pages/tools/PdfMerge.jsx', 'pm']
    ]) {
        const src = await fs.readFile(new URL(file, import.meta.url), 'utf8');
        assert.match(src, new RegExp(`\\.${cls}-empty-wrap\\s*\\{[\\s\\S]*?max-width:\\s*680px;`));
        assert.match(src, new RegExp(`\\.${cls}-dropzone\\s*\\{[\\s\\S]*?height:\\s*164px;`));
        assert.match(src, new RegExp(`\\.${cls}-dropzone\\s*\\{\\s*height:\\s*148px;`));
        assert.match(src, new RegExp(`\\.${cls}-cap-text p\\s*\\{\\s*display:\\s*none;\\s*\\}`));
    }

    const mergeSrc = await fs.readFile(new URL('../src/pages/tools/PdfMerge.jsx', import.meta.url), 'utf8');
    assert.doesNotMatch(mergeSrc, /Engineered for Security & Speed/);
    assert.match(mergeSrc, /onDrop=\{handleDrop\}/);
    assert.match(mergeSrc, /className="pm-header"/);
    assert.match(mergeSrc, /border-radius:\s*22px;/);
});

test('PdfMerge helpers and studio pipeline support fast non-blocking loading, depth gradient UI, and clean mobile responsiveness', async () => {
    assert.equal(isPdfFile({ name: 'notes.PDF', type: '' }), true);
    assert.equal(isPdfFile({ name: 'scan.dat', type: 'application/pdf' }), true);
    assert.equal(isPdfFile({ name: 'image.png', type: 'image/png' }), false);

    assert.ok(computeThumbnailScale(595) < 0.6 && computeThumbnailScale(595) > 0.38);
    assert.equal(computeThumbnailScale(200), 1);
    assert.equal(computeThumbnailScale(4000), 0.38);

    const reordered = reorderPagesByFileOrder(
        [
            { id: 'p1', fileId: 'f1' },
            { id: 'p2', fileId: 'f1' },
            { id: 'p3', fileId: 'f2' }
        ],
        [{ id: 'f2' }, { id: 'f1' }]
    );
    assert.deepEqual(reordered.map((p) => p.id), ['p3', 'p1', 'p2']);

    assert.equal(formatBytesCompact(512000), '500 KB');
    assert.equal(formatBytesCompact(2 * 1024 * 1024), '2.00 MB');
    assert.equal(buildMergedOutputFilename('my_notes'), 'my_notes.pdf');
    assert.equal(buildMergedOutputFilename('exam.PDF'), 'exam.pdf');
    assert.equal(buildMergedOutputFilename('   '), 'merged_document.pdf');

    const mergeSrc = await fs.readFile(new URL('../src/pages/tools/PdfMerge.jsx', import.meta.url), 'utf8');
    assert.doesNotMatch(mergeSrc, /upload-progress-overlay/);
    assert.doesNotMatch(mergeSrc, /#7c3aed|#dc2626|#b91c1c|#991b1b|FILES QUEUE ORDER|LIVE MERGED PAGES/);
    assert.match(mergeSrc, /className="pm-inline-progress"/);
    assert.match(mergeSrc, /className="pm-files-track"/);
    assert.match(mergeSrc, /className="pm-pages-track/);
    assert.match(mergeSrc, /collisionDetection=\{closestCenter\}/);
    assert.match(mergeSrc, /\.pm-file-card\s*\{[\s\S]*?border-radius:\s*0;/);
    assert.match(mergeSrc, /\.pm-page-card\s*\{[\s\S]*?border-radius:\s*0;/);
    assert.match(mergeSrc, /flex-wrap:\s*nowrap;/);
    assert.match(mergeSrc, /className="pm-bare-back-btn"/);
    assert.match(mergeSrc, /className="pm-bare-clear-btn"/);
    assert.match(mergeSrc, /Promise\.all/);
    assert.match(mergeSrc, /computeThumbnailScale/);
    assert.match(mergeSrc, /rgb\(254, 238, 238\)/);
    assert.match(mergeSrc, /linear-gradient\(135deg,\s*#f87171 0%,\s*#ef4444 100%\)/);
    assert.match(mergeSrc, /className="pm-page-card pm-page-skeleton"/);
    assert.match(mergeSrc, /@keyframes pmPageEnter/);
    assert.match(mergeSrc, /position:\s*sticky;/);
    assert.match(mergeSrc, /className="pm-complete-wrap"/);
    assert.match(mergeSrc, /className="pm-final-filename"/);
    assert.match(mergeSrc, /className="pm-other-tools-grid"/);
    assert.match(mergeSrc, /setHandoffFiles\(\[outFile\],\s*'pdf-merge'\)/);
    assert.match(mergeSrc, /className="pm-page-delete-btn"/);
    assert.match(mergeSrc, /const deletePage = \(pageId\)/);
    assert.doesNotMatch(mergeSrc, /pm-page-check|pm-skipped-label|pm-toggle-group|<ToolSeoSection/);
    assert.match(mergeSrc, /\.merge-sidebar\s*\{[\s\S]*?min-width:\s*0;/);
    assert.match(mergeSrc, /@media\s*\(min-width:\s*960px\)/);

    // Accidental page delete undo recovery + scanning processing animation
    const singleRestore = restoreDeletedPageEntry({
        pages: [{ id: 'p1', fileId: 'f1' }, { id: 'p3', fileId: 'f2' }],
        files: [{ id: 'f1', name: 'a.pdf' }],
        entry: {
            page: { id: 'p2', fileId: 'f2', pageNumber: 1 },
            pageIndex: 1,
            fileObj: { id: 'f2', name: 'b.pdf' },
            fileIndex: 1
        }
    });
    assert.equal(singleRestore.restored, true);
    assert.deepEqual(singleRestore.pages.map((p) => p.id), ['p1', 'p2', 'p3']);
    assert.deepEqual(singleRestore.files.map((f) => f.id), ['f1', 'f2']);

    const bulkRestore = restoreAllDeletedEntries({
        pages: [{ id: 'p1', fileId: 'f1' }],
        files: [{ id: 'f1', name: 'a.pdf' }],
        history: [
            { page: { id: 'p2', fileId: 'f1' }, pageIndex: 1, fileObj: null, fileIndex: 0 },
            { page: { id: 'p3', fileId: 'f1' }, pageIndex: 1, fileObj: null, fileIndex: 0 }
        ]
    });
    assert.equal(bulkRestore.restoredCount, 2);
    assert.deepEqual(bulkRestore.pages.map((p) => p.id), ['p1', 'p2', 'p3']);

    assert.match(mergeSrc, /className="pm-undo-dock"/);
    assert.match(mergeSrc, /className="pm-undo-inline-btn"/);
    assert.match(mergeSrc, /className="pm-loader-emblem"/);
    assert.match(mergeSrc, /className="pm-loader-scan"/);
    assert.match(mergeSrc, /@keyframes pmScanBeam/);
    assert.match(mergeSrc, /@keyframes pmProgressFlow/);
    assert.match(mergeSrc, /pm-merge-btn \$\{processing \? 'is-processing' : ''\}/);
    assert.match(mergeSrc, /@keyframes pmAddBorderSpin/);
    assert.match(mergeSrc, /className="pm-file-drag-handle"/);
    assert.match(mergeSrc, /delay:\s*260,\s*tolerance:\s*8/);
    assert.match(mergeSrc, /\.pm-page-card\s*\{[\s\S]*?touch-action:\s*pan-x pan-y;/);
    assert.match(mergeSrc, /\.pm-file-card\s*\{[\s\S]*?touch-action:\s*pan-x pan-y;/);
    assert.match(mergeSrc, /className="fullscreen-modal-header"/);
    assert.match(mergeSrc, /className="fullscreen-mobile-dock"/);
    assert.match(mergeSrc, /className="pm-fullscreen-loader"/);
    assert.match(mergeSrc, /hiResCacheRef/);
    assert.match(mergeSrc, /computeRotatedStageSize/);
    assert.match(mergeSrc, /custom=\{fullscreenDir\}/);
    assert.doesNotMatch(mergeSrc, /success-toast|setSuccess\(/);
    assert.match(mergeSrc, /className="pm-footer-actions"/);
    assert.doesNotMatch(mergeSrc, /className="pm-shift-btn/);

    // Rotated fullscreen preview guarantees full page visibility on mobile portrait viewports
    const landscapeRot90 = computeRotatedStageSize(1600, 900, 90, 340, 520, 12);
    assert.ok(landscapeRot90.frameWidth <= 328 && landscapeRot90.frameHeight <= 508);
    assert.equal(landscapeRot90.imgWidth, landscapeRot90.frameHeight);
    assert.equal(landscapeRot90.imgHeight, landscapeRot90.frameWidth);

    const portraitRot270 = computeRotatedStageSize(900, 1200, 270, 340, 520, 12);
    assert.ok(portraitRot270.frameWidth <= 328 && portraitRot270.frameHeight <= 508);
    assert.ok(portraitRot270.frameWidth > portraitRot270.frameHeight);
});

test('PdfSplit helpers and redesigned orange depth UI work cleanly with single-row swipers and post-split handoff', async () => {
    const rangeSet = parsePageRange('1-3, 5, 8-10, 99', 12);
    assert.deepEqual(Array.from(rangeSet).sort((a, b) => a - b), [1, 2, 3, 5, 8, 9, 10]);
    assert.equal(formatPageRangeString(rangeSet), '1-3, 5, 8-10');
    assert.deepEqual(Array.from(parsePageRange('5-1', 12)), []);
    assert.equal(buildSplitOutputFilename('unit_1', 'pdf'), 'unit_1.pdf');
    assert.equal(buildSplitOutputFilename('unit_1.pdf', 'zip'), 'unit_1_pages.zip');

    const splitSrc = await fs.readFile(new URL('../src/pages/tools/PdfSplit.jsx', import.meta.url), 'utf8');
    assert.doesNotMatch(splitSrc, /upload-progress-overlay|<ToolSeoSection|>Split PDF Studio</);
    assert.match(splitSrc, /className="ps-bare-back-btn"/);
    assert.match(splitSrc, /className="ps-bare-clear-btn"/);
    assert.match(splitSrc, /className="ps-dropzone/);
    assert.match(splitSrc, /className="ps-inline-progress"/);
    assert.match(splitSrc, /className="ps-loader-emblem"/);
    assert.match(splitSrc, /@keyframes psScanBeam/);
    assert.match(splitSrc, /@keyframes psProgressFlow/);
    assert.match(splitSrc, /className="ps-pages-track/);
    assert.match(splitSrc, /flex-wrap:\s*nowrap;/);
    assert.match(splitSrc, /\.ps-file-card\s*\{[\s\S]*?border-radius:\s*0;/);
    assert.match(splitSrc, /\.ps-page-card\s*\{[\s\S]*?border-radius:\s*0;/);
    assert.match(splitSrc, /linear-gradient\(135deg,\s*#fb923c 0%,\s*#f97316 100%\)/);
    assert.match(splitSrc, /className="ps-complete-wrap"/);
    assert.match(splitSrc, /className="ps-other-tools-grid"/);
    assert.match(splitSrc, /setHandoffFiles\(\[outFile\],\s*'pdf-split'\)/);
    assert.match(splitSrc, /consumeHandoffFiles\(\)/);
    assert.match(splitSrc, /\.split-sidebar\s*\{[\s\S]*?min-width:\s*0;/);
    assert.match(splitSrc, /@media\s*\(min-width:\s*960px\)/);

    // Compact preview cards (overlay checkbox, no card header), clear Export tabs, light orange Edit Page UI
    assert.doesNotMatch(splitSrc, /className="ps-card-header"|#090d16/);
    assert.match(splitSrc, /\.ps-page-check\s*\{[\s\S]*?position:\s*absolute;/);
    assert.match(splitSrc, /className="ps-mode-tabs"/);
    assert.match(splitSrc, /<span>Single PDF<\/span>/);
    assert.match(splitSrc, /<span>Separate ZIP<\/span>/);
    assert.match(splitSrc, /Rotate, flip, or crop Page/);

    // Compact P# label, icon-only edit trigger, larger card proportions, default select all, frosted glass blur on deselect
    assert.match(splitSrc, />P\{page\.pageNumber\}</);
    assert.match(splitSrc, /className="ps-edit-icon-btn"/);
    assert.doesNotMatch(splitSrc, /<span>Edit<\/span>/);
    assert.match(splitSrc, /className="ps-glass-blur"/);
    assert.match(splitSrc, /backdrop-filter:\s*blur\(4px\)/);
    assert.match(splitSrc, /setSelectedPages\(allSet\)/);
});

test('PdfRearrange renders pink depth UI, horizontal DnD swipers, undo recovery, and completion handoff cleanly', async () => {
    const rearrangeSrc = await fs.readFile(new URL('../src/pages/tools/PdfRearrange.jsx', import.meta.url), 'utf8');

    assert.doesNotMatch(rearrangeSrc, /upload-progress-overlay|<ToolSeoSection|>PDF Studio</);
    assert.match(rearrangeSrc, /className="pr-bare-back-btn"/);
    assert.match(rearrangeSrc, /className="pr-bare-clear-btn"/);
    assert.match(rearrangeSrc, /className="pr-dropzone/);
    assert.match(rearrangeSrc, /className="pr-inline-progress"/);
    assert.match(rearrangeSrc, /className="pr-loader-emblem"/);
    assert.match(rearrangeSrc, /@keyframes prScanBeam/);
    assert.match(rearrangeSrc, /@keyframes prProgressFlow/);
    assert.match(rearrangeSrc, /className="pr-pages-track/);
    assert.match(rearrangeSrc, /collisionDetection=\{closestCenter\}/);
    assert.match(rearrangeSrc, /flex-wrap:\s*nowrap;/);
    assert.match(rearrangeSrc, /\.pr-file-card\s*\{[\s\S]*?border-radius:\s*0;/);
    assert.match(rearrangeSrc, /\.pr-page-card\s*\{[\s\S]*?border-radius:\s*0;/);
    assert.match(rearrangeSrc, /linear-gradient\(135deg,\s*#f472b6 0%,\s*#ec4899 100%\)/);
    assert.match(rearrangeSrc, />P\{index \+ 1\}</);
    assert.match(rearrangeSrc, /className="pr-edit-icon-btn"/);
    assert.match(rearrangeSrc, /className="pr-page-delete-btn"/);
    assert.match(rearrangeSrc, /className="pr-undo-dock"/);
    assert.match(rearrangeSrc, /className="pr-undo-inline-btn"/);
    assert.match(rearrangeSrc, /className="pr-complete-wrap"/);
    assert.match(rearrangeSrc, /className="pr-other-tools-grid"/);
    assert.match(rearrangeSrc, /setHandoffFiles\(\[outFile\],\s*'pdf-rearrange'\)/);
    assert.match(rearrangeSrc, /consumeHandoffFiles\(\)/);
    assert.match(rearrangeSrc, /\.rearrange-sidebar\s*\{[\s\S]*?min-width:\s*0;/);
    assert.match(rearrangeSrc, /@media\s*\(min-width:\s*960px\)/);
    assert.match(rearrangeSrc, /<span>Add PDF<\/span>/);
    assert.match(rearrangeSrc, /@keyframes prAddBorderSpin/);
    assert.match(rearrangeSrc, /className="pr-files-track"/);
    assert.match(rearrangeSrc, /multiple[\s\S]*?accept="application\/pdf"/);
    assert.match(rearrangeSrc, /delay:\s*260,\s*tolerance:\s*8/);
    assert.match(rearrangeSrc, /\.pr-page-card\s*\{[\s\S]*?touch-action:\s*pan-x pan-y;/);
    assert.match(rearrangeSrc, /className="pr-footer-actions"/);
    assert.match(rearrangeSrc, /computeThumbnailScale\(baseVp\.width,\s*420\)/);
    assert.match(rearrangeSrc, /className="pr-file-drag-handle"/);
    assert.match(rearrangeSrc, /reorderPagesByFileOrder\(currentPages,\s*reorderedFiles\)/);
    assert.match(rearrangeSrc, /window\.history\.pushState\(\{\s*prPageEditor:/);
    assert.doesNotMatch(rearrangeSrc, /PDF rearranged & exported!/);
});

test('PdfToImg renders violet depth UI, fast shared-doc export, compact glass-blur cards, and completion view', async () => {
    const imgSrc = await fs.readFile(new URL('../src/pages/tools/PdfToImg.jsx', import.meta.url), 'utf8');

    assert.doesNotMatch(imgSrc, /upload-progress-overlay|<ToolSeoSection|PDF to Image Studio/);
    assert.match(imgSrc, /className="pi-bare-back-btn"/);
    assert.match(imgSrc, /className="pi-bare-clear-btn"/);
    assert.match(imgSrc, /className="pi-dropzone/);
    assert.match(imgSrc, /className="pi-inline-progress"/);
    assert.match(imgSrc, /className="pi-loader-emblem"/);
    assert.match(imgSrc, /@keyframes piScanBeam/);
    assert.match(imgSrc, /@keyframes piProgressFlow/);
    assert.match(imgSrc, /className="pi-pages-track/);
    assert.match(imgSrc, /flex-wrap:\s*nowrap;/);
    assert.match(imgSrc, /\.pi-file-card\s*\{[\s\S]*?border-radius:\s*0;/);
    assert.match(imgSrc, /\.pi-page-card\s*\{[\s\S]*?border-radius:\s*0;/);
    assert.match(imgSrc, /linear-gradient\(135deg,\s*#a78bfa 0%,\s*#8b5cf6 100%\)/);
    assert.match(imgSrc, />P\{page\.pageNumber\}</);
    assert.match(imgSrc, /className="pi-save-icon-btn"/);
    assert.match(imgSrc, /className="pi-glass-blur"/);
    assert.match(imgSrc, /backdrop-filter:\s*blur\(4px\)/);
    assert.match(imgSrc, /className="pi-seg-tabs"/);
    assert.match(imgSrc, /className="pi-complete-wrap"/);
    assert.match(imgSrc, /className="pi-other-tools-grid"/);
    assert.match(imgSrc, /consumeHandoffFiles\(\)/);
    assert.match(imgSrc, /ensureLoadedPdf/);
    assert.match(imgSrc, /\.pdf2img-sidebar\s*\{[\s\S]*?min-width:\s*0;/);
    assert.match(imgSrc, /@media\s*\(min-width:\s*960px\)/);
});

test('ImgToPdf uses emerald Depth UI, bare header, horizontal @dnd-kit strip, undo delete recovery, and completion handoff', async () => {
    const imgToPdfSrc = await fs.readFile(new URL('../src/pages/tools/ImgToPdf.jsx', import.meta.url), 'utf8');

    // Bare translucent sticky header + no boxed Studio header + no bottom ToolSeoSection clutter or random rose/dark-red
    assert.doesNotMatch(imgToPdfSrc, /Image to PDF Studio/);
    assert.doesNotMatch(imgToPdfSrc, /<ToolSeoSection/);
    assert.doesNotMatch(imgToPdfSrc, /#f43f5e|#dc2626|#b91c1c/i);
    assert.match(imgToPdfSrc, /className="itp-header"/);
    assert.match(imgToPdfSrc, /className="itp-bare-back-btn"/);
    assert.match(imgToPdfSrc, /className="itp-bare-clear-btn"/);

    // Emerald Workspace Depth UI gradient (#34d399 -> #10b981)
    assert.match(imgToPdfSrc, /linear-gradient\(135deg,\s*#34d399\s*0%,\s*#10b981\s*100%\)/);

    // Dropzone + single-row horizontal @dnd-kit strip + sharp corners + P# labels + icon-only rotate/delete + undo recovery
    assert.match(imgToPdfSrc, /className="itp-dropzone/);
    assert.match(imgToPdfSrc, /className="itp-images-track"/);
    assert.match(imgToPdfSrc, /collisionDetection=\{closestCenter\}/);
    assert.match(imgToPdfSrc, /flex-wrap:\s*nowrap/);
    assert.match(imgToPdfSrc, /\.itp-image-card\s*\{[\s\S]*?border-radius:\s*0;/);
    assert.match(imgToPdfSrc, />P\{index \+ 1\}</);
    assert.match(imgToPdfSrc, /className="itp-rotate-icon-btn"/);
    assert.match(imgToPdfSrc, /className="itp-card-delete-btn"/);
    assert.match(imgToPdfSrc, /className="itp-undo-dock"/);
    assert.match(imgToPdfSrc, /className="itp-undo-inline-btn"/);

    // Completion screen + Other Tools handoff + responsive desktop export sidebar
    assert.match(imgToPdfSrc, /className="itp-complete-wrap"/);
    assert.match(imgToPdfSrc, /className="itp-other-tools-grid"/);
    assert.match(imgToPdfSrc, /setHandoffFiles\(\[outFile\],\s*'img-to-pdf'\)/);
    assert.match(imgToPdfSrc, /\.img2pdf-sidebar\s*\{[\s\S]*?min-width:\s*0;/);
    assert.match(imgToPdfSrc, /@media\s*\(min-width:\s*960px\)/);
});

test('MicroPdf is renamed to Pages per Sheet and uses rose Depth UI, horizontal swipers, undo recovery, and handoff', async () => {
    const [microSrc, workspaceSrc, seoSectionSrc, seoContentSrc] = await Promise.all([
        fs.readFile(new URL('../src/pages/tools/MicroPdf.jsx', import.meta.url), 'utf8'),
        fs.readFile(new URL('../src/pages/Workspace.jsx', import.meta.url), 'utf8'),
        fs.readFile(new URL('../src/components/ToolSeoSection.jsx', import.meta.url), 'utf8'),
        fs.readFile(new URL('../src/data/toolSeoContent.js', import.meta.url), 'utf8')
    ]);

    // Clear self-explanatory rename across page, Workspace card, and SEO content
    assert.match(microSrc, /<h1 className="mp-title">Pages per Sheet<\/h1>/);
    assert.match(workspaceSrc, /id:\s*'micro-pdf',\s*title:\s*'Pages per Sheet'/);
    assert.match(seoSectionSrc, /'micro-pdf':\s*'Pages per Sheet'/);
    assert.match(seoContentSrc, /'micro-pdf':\s*\{\s*name:\s*'Pages per Sheet/);
    assert.doesNotMatch(microSrc, /Micro PDF Generator|Micro PDF Xerox|pdf-modal-backdrop|<ToolSeoSection/);
    assert.doesNotMatch(microSrc, /#dc2626|#b91c1c/i);

    // Rose Workspace Depth UI (#fb7185 -> #f43f5e), bare header, non-blocking progress
    assert.match(microSrc, /className="mp-header"/);
    assert.match(microSrc, /className="mp-bare-back-btn"/);
    assert.match(microSrc, /className="mp-bare-clear-btn"/);
    assert.match(microSrc, /linear-gradient\(135deg,\s*#fb7185\s*0%,\s*#f43f5e\s*100%\)/);
    assert.match(microSrc, /className="mp-dropzone/);
    assert.match(microSrc, /className="mp-inline-progress"/);

    // Segmented views, horizontal swipers, sharp page/sheet cards, @dnd-kit + undo, handoff
    assert.match(microSrc, /className="mp-seg-tabs"/);
    assert.match(microSrc, /className="mp-sheets-track"/);
    assert.match(microSrc, /className="mp-pages-track"/);
    assert.match(microSrc, /collisionDetection=\{closestCenter\}/);
    assert.match(microSrc, /\.mp-page-card\s*\{[\s\S]*?border-radius:\s*0;/);
    assert.match(microSrc, /\.mp-sheet-card\s*\{[\s\S]*?border-radius:\s*0;/);
    assert.match(microSrc, />P\{page\.pageNumber\}</);
    assert.match(microSrc, /className="mp-glass-blur"/);
    assert.match(microSrc, /className="mp-undo-dock"/);
    assert.match(microSrc, /const \{\s*url,\s*isObjectUrl\s*\} = await canvasToThumbnailUrl\(/);
    assert.doesNotMatch(microSrc, /thumbnail\.startsWith/);
    assert.match(microSrc, /className="mp-complete-wrap"/);
    assert.match(microSrc, /setHandoffFiles\(\[outFile\],\s*'micro-pdf'\)/);
    assert.match(microSrc, /consumeHandoffFiles\(\)/);
    assert.match(microSrc, /\.micropdf-sidebar\s*\{[\s\S]*?min-width:\s*0;/);
    assert.match(microSrc, /@media\s*\(min-width:\s*960px\)/);
});

test('Scanner fixes camera/crop/rotation bugs and uses Cyan Depth UI, horizontal deck, undo recovery, and handoff', async () => {
    const scannerSrc = await fs.readFile(new URL('../src/pages/tools/Scanner.jsx', import.meta.url), 'utf8');

    // Bare translucent header, no Document Scanner Studio box or bottom ToolSeoSection, zero dark red
    assert.doesNotMatch(scannerSrc, /Document Scanner Studio|<ToolSeoSection|#dc2626|#b91c1c/i);
    assert.match(scannerSrc, /<h1 className="sc-title">Quick Scanner<\/h1>/);
    assert.match(scannerSrc, /className="sc-header"/);
    assert.match(scannerSrc, /className="sc-bare-back-btn"/);
    assert.match(scannerSrc, /className="sc-bare-clear-btn"/);

    // Cyan Workspace Depth UI (#22d3ee -> #06b5d4) and centered empty dropzone (no permanent 2-col empty offset)
    assert.match(scannerSrc, /linear-gradient\(135deg,\s*#22d3ee\s*0%,\s*#06b5d4\s*100%\)/);
    assert.match(scannerSrc, /className="sc-empty-wrap"/);
    assert.match(scannerSrc, /className="scanner-layout-grid has-files"/);

    // Fixed bugs: camera stream ref/cancellation, videoWidth > 0 guard, orient-before-crop parity, multi-photo input, direct blob embedding
    assert.match(scannerSrc, /cameraSessionRef\.current !== session/);
    assert.match(scannerSrc, /!video\.videoWidth \|\| !video\.videoHeight/);
    assert.match(scannerSrc, /orientedCanvas/);
    assert.match(scannerSrc, /MAX_SCAN_DIMENSION/);
    assert.match(scannerSrc, /multiple/);
    assert.match(scannerSrc, /scannedPages\[i\]\.blob\.arrayBuffer\(\)/);
    assert.doesNotMatch(scannerSrc, /atob\(base64Data\)/);

    // Horizontal @dnd-kit deck, sharp border-radius: 0 cards, P# labels, undo dock, completion handoff, responsive sidebar
    assert.match(scannerSrc, /className="sc-pages-track"/);
    assert.match(scannerSrc, /collisionDetection=\{closestCenter\}/);
    assert.match(scannerSrc, /\.sc-page-card\s*\{[\s\S]*?border-radius:\s*0;/);
    assert.match(scannerSrc, />P\{index \+ 1\}</);
    assert.match(scannerSrc, /className="sc-undo-dock"/);
    assert.match(scannerSrc, /className="sc-complete-wrap"/);
    assert.match(scannerSrc, /setHandoffFiles\(\[outFile\],\s*'scanner'\)/);
    assert.match(scannerSrc, /\.scanner-sidebar\s*\{[\s\S]*?min-width:\s*0;/);
    assert.match(scannerSrc, /@media\s*\(min-width:\s*960px\)/);
});

test('ImgCompressor uses rose Depth UI, reactive KB/MB binary search, compare cards, and completion view', async () => {
    const icSrc = await fs.readFile(new URL('../src/pages/tools/ImgCompressor.jsx', import.meta.url), 'utf8');

    assert.doesNotMatch(icSrc, /<ToolSeoSection|btn-back-compact|CustomSelect|#dc2626|#b91c1c/i);
    assert.match(icSrc, /<h1 className="ic-title">Image Size Optimizer<\/h1>/);
    assert.match(icSrc, /className="ic-header"/);
    assert.match(icSrc, /className="ic-bare-back-btn"/);
    assert.match(icSrc, /className="ic-bare-clear-btn"/);
    assert.match(icSrc, /linear-gradient\(135deg,\s*#fb7185\s*0%,\s*#f43f5e\s*100%\)/);

    // Dropzone + async canvas.toBlob + JPEG transparency fill + reactive runId guard + portal KB presets
    assert.match(icSrc, /className="ic-dropzone/);
    assert.match(icSrc, /canvas\.toBlob/);
    assert.match(icSrc, /mime === 'image\/jpeg'/);
    assert.match(icSrc, /runIdRef\.current !== currentRun/);
    assert.match(icSrc, /buildSmartSizePresets/);

    // Comparison cards, fullscreen modal, explicit optimize trigger, responsive desktop sidebar, completion screen
    assert.doesNotMatch(icSrc, /manualQuality|manualScale|Compression mode/);
    assert.match(icSrc, /handleOptimizeClick/);
    assert.match(icSrc, /ic-fullscreen-overlay/);
    assert.match(icSrc, /className=\{`ic-compare-grid/);
    assert.match(icSrc, /className="ic-complete-wrap"/);
    assert.match(icSrc, /className="ic-other-tools-grid"/);
    assert.match(icSrc, /\.imgcomp-sidebar\s*\{[\s\S]*?min-width:\s*0;/);
    assert.match(icSrc, /@media\s*\(min-width:\s*960px\)/);

    // High-precision target-size engine tests
    assert.equal(computeTargetBytes(700, 'KB'), 700 * 1024);
    assert.equal(computeTargetBytes(1.5, 'MB'), Math.round(1.5 * 1024 * 1024));

    const mockRenderJpg = async (w, h, _mime, q) => {
        const pxFactor = (w * h) / (1672 * 941);
        const qFactor = q >= 0.94 ? 0.36 + ((q - 0.94) / 0.06) * 0.64 : Math.max(0.05, q * 0.38);
        const size = Math.max(1024, Math.round(850 * 1024 * pxFactor * qFactor));
        return { size };
    };

    const hit700k = await optimizeImageToTarget({
        origWidth: 1672,
        origHeight: 941,
        targetBytes: 700 * 1024,
        format: 'image/jpeg',
        renderBlob: mockRenderJpg
    });
    assert.equal(hit700k.scale, 1);
    assert.ok(hit700k.quality > 0.94, `expected quality > 0.94, got ${hit700k.quality}`);
    assert.ok(hit700k.size <= 700 * 1024 && hit700k.size >= 680 * 1024, `expected ~700 KB, got ${hit700k.size}`);

    const hit65k = await optimizeImageToTarget({
        origWidth: 1672,
        origHeight: 941,
        targetBytes: 65 * 1024,
        format: 'image/jpeg',
        renderBlob: mockRenderJpg
    });
    assert.ok(hit65k.size <= 65 * 1024 && hit65k.size >= 60 * 1024, `expected ~65 KB, got ${hit65k.size}`);
    assert.ok(hit65k.quality >= 0.72, `expected high quality under downscale, got ${hit65k.quality}`);

    const hitPng300k = await optimizeImageToTarget({
        origWidth: 1672,
        origHeight: 941,
        targetBytes: 300 * 1024,
        format: 'image/png',
        renderBlob: async (w, h) => ({ size: Math.round(1500 * 1024 * ((w * h) / (1672 * 941))) })
    });
    assert.ok(hitPng300k.size <= 300 * 1024 && hitPng300k.size >= 285 * 1024, `expected ~300 KB PNG, got ${hitPng300k.size}`);
});

test('PdfCompressor uses Coral Depth UI, bare header, inline progress, single-row swiper, and handoff completion view', async () => {
    const pcSrc = await fs.readFile(new URL('../src/pages/tools/PdfCompressor.jsx', import.meta.url), 'utf8');

    assert.doesNotMatch(pcSrc, /<ToolSeoSection|pc-modal-overlay|#dc2626|#b91c1c/i);
    assert.match(pcSrc, /<h1 className="pc-title">PDF Size Optimizer<\/h1>/);
    assert.match(pcSrc, /className="pc-header"/);
    assert.match(pcSrc, /className="pc-bare-back-btn"/);
    assert.match(pcSrc, /className="pc-bare-clear-btn"/);
    assert.match(pcSrc, /linear-gradient\(135deg,\s*#f87171\s*0%,\s*#ef4444\s*100%\)/);

    // Non-blocking progress banner, blob/arrayBuffer pipeline, horizontal swiper, sharp cards, quick presets
    assert.match(pcSrc, /className="pc-inline-progress"/);
    assert.match(pcSrc, /canvasToJpgBlob/);
    assert.match(pcSrc, /blob\.arrayBuffer\(\)/);
    assert.match(pcSrc, /className="pc-pages-track"/);
    assert.match(pcSrc, /flex-wrap:\s*nowrap/);
    assert.match(pcSrc, /\.pc-deck-sheet\s*\{[\s\S]*?border-radius:\s*0;/);
    assert.match(pcSrc, /buildSmartSizePresets/);

    // Smart target suggestions strictly stay below uploaded file size across small & large files
    const presets27k = buildSmartSizePresets(27 * 1024);
    assert.equal(presets27k.length, 4);
    for (const p of presets27k) {
        const bytes = Number(p.val) * (p.unit === 'KB' ? 1024 : 1024 * 1024);
        assert.ok(bytes < 27 * 1024, `Expected ${p.label} < 27 KB`);
    }

    const presets500k = buildSmartSizePresets(500 * 1024);
    assert.ok(presets500k.length >= 3);
    for (const p of presets500k) {
        const bytes = Number(p.val) * (p.unit === 'KB' ? 1024 : 1024 * 1024);
        assert.ok(bytes < 500 * 1024, `Expected ${p.label} < 500 KB`);
    }

    const presets12m = buildSmartSizePresets(12 * 1024 * 1024);
    assert.ok(presets12m.some((p) => p.unit === 'MB'));
    for (const p of presets12m) {
        const bytes = Number(p.val) * (p.unit === 'KB' ? 1024 : 1024 * 1024);
        assert.ok(bytes < 12 * 1024 * 1024, `Expected ${p.label} < 12 MB`);
    }

    // Post-download completion + Other Tools handoff + responsive desktop export sidebar
    assert.match(pcSrc, /className="pc-complete-wrap"/);
    assert.match(pcSrc, /className="pc-other-tools-grid"/);
    assert.match(pcSrc, /setHandoffFiles\(\[outFile\],\s*'pdf-compressor'\)/);
    assert.match(pcSrc, /consumeHandoffFiles\(\)/);
    assert.match(pcSrc, /\.pdfcomp-sidebar\s*\{[\s\S]*?min-width:\s*0;/);
    assert.match(pcSrc, /@media\s*\(min-width:\s*960px\)/);
});

test('PdfWatermark uses Violet Depth UI, bare header, cached PDF.js preview, single-row files, and handoff completion view', async () => {
    const wmSrc = await fs.readFile(new URL('../src/pages/tools/PdfWatermark.jsx', import.meta.url), 'utf8');

    assert.doesNotMatch(wmSrc, /<ToolSeoSection|wm-modal-overlay|SmoothSelect|#dc2626|#b91c1c/i);
    assert.match(wmSrc, /<h1 className="wm-title">PDF Watermark<\/h1>/);
    assert.match(wmSrc, /className="wm-header"/);
    assert.match(wmSrc, /className="wm-bare-back-btn"/);
    assert.match(wmSrc, /className="wm-bare-clear-btn"/);
    assert.match(wmSrc, /linear-gradient\(135deg,\s*#a78bfa\s*0%,\s*#8b5cf6\s*100%\)/);

    // Cached PDF.js doc proxy, horizontal single-row files strip, sharp cards, inline progress
    assert.match(wmSrc, /pdfDocCacheRef/);
    assert.match(wmSrc, /className="wm-files-track"/);
    assert.match(wmSrc, /flex-wrap:\s*nowrap/);
    assert.match(wmSrc, /\.wm-file-card\s*\{[\s\S]*?border-radius:\s*0;/);
    assert.match(wmSrc, /\.wm-preview-page\s*\{[\s\S]*?border-radius:\s*0;/);
    assert.match(wmSrc, /className="wm-inline-progress"/);

    // Post-download completion + Other Tools handoff + responsive desktop sidebar
    assert.match(wmSrc, /className="wm-complete-wrap"/);
    assert.match(wmSrc, /className="wm-other-tools-grid"/);
    assert.match(wmSrc, /setHandoffFiles\(completeResult\.outFiles,\s*'pdf-watermark'\)/);
    assert.match(wmSrc, /consumeHandoffFiles\(\)/);
    assert.match(wmSrc, /\.pdfwm-sidebar\s*\{[\s\S]*?min-width:\s*0;/);
    assert.match(wmSrc, /@media\s*\(min-width:\s*960px\)/);
});

test('PdfProtect uses Indigo Depth UI, bare header, inline progress, single-row files, password strength, and handoff completion', async () => {
    const ppSrc = await fs.readFile(new URL('../src/pages/tools/PdfProtect.jsx', import.meta.url), 'utf8');

    assert.doesNotMatch(ppSrc, /<ToolSeoSection|pp-modal-overlay|SmoothSelect|#dc2626|#b91c1c/i);
    assert.match(ppSrc, /<h1 className="pp-title">Protect PDF<\/h1>/);
    assert.match(ppSrc, /className="pp-header"/);
    assert.match(ppSrc, /className="pp-bare-back-btn"/);
    assert.match(ppSrc, /className="pp-bare-clear-btn"/);
    assert.match(ppSrc, /linear-gradient\(135deg,\s*#818cf8\s*0%,\s*#6366f1\s*100%\)/);

    // Already-encrypted check, password strength meter, horizontal files strip, inline progress
    assert.match(ppSrc, /pdfDoc\.isEncrypted/);
    assert.match(ppSrc, /getPasswordStrength/);
    assert.match(ppSrc, /className="pp-files-track"/);
    assert.match(ppSrc, /flex-wrap:\s*nowrap/);
    assert.match(ppSrc, /\.pp-file-card\s*\{[\s\S]*?border-radius:\s*0;/);
    assert.match(ppSrc, /className="pp-inline-progress"/);

    // Post-download completion + Other Tools handoff + responsive desktop sidebar + safe encryption
    assert.match(ppSrc, /encryptPdfSafe/);
    assert.match(ppSrc, /className="pp-complete-wrap"/);
    assert.match(ppSrc, /className="pp-other-tools-grid"/);
    assert.match(ppSrc, /setHandoffFiles\(completeResult\.outFiles,\s*'pdf-protect'\)/);
    assert.match(ppSrc, /consumeHandoffFiles\(\)/);
    assert.match(ppSrc, /\.pdfprotect-sidebar\s*\{[\s\S]*?min-width:\s*0;/);
    assert.match(ppSrc, /@media\s*\(min-width:\s*960px\)/);

    // Safe encryption roundtrip with PDFString dictionaries (like CIDSystemInfo / links / Info / AcroForm)
    const sampleDoc = await PDFDocument.create();
    sampleDoc.setTitle('Notes (Unit 1) \\ Summary');
    sampleDoc.setAuthor('Student Author');
    const p1 = sampleDoc.addPage([420, 420]);
    p1.drawText('Protected Content Verified', { x: 40, y: 220, size: 18, color: rgb(0, 0, 0) });
    sampleDoc.getForm().createTextField('student_name');
    p1.node.set(
        PDFName.of('CIDSystemInfo'),
        sampleDoc.context.obj({
            Registry: PDFString.of('Adobe'),
            Ordering: PDFString.of('Identity'),
            Supplement: 0
        })
    );
    const sampleBytes = await sampleDoc.save({ useObjectStreams: true });

    // Safe encryption roundtrip across RC4, AES-128, and AES-256 with literal strings & AcroForm
    assert.match(ppSrc, /useState\('RC4'\)/);
    for (const algo of ['RC4', 'AES-128', 'AES-256']) {
        for (let trial = 0; trial < 2; trial++) {
            const encrypted = await encryptPdfSafe(sampleBytes, 'pass123', { algorithm: algo, allowPrinting: false });
            await assert.rejects(() => pdfjsLib.getDocument({ data: encrypted.slice(), password: 'wrong' }).promise);

            const loaded = await pdfjsLib.getDocument({ data: encrypted.slice(), password: 'pass123' }).promise;
            assert.equal(loaded.numPages, 1);
            const page = await loaded.getPage(1);
            const tc = await page.getTextContent();
            const extracted = tc.items.map((item) => item.str).join(' ');
            assert.match(extracted, /Protected Content Verified/);

            if (algo !== 'AES-128') {
                const decrypted = await decryptPDF(encrypted.slice(), 'pass123');
                assert.ok(decrypted.length > 500);
            }
        }
    }
});

test('PdfUnlock uses Rose Depth UI, bare header, inline progress, auto-clear restrictions, crisp cards, and handoff completion', async () => {
    const puSrc = await fs.readFile(new URL('../src/pages/tools/PdfUnlock.jsx', import.meta.url), 'utf8');

    assert.doesNotMatch(puSrc, /<ToolSeoSection|pu-modal-overlay|#dc2626|#b91c1c/i);
    assert.match(puSrc, /<h1 className="pu-title">Unlock PDF<\/h1>/);
    assert.match(puSrc, /className="pu-header"/);
    assert.match(puSrc, /className="pu-bare-back-btn"/);
    assert.match(puSrc, /className="pu-bare-clear-btn"/);
    assert.match(puSrc, /linear-gradient\(135deg,\s*#fb7185\s*0%,\s*#f43f5e\s*100%\)/);

    // Owner-restriction auto-clear, per-file verifying spinner, sharp cards, inline progress
    assert.match(puSrc, /decryptPDF\(uint8Array,\s*''\)/);
    assert.match(puSrc, /restrictionsAutoCleared/);
    assert.match(puSrc, /verifyingIds/);
    assert.match(puSrc, /\.pu-file-card\s*\{[\s\S]*?border-radius:\s*0;/);
    assert.match(puSrc, /className="pu-inline-progress"/);

    // Post-download completion + Other Tools handoff + responsive desktop sidebar
    assert.match(puSrc, /className="pu-complete-wrap"/);
    assert.match(puSrc, /className="pu-other-tools-grid"/);
    assert.match(puSrc, /setHandoffFiles\(completeResult\.outFiles,\s*'pdf-unlock'\)/);
    assert.match(puSrc, /consumeHandoffFiles\(\)/);
    assert.match(puSrc, /\.pdfunlock-sidebar\s*\{[\s\S]*?min-width:\s*0;/);
    assert.match(puSrc, /@media\s*\(min-width:\s*960px\)/);
});

test('Upload publishing and published success pages render clean depth UI without header button clipping', async () => {
    const uploadSrc = await fs.readFile(new URL('../src/pages/Upload.jsx', import.meta.url), 'utf8');

    // Placeholder styling on form inputs stays compact and faded
    assert.match(uploadSrc, /\.upload-3d-input::placeholder,\s*\.upload-3d-textarea::placeholder/);

    // Modern Publishing & Published showcase states
    assert.match(uploadSrc, /className="upload-state-card"/);
    assert.match(uploadSrc, /className="upload-state-well"/);
    assert.match(uploadSrc, /className="upload-stage-row"/);
    assert.match(uploadSrc, /className="upload-state-actions"/);
    assert.match(uploadSrc, /<span>View Note<\/span>/);
    assert.match(uploadSrc, /<span>Upload Another<\/span>/);

    // Avoids dual mismatched percentages and old disabled "Published" top button
    assert.doesNotMatch(uploadSrc, /Uploading PDF document \(\$\{percent\}%\)/);
    assert.doesNotMatch(uploadSrc, /<span className="upload-header-publish-text">Published<\/span>/);
});

test('All workspace tool upload containers center vertically on all devices without shrinking width', async () => {
    const tools = [
        ['../src/pages/tools/PdfProtect.jsx', 'pdf-protect-container', 'pp'],
        ['../src/pages/tools/PdfUnlock.jsx', 'pdf-unlock-container', 'pu'],
        ['../src/pages/tools/PdfMerge.jsx', 'pdf-merge-container', 'pm'],
        ['../src/pages/tools/PdfSplit.jsx', 'pdf-split-container', 'ps'],
        ['../src/pages/tools/PdfRearrange.jsx', 'pdf-rearrange-container', 'pr'],
        ['../src/pages/tools/PdfToImg.jsx', 'pdf-to-img-container', 'pi'],
        ['../src/pages/tools/ImgToPdf.jsx', 'img-to-pdf-container', 'itp'],
        ['../src/pages/tools/MicroPdf.jsx', 'micro-pdf-container', 'mp'],
        ['../src/pages/tools/ImgCompressor.jsx', 'img-compressor-container', 'ic'],
        ['../src/pages/tools/PdfCompressor.jsx', 'pdf-compressor-container', 'pc'],
        ['../src/pages/tools/PdfWatermark.jsx', 'pdf-watermark-container', 'wm'],
        ['../src/pages/tools/Scanner.jsx', 'scanner-container', 'sc'],
        ['../src/pages/tools/PdfCrop.jsx', 'pdf-crop-container', 'pcr']
    ];

    for (const [file, containerCls, prefix] of tools) {
        const src = await fs.readFile(new URL(file, import.meta.url), 'utf8');
        assert.match(src, new RegExp(`\\.${containerCls}\\s*\\{[\\s\\S]*?min-height:\\s*100svh;[\\s\\S]*?display:\\s*flex;[\\s\\S]*?flex-direction:\\s*column;`));
        assert.match(src, new RegExp(`\\.${prefix}-empty-wrap\\s*\\{[\\s\\S]*?width:\\s*100%;[\\s\\S]*?margin:\\s*auto;`));
        assert.match(src, new RegExp(`\\.${prefix}-complete-wrap\\s*\\{[\\s\\S]*?width:\\s*100%;`));
    }

    const viewerSrc = await fs.readFile(new URL('../src/pages/tools/PdfViewer.jsx', import.meta.url), 'utf8');
    assert.match(viewerSrc, /\.pv-dropzone-wrap\s*\{[\s\S]*?justify-content:\s*safe center;/);
});

test('PdfViewer uses Indigo Depth UI, bare header, vertically centered hero dropzone, annotation fast-drag fix, and zero dark red', async () => {
    const viewerSrc = await fs.readFile(new URL('../src/pages/tools/PdfViewer.jsx', import.meta.url), 'utf8');

    assert.doesNotMatch(viewerSrc, /<ToolSeoSection|#dc2626|#b91c1c/i);
    assert.match(viewerSrc, /linear-gradient\(135deg,\s*#6366f1\s*0%,\s*#4f46e5\s*100%\)/);
    assert.match(viewerSrc, /pv-header--bare/);
    assert.match(viewerSrc, /className="pv-bare-back-btn"/);
    assert.match(viewerSrc, /className="pv-bare-clear-btn"/);
    assert.match(viewerSrc, /className="pv-hero-emblem"/);
    assert.match(viewerSrc, /className="pv-capabilities"/);
    assert.match(viewerSrc, /className="pv-loading-card"/);
    assert.match(viewerSrc, /\.pv-dropzone-wrap\s*\{[\s\S]*?max-width:\s*680px;[\s\S]*?margin:\s*auto;/);
    assert.match(viewerSrc, /\.pv-cap-text p\s*\{\s*display:\s*none;\s*\}/);

    // Bug fixes: fast-drag rect coordinates stored in drawStateRef, Close/Clear handler, print annotated PDF, pinch attribute preserved
    assert.match(viewerSrc, /drawStateRef\.current\s*=\s*\{\s*kind:\s*'rect',\s*x1:\s*nx,\s*y1:\s*ny,\s*x2:\s*nx,\s*y2:\s*ny\s*\}/);
    assert.match(viewerSrc, /const handleCloseDocument = useCallback/);
    assert.match(viewerSrc, /buildAnnotatedExportFile\(\)\) \|\| file/);
    assert.match(viewerSrc, /id="pv-main-stage"[\s\S]*?data-allow-pinch="true"/);

    // Performance & rearranged reader studio UI: prioritized thumb queue, offscreen canvas blit, floating reader/annot docks
    assert.match(viewerSrc, /const enqueueThumbRender =/);
    assert.match(viewerSrc, /className="pv-thumb-skeleton"/);
    assert.match(viewerSrc, /className="pv-page-loading"/);
    assert.match(viewerSrc, /className="pv-header-cluster"/);
    assert.match(viewerSrc, /className="pv-stage-col"/);
    assert.match(viewerSrc, /className="pv-reader-dock"/);
    assert.match(viewerSrc, /pv-floating-dock-top/);

    // Mobile responsive layout: single-line doc meta, constrained thumbnail frames, drawer backdrop, and root-level bottom sheets
    assert.match(viewerSrc, /\.pv-doc-sub\s*\{[\s\S]*?white-space:\s*nowrap;/);
    assert.match(viewerSrc, /\.pv-thumb-frame\s*\{[\s\S]*?width:\s*122px;[\s\S]*?max-width:\s*100%;/);
    assert.match(viewerSrc, /\.pv-thumb-canvas\s*\{[\s\S]*?max-width:\s*100%;/);
    assert.match(viewerSrc, /className="pv-sidebar-backdrop"/);
    assert.match(viewerSrc, /className="pv-mobile-actions-grid"/);
});

test('Scanner live cam auto-fits document size with edge detection, aspect framing, and uncropped video viewport', async () => {
    // 1. A4 aspect fit inside 16:9 landscape webcam trims sides cleanly without chopping height
    const a4Webcam = computeAspectFitCrop(1280, 720, 'a4', 'portrait');
    assert.ok(a4Webcam.cropLeft >= 25 && a4Webcam.cropLeft <= 36);
    assert.equal(a4Webcam.cropLeft, a4Webcam.cropRight);
    assert.equal(a4Webcam.cropTop, 3);
    assert.equal(a4Webcam.cropBottom, 3);

    assert.deepEqual(computeAspectFitCrop(1280, 720, 'full', 'portrait'), {
        cropTop: 0, cropBottom: 0, cropLeft: 0, cropRight: 0
    });

    // 2. object-fit: contain video box mapping keeps live guide corners aligned to video pixels
    assert.deepEqual(computeRenderedVideoBox(600, 400, 1280, 720), {
        left: 0, top: 31, width: 600, height: 338
    });
    assert.deepEqual(computeRenderedVideoBox(600, 400, 720, 1280), {
        left: 188, top: 0, width: 225, height: 400
    });

    // 3. Real pixel edge detection isolates bright document sheet on dark desk & rejects flat walls
    const w = 120;
    const h = 100;
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const idx = (y * w + x) * 4;
            const onPaper = x >= 18 && x < 102 && y >= 12 && y < 88;
            const lum = onPaper ? 240 : 35;
            rgba[idx] = lum;
            rgba[idx + 1] = lum;
            rgba[idx + 2] = lum;
            rgba[idx + 3] = 255;
        }
    }
    const bounds = detectDocumentBounds(rgba, w, h);
    assert.equal(bounds.detected, true);
    assert.ok(bounds.cropLeft >= 12 && bounds.cropLeft <= 18);
    assert.ok(bounds.cropRight >= 12 && bounds.cropRight <= 18);
    assert.ok(bounds.cropTop >= 9 && bounds.cropTop <= 15);
    assert.ok(bounds.cropBottom >= 9 && bounds.cropBottom <= 15);

    const flatWall = new Uint8ClampedArray(w * h * 4).fill(180);
    assert.equal(detectDocumentBounds(flatWall, w, h).detected, false);

    // 4. Temporal smoothing & capture preset blending
    const smoothed = smoothDocumentBounds(
        { detected: true, cropTop: 10, cropBottom: 10, cropLeft: 10, cropRight: 10, confidence: 0.9 },
        bounds,
        0.5
    );
    assert.equal(smoothed.detected, true);
    assert.ok(smoothed.maxDelta >= 0);

    const resolvedA4 = resolveCaptureAutoFitCrop({
        frameWidth: 1280,
        frameHeight: 720,
        presetId: 'a4',
        orientation: 'portrait',
        detectedBounds: bounds,
        autoFitEnabled: true
    });
    assert.ok(resolvedA4.cropLeft >= a4Webcam.cropLeft);

    // 5. Tilted trapezoid perspective detection & real bilinear homography deskew warp
    const tW = 160;
    const tH = 120;
    const trapRgba = new Uint8ClampedArray(tW * tH * 4);
    for (let y = 0; y < tH; y++) {
        for (let x = 0; x < tW; x++) {
            const idx = (y * tW + x) * 4;
            const yRatio = (y - 14) / (104 - 14);
            const leftEdge = 40 - 22 * yRatio;
            const rightEdge = 120 + 22 * yRatio;
            const onSkewedPaper = y >= 14 && y <= 104 && x >= leftEdge && x <= rightEdge;
            const lum = onSkewedPaper ? 245 : 30;
            trapRgba[idx] = lum;
            trapRgba[idx + 1] = lum;
            trapRgba[idx + 2] = lum;
            trapRgba[idx + 3] = 255;
        }
    }
    const skewDetect = detectDocumentQuad(trapRgba, tW, tH);
    assert.equal(skewDetect.detected, true);
    assert.equal(hasPerspectiveSkew(skewDetect.quad), true);
    // Top edge narrower than bottom edge -> bl.x noticeably left of tl.x, br.x right of tr.x
    assert.ok(skewDetect.quad.tl.x > skewDetect.quad.bl.x + 8);
    assert.ok(skewDetect.quad.br.x > skewDetect.quad.tr.x + 8);

    const smoothSkew = smoothDocumentQuad(skewDetect, skewDetect, 0.4);
    assert.equal(smoothSkew.detected, true);
    assert.equal(smoothSkew.maxDelta, 0);

    // Deskew warped pixels fill output corners cleanly with white paper (dark desk stripped)
    const rectified = warpRgbaPerspective(trapRgba, tW, tH, skewDetect.quad);
    assert.ok(rectified.width >= 60 && rectified.height >= 60);
    const centerIdx = ((Math.floor(rectified.height / 2) * rectified.width) + Math.floor(rectified.width / 2)) * 4;
    const topLeftInnerIdx = (4 * rectified.width + 4) * 4;
    assert.ok(rectified.data[centerIdx] > 200);
    assert.ok(rectified.data[topLeftInnerIdx] > 180);

    // 6. Scanner component integrates uncropped contain viewport, live SVG perspective polygon, draggable handles & homography warp
    const scannerSrc = await fs.readFile(new URL('../src/pages/tools/Scanner.jsx', import.meta.url), 'utf8');
    assert.match(scannerSrc, /\.sc-video-viewport\s*\{[\s\S]*?object-fit:\s*contain;/);
    assert.match(scannerSrc, /className="sc-video-stage"/);
    assert.match(scannerSrc, /className="sc-quad-poly"/);
    assert.match(scannerSrc, /className=\{`sc-quad-handle/);
    assert.match(scannerSrc, /warpCanvasByQuad/);
    assert.match(scannerSrc, /className="sc-cam-fit-bar/);
    assert.match(scannerSrc, /Auto-Fit &amp; Deskew/);
    assert.match(scannerSrc, /DOC_SIZE_PRESETS/);
});

test('Scanner upgrades detect off-center colored books, flatten lighting, and wire OCR & multi-page scanning', async () => {
    // 1. Off-center colored book cover resting on light beige tiled floor (models real-world fail case)
    const w = 160;
    const h = 180;
    const offCenterRgba = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const idx = (y * w + x) * 4;
            const topY = 84 + Math.round((x - 18) * 0.04); // slightly tilted top edge near 47% height
            const rightX = 112 - Math.round((y - 84) * 0.04);
            const onBook = y >= topY && y <= 168 && x >= 16 && x <= rightX;
            if (onBook) {
                // Top half of cover pink, bottom half printed light-silver/white
                if (y < 126) {
                    offCenterRgba[idx] = 232;
                    offCenterRgba[idx + 1] = 74;
                    offCenterRgba[idx + 2] = 148;
                } else {
                    offCenterRgba[idx] = 236;
                    offCenterRgba[idx + 1] = 238;
                    offCenterRgba[idx + 2] = 242;
                }
            } else {
                // Warm beige floor tile
                offCenterRgba[idx] = 212;
                offCenterRgba[idx + 1] = 196;
                offCenterRgba[idx + 2] = 180;
            }
            offCenterRgba[idx + 3] = 255;
        }
    }

    const bookDetect = detectDocumentQuad(offCenterRgba, w, h);
    assert.equal(bookDetect.detected, true);
    // Top edge should drop well below top beige floor (40%+ instead of full-frame 0%)
    assert.ok(bookDetect.quad.tl.y > 35 && bookDetect.quad.tl.y < 60, `Expected tl.y ~47%, got ${bookDetect.quad.tl.y}`);
    assert.ok(bookDetect.quad.tr.x > 55 && bookDetect.quad.tr.x < 85, `Expected tr.x ~70%, got ${bookDetect.quad.tr.x}`);

    // 1b. Cluttered laptop keyboard + black bezel + wood table + dark fabric background (models media_1797317030800_36b75094.jpg)
    const cw = 160;
    const ch = 220;
    const clutteredRgba = new Uint8ClampedArray(cw * ch * 4);
    for (let y = 0; y < ch; y++) {
        for (let x = 0; x < cw; x++) {
            const idx = (y * cw + x) * 4;
            // Background layers behind the tilted notebook
            if (y < 14) {
                // Dark laptop screen bezel
                clutteredRgba[idx] = 20; clutteredRgba[idx + 1] = 22; clutteredRgba[idx + 2] = 26;
            } else if (y < 98) {
                // Silver laptop deck with grid of white keycaps and dark gaps
                const isKeyGap = (x % 14 < 2) || (y % 12 < 2);
                const lum = isKeyGap ? 45 : 214;
                clutteredRgba[idx] = lum; clutteredRgba[idx + 1] = lum; clutteredRgba[idx + 2] = lum + 4;
            } else if (x < 92) {
                // Brown wooden desk + red cord on lower left
                const onWire = Math.abs((y - 165) - (x - 40) * 0.25) < 2;
                clutteredRgba[idx] = onWire ? 210 : 122;
                clutteredRgba[idx + 1] = onWire ? 48 : 72;
                clutteredRgba[idx + 2] = onWire ? 52 : 54;
            } else {
                // Black fabric on lower right
                clutteredRgba[idx] = 18; clutteredRgba[idx + 1] = 18; clutteredRgba[idx + 2] = 22;
            }

            // Tilted pink + white notebook resting over the laptop/desk (~x=22%..82% at top -> 14%..88% at bottom, y=8%..72%)
            const yProgress = (y - 18) / (158 - 18);
            const bookTop = 18 + Math.round((x - 36) * 0.03);
            const bookBot = 158 + Math.round((x - 24) * 0.02);
            const bookLeft = Math.round(36 - yProgress * 12);
            const bookRight = Math.round(130 + yProgress * 6);
            if (y >= bookTop && y <= bookBot && x >= bookLeft && x <= bookRight) {
                // Drop shadow border ring right at perimeter
                if (y < bookTop + 42 || y > bookBot - 14) {
                    clutteredRgba[idx] = 232; clutteredRgba[idx + 1] = 74; clutteredRgba[idx + 2] = 148;
                } else {
                    clutteredRgba[idx] = 248; clutteredRgba[idx + 1] = 248; clutteredRgba[idx + 2] = 250;
                }
            }
            clutteredRgba[idx + 3] = 255;
        }
    }

    const clutteredDetect = detectDocumentQuad(clutteredRgba, cw, ch);
    assert.equal(clutteredDetect.detected, true);
    assert.ok(clutteredDetect.quad.tl.x > 14 && clutteredDetect.quad.tl.x < 30, `Expected cluttered tl.x ~22%, got ${clutteredDetect.quad.tl.x}`);
    assert.ok(clutteredDetect.quad.tr.x > 72 && clutteredDetect.quad.tr.x < 90, `Expected cluttered tr.x ~81%, got ${clutteredDetect.quad.tr.x}`);
    assert.ok(clutteredDetect.quad.bl.y > 64 && clutteredDetect.quad.bl.y < 82, `Expected cluttered bl.y ~72%, got ${clutteredDetect.quad.bl.y}`);
    assert.ok(clutteredDetect.quad.tl.y > 4 && clutteredDetect.quad.tl.y < 16, `Expected cluttered tl.y ~8%, got ${clutteredDetect.quad.tl.y}`);

    // 2. Adaptive flat-field illumination leveling & Bradley B&W crisp thresholding on uneven shadowed paper
    const sw = 80;
    const sh = 60;
    const shadedPaper = new Uint8ClampedArray(sw * sh * 4);
    for (let y = 0; y < sh; y++) {
        for (let x = 0; x < sw; x++) {
            const idx = (y * sw + x) * 4;
            // Smooth shadow gradient across paper: 120 on left -> 240 on right
            const bgLum = Math.round(120 + (x / (sw - 1)) * 120);
            const isInk = y >= 25 && y <= 34 && x >= 12 && x <= 18;
            const lum = isInk ? 35 : bgLum;
            shadedPaper[idx] = lum;
            shadedPaper[idx + 1] = lum;
            shadedPaper[idx + 2] = lum;
            shadedPaper[idx + 3] = 255;
        }
    }

    const magicBuf = new Uint8ClampedArray(shadedPaper);
    enhanceScannedRgba(magicBuf, sw, sh, { filter: 'magic', brightness: 100, contrast: 105 });
    const leftShadowBg = magicBuf[(30 * sw + 6) * 4];
    const leftShadowInk = magicBuf[(30 * sw + 15) * 4];
    assert.ok(leftShadowBg > 205, `Expected shadow background lifted white, got ${leftShadowBg}`);
    assert.ok(leftShadowInk < 120, `Expected dark ink preserved, got ${leftShadowInk}`);

    const bwBuf = new Uint8ClampedArray(shadedPaper);
    enhanceScannedRgba(bwBuf, sw, sh, { filter: 'monochrome', brightness: 100, contrast: 100 });
    assert.equal(bwBuf[(30 * sw + 6) * 4], 255);
    assert.equal(bwBuf[(30 * sw + 15) * 4], 0);

    // 3. OCR helper normalization & multi-page combination
    assert.equal(normalizeOcrText('  Hello   world  \n\n\n\nNext line  '), 'Hello world\n\nNext line');
    const combined = combineDeckOcrText([
        { ocrText: 'Page one heading' },
        { ocrText: '' },
        { ocrText: 'Page three body' }
    ]);
    assert.match(combined, /--- Page 1 ---\nPage one heading/);
    assert.match(combined, /--- Page 3 ---\nPage three body/);

    // 4. Lazy OCR import & full Scanner integration checks
    assert.equal(SCAN_PROFILES.length, 4);
    const ocrSrc = await fs.readFile(new URL('../src/utils/scannerOcr.js', import.meta.url), 'utf8');
    assert.match(ocrSrc, /await import\('tesseract\.js'\)/);

    const scannerSrc = await fs.readFile(new URL('../src/pages/tools/Scanner.jsx', import.meta.url), 'utf8');
    assert.match(scannerSrc, /SCAN_PROFILES/);
    assert.match(scannerSrc, /enhanceScannedRgba/);
    assert.match(scannerSrc, /batchMode/);
    assert.match(scannerSrc, /recognizePagesOcr/);
    assert.match(scannerSrc, /StandardFonts\.Helvetica/);
    assert.match(scannerSrc, /Extract Text \(OCR\)/);

    // 5. Fullscreen live cam, 60fps smooth rAF corner tracking, grace-frame smoothing & no crop range sliders
    assert.match(scannerSrc, /className="sc-camera-fullscreen"/);
    assert.match(scannerSrc, /requestAnimationFrame\(stepFrame\)/);
    assert.doesNotMatch(scannerSrc, /key:\s*'cropTop'/);

    const lockedPrev = {
        detected: true,
        confidence: 0.9,
        quad: { tl: { x: 20, y: 20 }, tr: { x: 80, y: 20 }, br: { x: 82, y: 82 }, bl: { x: 18, y: 82 } },
        skewAngleDeg: 0
    };
    const heldDuringTransientMiss = smoothDocumentQuad(lockedPrev, { detected: false }, 0.38, 3);
    assert.equal(heldDuringTransientMiss.detected, true);
    assert.equal(heldDuringTransientMiss.missCount, 1);

    // 6. Fast live capture sound, shutter flash & flex non-overlapping fullscreen controls
    assert.match(scannerSrc, /LIVE_CAPTURE_MAX_DIM/);
    assert.match(scannerSrc, /playCameraShutterSound\(\)/);
    assert.match(scannerSrc, /sc-shutter-flash/);
    assert.match(scannerSrc, /enhanceCanvasPixels/);

    // 7. Full-width Adjust Scan studio layout + persistent data-URL & blob self-healing preview
    assert.match(scannerSrc, /\.sc-editor-wrap\s*\{\s*width:\s*100%;\s*max-width:\s*100%;/);
    assert.match(scannerSrc, /canvasToPreviewDataUrl/);
    assert.match(scannerSrc, /cloneToStableBlob/);
    assert.match(scannerSrc, /onError=\{handleEditorPreviewError\}/);
    assert.match(scannerSrc, /computeDetectionDims/);

    // 8. Full-bleed banner with interior text ribbon should NOT collapse to a skinny center ribbon
    const bw = 240;
    const bh = 90;
    const bannerRgba = new Uint8ClampedArray(bw * bh * 4);
    for (let y = 0; y < bh; y++) {
        for (let x = 0; x < bw; x++) {
            const idx = (y * bw + x) * 4;
            bannerRgba[idx] = 162; bannerRgba[idx + 1] = 160; bannerRgba[idx + 2] = 172;
            // Central light angled ribbon across y=32%..56%, x=12%..56% with interior word gaps
            if (y >= 30 && y <= 50 && x >= 30 && x <= 135) {
                bannerRgba[idx] = 245; bannerRgba[idx + 1] = 245; bannerRgba[idx + 2] = 248;
            }
            bannerRgba[idx + 3] = 255;
        }
    }
    const bannerDetect = detectDocumentQuad(bannerRgba, bw, bh);
    assert.equal(bannerDetect.detected, false);

    let oscStarts = 0;
    const mockWin = {
        AudioContext: class MockAudioContext {
            constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {}; }
            createOscillator() {
                return {
                    type: 'triangle',
                    frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
                    connect() {},
                    start() { oscStarts++; },
                    stop() {}
                };
            }
            createGain() {
                return {
                    gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} },
                    connect() {}
                };
            }
        }
    };
    const playedShutter = playCameraShutterSound({ win: mockWin, storage: { getItem: () => 'on' } });
    assert.equal(playedShutter, true);
    assert.equal(oscStarts, 2);

    // 9. High-quality hardware camera capture (4K ideal constraints, ImageCapture still API, high-quality JPEG)
    assert.match(scannerSrc, /ideal:\s*3840/);
    assert.match(scannerSrc, /RAW_CAPTURE_SOURCE_DIM\s*=\s*3000/);
    assert.match(scannerSrc, /LIVE_CAPTURE_MAX_DIM\s*=\s*2400/);
    assert.match(scannerSrc, /capturer\.takePhoto\(\)/);
    assert.match(scannerSrc, /canvasToJpgBlob\(outputCanvas,\s*0\.96\)/);
});

test('Crop PDF detects white-margin and dark-border boundaries, computes rotated CropBox coords, and wires workspace routes', async () => {
    // 1. Typeset white PDF page with generous empty margins around central dark text block
    const w = 120;
    const h = 160;
    const whitePage = new Uint8ClampedArray(w * h * 4).fill(255);
    for (let y = 32; y <= 120; y++) {
        for (let x = 24; x <= 96; x++) {
            const idx = (y * w + x) * 4;
            if ((y % 8 < 3) && (x % 6 < 4)) {
                whitePage[idx] = 28; whitePage[idx + 1] = 32; whitePage[idx + 2] = 40;
            }
        }
    }
    const contentBounds = detectPdfPageContentBounds(whitePage, w, h, { paddingPct: 1.5 });
    assert.equal(contentBounds.detected, true);
    assert.ok(contentBounds.x >= 16 && contentBounds.x <= 22, `Expected x ~18.5%, got ${contentBounds.x}`);
    assert.ok(contentBounds.y >= 16 && contentBounds.y <= 22, `Expected y ~18.5%, got ${contentBounds.y}`);
    assert.ok(contentBounds.w >= 56 && contentBounds.w <= 68, `Expected w ~62%, got ${contentBounds.w}`);
    assert.ok(contentBounds.h >= 50 && contentBounds.h <= 62, `Expected h ~56%, got ${contentBounds.h}`);

    // 2. Scanned PDF page with dark scanner margins outside the white paper + ink inside
    const scannedPage = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const idx = (y * w + x) * 4;
            const onPaper = y >= 18 && y <= 140 && x >= 14 && x <= 106;
            const onText = y >= 40 && y <= 110 && x >= 28 && x <= 92 && (y % 7 < 3);
            const lum = !onPaper ? 22 : onText ? 30 : 250;
            scannedPage[idx] = lum; scannedPage[idx + 1] = lum; scannedPage[idx + 2] = lum; scannedPage[idx + 3] = 255;
        }
    }
    const scanBounds = detectPdfPageContentBounds(scannedPage, w, h, { paddingPct: 1.5 });
    assert.equal(scanBounds.detected, true);
    assert.ok(scanBounds.x >= 18 && scanBounds.x <= 26, `Expected x stripped dark border -> content ~22%, got ${scanBounds.x}`);
    assert.ok(scanBounds.w >= 48 && scanBounds.w <= 62, `Expected w ~56%, got ${scanBounds.w}`);

    // 3. Completely blank white page returns detected: false (no false crop)
    const blankPage = new Uint8ClampedArray(w * h * 4).fill(255);
    assert.equal(detectPdfPageContentBounds(blankPage, w, h).detected, false);

    // 4. Rotation-aware PDF CropBox calculation (0 & 90 deg + non-zero viewBox origin)
    const box0 = computePdfCropBoxRect({ x: 10, y: 20, width: 600, height: 800 }, 0, { x: 10, y: 25, w: 80, h: 50 });
    assert.deepEqual(box0, { x: 70, y: 220, width: 480, height: 400 });

    const box90 = computePdfCropBoxRect({ x: 0, y: 0, width: 600, height: 800 }, 90, { x: 10, y: 20, w: 80, h: 60 });
    assert.deepEqual(box90, { x: 120, y: 80, width: 360, height: 640 });

    assert.equal(buildCroppedOutputFilename('lecture_notes.pdf'), 'lecture_notes_cropped.pdf');

    // 5. Crop PDF page, routing, Workspace card, and handoff chain wiring
    const cropSrc = await fs.readFile(new URL('../src/pages/tools/PdfCrop.jsx', import.meta.url), 'utf8');
    const appSrc = await fs.readFile(new URL('../src/App.jsx', import.meta.url), 'utf8');
    const loaderSrc = await fs.readFile(new URL('../src/routes/routeLoaders.js', import.meta.url), 'utf8');
    const workspaceSrc = await fs.readFile(new URL('../src/pages/Workspace.jsx', import.meta.url), 'utf8');
    const handoffSrc = await fs.readFile(new URL('../src/services/toolHandoffStore.js', import.meta.url), 'utf8');

    assert.match(cropSrc, /detectPdfPageContentBounds/);
    assert.match(cropSrc, /setCropBox/);
    assert.match(cropSrc, /toPerspectiveQuadBox/);
    assert.match(cropSrc, /pcr-corner-pin/);
    assert.match(cropSrc, /Preview Straight/);
    assert.match(cropSrc, /warpRgbaPerspective/);
    assert.match(cropSrc, /setHandoffFiles\(\[outFile\],\s*'pdf-crop'\)/);
    assert.match(appSrc, /path="\/workspace\/pdf-crop"/);
    assert.match(loaderSrc, /'\/workspace\/pdf-crop'/);
    assert.match(workspaceSrc, /id:\s*'pdf-crop',\s*title:\s*'Crop PDF'/);
    assert.match(handoffSrc, /id:\s*'pdf-crop'/);

    // 6. Tilted scanned PDF page auto-resolves Perspective mode with skewed 4-corner quad
    const tiltedPdfPage = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const idx = (y * w + x) * 4;
            const yRatio = (y - 16) / (142 - 16);
            const leftEdge = 28 - 16 * yRatio;
            const rightEdge = 92 + 16 * yRatio;
            const onSkewedSheet = y >= 16 && y <= 142 && x >= leftEdge && x <= rightEdge;
            const lum = onSkewedSheet ? 248 : 24;
            tiltedPdfPage[idx] = lum; tiltedPdfPage[idx + 1] = lum; tiltedPdfPage[idx + 2] = lum; tiltedPdfPage[idx + 3] = 255;
        }
    }
    const tiltedBounds = detectPdfPageContentBounds(tiltedPdfPage, w, h);
    assert.equal(tiltedBounds.detected, true);
    assert.equal(tiltedBounds.mode, 'perspective');
    assert.equal(isPerspectiveCropActive(tiltedBounds), true);

    // Axis-aligned quad stays lossless vector (isPerspectiveCropActive === false)
    assert.equal(isPerspectiveCropActive({ mode: 'perspective', quad: cropBoxToQuad({ x: 10, y: 10, w: 80, h: 80 }) }), false);
});

test('Service Worker skips Vite dev modules, routeLoaders retries imports, and ToolErrorBoundary reloads on chunk errors', async () => {
    const sw = await fs.readFile(new URL('../public/sw.js', import.meta.url), 'utf8');
    const routeLoadersCode = await fs.readFile(new URL('../src/routes/routeLoaders.js', import.meta.url), 'utf8');
    const boundary = await fs.readFile(new URL('../src/components/ToolErrorBoundary.jsx', import.meta.url), 'utf8');

    // Never intercept Vite dev ESM/HMR module requests
    assert.ok(sw.includes("url.pathname.startsWith('/src/')"));
    assert.ok(sw.includes("url.pathname.startsWith('/@')"));
    assert.ok(sw.includes("url.pathname.includes('/.vite/')"));

    // Route loaders wrap dynamic imports with retry backoff
    assert.ok(routeLoadersCode.includes('withRetry'));
    const { routeLoaders } = await import('../src/routes/routeLoaders.js');
    assert.equal(typeof routeLoaders['/workspace/pdf-crop'], 'function');

    // ToolErrorBoundary reloads cleanly on chunk errors and never exposes raw stack/error strings to end users
    assert.ok(boundary.includes('isChunkError'));
    assert.ok(boundary.includes('window.location.reload()'));
    assert.ok(!boundary.includes('error.toString()'));
    assert.ok(!boundary.includes("fontFamily: 'monospace'"));

    const globalBoundary = await fs.readFile(new URL('../src/components/GlobalErrorBoundary.jsx', import.meta.url), 'utf8');
    assert.ok(!globalBoundary.includes('error.toString()'));
    assert.ok(globalBoundary.includes('Page Unavailable'));

    // PdfCrop awaits canvasToThumbnailUrl (.url) and mounts stage render effect on showStageCanvas
    const pdfCropSrc = await fs.readFile(new URL('../src/pages/tools/PdfCrop.jsx', import.meta.url), 'utf8');
    assert.match(pdfCropSrc, /await\s+canvasToThumbnailUrl\(/);
    assert.ok(pdfCropSrc.includes('showStageCanvas'));
    assert.ok(pdfCropSrc.includes('embedPng'));
    assert.ok(pdfCropSrc.includes('Crop Setup'));
    assert.ok(pdfCropSrc.includes('DEFAULT_PERSPECTIVE_BOX'));
    assert.ok(pdfCropSrc.includes('DEFAULT_AUTO_MARGIN_PCT'));
    assert.ok(!pdfCropSrc.includes('1. Crop shape'));
    assert.ok(!pdfCropSrc.includes('Auto Detect Margin'));
    assert.ok(pdfCropSrc.includes('pcr-scan-loader'));
    assert.ok(pdfCropSrc.includes('pcr-laser-beam'));
    assert.ok(pdfCropSrc.includes('pcr-thumb-shimmer-card'));

    // main.jsx skips SW registration in Vite dev mode and unregisters stale dev workers
    const mainSrc = await fs.readFile(new URL('../src/main.jsx', import.meta.url), 'utf8');
    assert.ok(mainSrc.includes('import.meta.env.DEV'));
    assert.ok(mainSrc.includes('import.meta.env.PROD') || mainSrc.includes('unregister()'));

    // Tool cards eliminate tap/chunk-load delay via cached routeLoaders, idle tool warming, and fast touch navigation
    const workspaceSrc2 = await fs.readFile(new URL('../src/pages/Workspace.jsx', import.meta.url), 'utf8');
    assert.ok(routeLoadersCode.includes('scheduleWorkspaceToolsPrefetch'));
    assert.ok(routeLoadersCode.includes('inFlightOrResolved'));
    assert.ok(workspaceSrc2.includes('createFastTouchNavProps'));
    assert.ok(workspaceSrc2.includes('scheduleWorkspaceToolsPrefetch'));
});
