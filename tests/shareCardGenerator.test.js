import test from 'node:test';
import assert from 'node:assert/strict';
import {
    SHARE_CARD_WIDTH,
    SHARE_CARD_HEIGHT,
    sanitizeShareFilename,
    wrapCanvasLines,
    computeContainedRect,
    buildShareCardMetadata,
    drawBrandedShareCard
} from '../src/services/shareCardGenerator.js';

const createMockCanvas = () => {
    const calls = {
        fillRect: [],
        fillText: [],
        drawImage: [],
        stroke: 0,
        clip: 0
    };

    const gradientStub = { addColorStop: () => {} };

    const ctx = {
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        font: '',
        textAlign: 'left',
        textBaseline: 'top',
        shadowColor: '',
        shadowBlur: 0,
        shadowOffsetY: 0,
        createLinearGradient: () => gradientStub,
        measureText: (str) => ({ width: String(str).length * 16 }),
        fillRect: (...args) => calls.fillRect.push(args),
        fillText: (text, x, y) => calls.fillText.push({ text, x, y }),
        drawImage: (...args) => calls.drawImage.push(args),
        beginPath: () => {},
        moveTo: () => {},
        lineTo: () => {},
        quadraticCurveTo: () => {},
        closePath: () => {},
        fill: () => {},
        stroke: () => { calls.stroke += 1; },
        clip: () => { calls.clip += 1; },
        save: () => {},
        restore: () => {}
    };

    const canvas = {
        width: 0,
        height: 0,
        getContext: (type) => (type === '2d' ? ctx : null)
    };

    return { canvas, ctx, calls };
};

test('sanitizeShareFilename normalizes titles, special characters, and page numbers', () => {
    assert.equal(
        sanitizeShareFilename('AI Automation Roadmap 2026!', 3),
        'ai_automation_roadmap_2026_p3_noteground.jpg'
    );
    assert.equal(
        sanitizeShareFilename('   ', 0),
        'noteground_note_p1_noteground.jpg'
    );
});

test('wrapCanvasLines wraps long titles onto up to maxLines with ellipsis', () => {
    const { ctx } = createMockCanvas();
    const lines = wrapCanvasLines(
        ctx,
        'Complete Machine Learning and Deep Neural Networks Handwritten Semester Notes',
        340,
        2
    );

    assert.equal(lines.length, 2);
    assert.ok(lines[1].endsWith('…'));

    const shortLines = wrapCanvasLines(ctx, 'Physics Unit 1', 400, 2);
    assert.deepEqual(shortLines, ['Physics Unit 1']);
});

test('computeContainedRect fits portrait and landscape images inside showcase preserving ratio', () => {
    const portrait = computeContainedRect(800, 1200, 100, 100, 800, 600);
    assert.equal(portrait.height, 600);
    assert.equal(portrait.width, 400);
    assert.equal(portrait.x, 300);
    assert.equal(portrait.y, 100);

    const landscape = computeContainedRect(1600, 800, 0, 0, 800, 600);
    assert.equal(landscape.width, 800);
    assert.equal(landscape.height, 400);
    assert.equal(landscape.x, 0);
    assert.equal(landscape.y, 100);
});

test('buildShareCardMetadata formats rating, pages, downloads, and QR payload cleanly', () => {
    const meta = buildShareCardMetadata(
        {
            title: 'Engineering Physics Module 2',
            subject: 'Physics',
            userName: 'Sipun',
            pages: 14,
            downloadCount: 42,
            ratings: { u1: 5, u2: 4 }
        },
        1,
        'https://noteground.in/notes/engineering-physics-module-2'
    );

    assert.equal(meta.title, 'Engineering Physics Module 2');
    assert.equal(meta.subject, 'PHYSICS');
    assert.equal(meta.uploader, 'Sipun');
    assert.equal(meta.pagesLabel, '14 Pages');
    assert.equal(meta.ratingLabel, '★ 4.5 (2)');
    assert.equal(meta.downloadsLabel, '42 Downloads');
    assert.equal(meta.brandHost, 'noteground.in');
    assert.equal(meta.qrPayload, 'https://noteground.in/notes/engineering-physics-module-2');

    const unrated = buildShareCardMetadata({ title: 'Quick Sheet', ratings: {} }, 1, 'https://noteground.in');
    assert.equal(unrated.ratingLabel, '★ Community PDF');
    assert.equal(unrated.downloadsLabel, 'Free Download');
});

test('drawBrandedShareCard renders 1080x1350 layout with preview image, metadata, branding, and QR modules', () => {
    const { canvas, calls } = createMockCanvas();
    const fakePreviewImage = { width: 900, height: 1270 };

    const result = drawBrandedShareCard({
        canvas,
        note: {
            title: 'AI Automation Roadmap 2026',
            subject: 'AI Automation',
            userName: 'sipun pradhan',
            pages: 12,
            downloadCount: 7,
            ratings: { a: 4 }
        },
        page: 1,
        shareUrl: 'https://noteground.in/notes/ai-automation-roadmap-2026',
        previewImage: fakePreviewImage
    });

    assert.equal(canvas.width, SHARE_CARD_WIDTH);
    assert.equal(canvas.height, SHARE_CARD_HEIGHT);
    assert.equal(result.width, 1080);
    assert.equal(result.height, 1350);

    // Draws the page preview image cleanly inside clipped showcase
    assert.equal(calls.drawImage.length, 1);
    assert.equal(calls.drawImage[0][0], fakePreviewImage);
    assert.ok(calls.clip >= 1);

    // Renders key brand, title, subject, rating, pages, and domain text
    const texts = calls.fillText.map((entry) => entry.text);
    assert.ok(texts.includes('Noteground'));
    assert.ok(texts.includes('AI AUTOMATION'));
    assert.ok(texts.some((t) => t.includes('AI Automation Roadmap 2026')));
    assert.ok(texts.includes('★ 4.0 (1)'));
    assert.ok(texts.includes('12 Pages'));
    assert.ok(texts.includes('noteground.in'));

    // Renders QR matrix dark modules (many fillRect calls beyond full background rect)
    assert.ok(calls.fillRect.length > 100);
});

test('drawBrandedShareCard renders clean fallback document cover when previewImage is missing', () => {
    const { canvas, calls } = createMockCanvas();

    drawBrandedShareCard({
        canvas,
        note: { title: 'Offline Sample', subject: 'Math' },
        page: 1,
        shareUrl: 'https://noteground.in/note/123',
        previewImage: null
    });

    assert.equal(canvas.width, 1080);
    assert.equal(canvas.height, 1350);
    assert.equal(calls.drawImage.length, 0);
    assert.ok(calls.fillRect.length > 80);
});
