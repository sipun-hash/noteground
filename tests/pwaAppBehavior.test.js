import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {
    initPwaAppBehavior,
    isStandalonePwa,
    shouldAllowPullGesture,
    shouldAllowPinchGesture,
    shouldAllowTextInteraction,
    syncStandaloneViewport
} from '../src/utils/pwaAppBehavior.js';

function createClassList() {
    const set = new Set();
    return {
        add: (name) => set.add(name),
        remove: (name) => set.delete(name),
        toggle: (name, force) => {
            if (force === undefined) {
                if (set.has(name)) {
                    set.delete(name);
                    return false;
                }
                set.add(name);
                return true;
            }
            if (force) set.add(name);
            else set.delete(name);
            return Boolean(force);
        },
        contains: (name) => set.has(name)
    };
}

test('isStandalonePwa distinguishes installed PWA environments from standard browser tabs', () => {
    assert.equal(isStandalonePwa({ navigator: {}, document: {}, matchMedia: () => ({ matches: false }) }), false);
    assert.equal(isStandalonePwa({ navigator: { standalone: true } }), true);
    assert.equal(isStandalonePwa({ navigator: {}, document: { referrer: 'android-app://com.example.twa' } }), true);
    assert.equal(isStandalonePwa({
        navigator: {},
        document: {},
        matchMedia: (mq) => ({ matches: mq === '(display-mode: standalone)' })
    }), true);
});

test('shouldAllowPullGesture preserves inner scrolled containers and ignores top-of-container', () => {
    const root = { tagName: 'HTML' };
    const scrolledInner = {
        tagName: 'DIV',
        scrollTop: 42,
        scrollHeight: 400,
        clientHeight: 200,
        parentElement: root
    };
    const topInner = {
        tagName: 'DIV',
        scrollTop: 0,
        scrollHeight: 400,
        clientHeight: 200,
        parentElement: root
    };

    const getStyle = () => ({ overflowY: 'auto' });
    assert.equal(shouldAllowPullGesture({ parentElement: scrolledInner }, root, getStyle), true);
    assert.equal(shouldAllowPullGesture({ parentElement: topInner }, root, getStyle), false);
    assert.equal(shouldAllowPullGesture({ dataset: { allowPull: 'true' }, parentElement: root }, root, getStyle), true);
});

test('initPwaAppBehavior syncs pwa-standalone class and blocks top pull-to-refresh in iOS standalone', () => {
    const listeners = new Map();
    const doc = {
        documentElement: { classList: createClassList() },
        scrollingElement: { scrollTop: 0 },
        addEventListener: (type, fn, opts) => {
            listeners.set(type, { fn, opts });
        },
        removeEventListener: (type) => listeners.delete(type)
    };
    const win = {
        navigator: { standalone: true },
        scrollY: 0,
        getComputedStyle: () => ({ overflowY: 'visible' }),
        matchMedia: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} })
    };

    const cleanup = initPwaAppBehavior(win, doc);
    assert.equal(doc.documentElement.classList.contains('pwa-standalone'), true);
    assert.equal(listeners.get('touchmove')?.opts?.passive, false);

    // Downward pull at scrollTop === 0 -> blocked
    let prevented = false;
    listeners.get('touchstart').fn({ touches: [{ clientX: 100, clientY: 100 }] });
    listeners.get('touchmove').fn({
        touches: [{ clientX: 102, clientY: 160 }],
        cancelable: true,
        target: doc.documentElement,
        preventDefault: () => { prevented = true; }
    });
    assert.equal(prevented, true);

    // Upward scroll (content scroll down) -> allowed
    let preventedUp = false;
    listeners.get('touchstart').fn({ touches: [{ clientX: 100, clientY: 200 }] });
    listeners.get('touchmove').fn({
        touches: [{ clientX: 100, clientY: 130 }],
        cancelable: true,
        target: doc.documentElement,
        preventDefault: () => { preventedUp = true; }
    });
    assert.equal(preventedUp, false);

    // Horizontal swipe -> allowed
    let preventedHoriz = false;
    listeners.get('touchstart').fn({ touches: [{ clientX: 100, clientY: 100 }] });
    listeners.get('touchmove').fn({
        touches: [{ clientX: 180, clientY: 108 }],
        cancelable: true,
        target: doc.documentElement,
        preventDefault: () => { preventedHoriz = true; }
    });
    assert.equal(preventedHoriz, false);

    // Already scrolled down on page -> pulling down scrolls page up cleanly
    doc.scrollingElement.scrollTop = 120;
    let preventedScrolled = false;
    listeners.get('touchstart').fn({ touches: [{ clientX: 100, clientY: 100 }] });
    listeners.get('touchmove').fn({
        touches: [{ clientX: 100, clientY: 160 }],
        cancelable: true,
        target: doc.documentElement,
        preventDefault: () => { preventedScrolled = true; }
    });
    assert.equal(preventedScrolled, false);

    cleanup();
});

test('CSS and main.jsx enforce standalone overscroll-behavior-y: none without slowing browser tabs', async () => {
    const indexCss = await fs.readFile(new URL('../src/index.css', import.meta.url), 'utf8');
    const mainSrc = await fs.readFile(new URL('../src/main.jsx', import.meta.url), 'utf8');
    const indexHtml = await fs.readFile(new URL('../index.html', import.meta.url), 'utf8');
    const viewerSrc = await fs.readFile(new URL('../src/pages/tools/PdfViewer.jsx', import.meta.url), 'utf8');

    assert.match(indexCss, /@media\s*\(display-mode:\s*standalone\)[\s\S]*?overscroll-behavior-y:\s*none;/);
    assert.match(indexCss, /@media\s*\(display-mode:\s*standalone\)[\s\S]*?touch-action:\s*pan-x pan-y;/);
    assert.match(indexCss, /html\.pwa-standalone[\s\S]*?overscroll-behavior-y:\s*none;/);
    assert.match(indexCss, /html\.pwa-standalone\s*\*[\s\S]*?user-select:\s*none;/);
    assert.match(indexCss, /html\.pwa-standalone\s+input[\s\S]*?user-select:\s*text;/);
    assert.match(mainSrc, /import\s*\{\s*initPwaAppBehavior\s*\}\s*from\s*'\.\/utils\/pwaAppBehavior\.js'/);
    assert.match(mainSrc, /initPwaAppBehavior\(\)/);
    assert.doesNotMatch(indexHtml, /user-scalable=no|maximum-scale=1\.0/);
    assert.match(viewerSrc, /id="pv-main-stage"[\s\S]*?data-allow-pinch="true"/);
});

test('Standalone mobile PWA blocks whole-page pinch zoom and press-and-hold selection except where required', () => {
    const root = { tagName: 'HTML' };
    const normalDiv = { tagName: 'DIV', parentElement: root };
    const pinchViewer = { tagName: 'MAIN', dataset: { allowPinch: 'true' }, parentElement: root };
    const inputEl = { tagName: 'INPUT', parentElement: root };
    const selectableSpan = { tagName: 'SPAN', dataset: { selectable: 'true' }, parentElement: normalDiv };

    assert.equal(shouldAllowPinchGesture(normalDiv, root), false);
    assert.equal(shouldAllowPinchGesture({ tagName: 'CANVAS', parentElement: pinchViewer }, root), true);
    assert.equal(shouldAllowTextInteraction(normalDiv, root), false);
    assert.equal(shouldAllowTextInteraction(inputEl, root), true);
    assert.equal(shouldAllowTextInteraction(selectableSpan, root), true);

    let viewportContent = 'width=device-width, initial-scale=1.0, viewport-fit=cover';
    const meta = {
        getAttribute: () => viewportContent,
        setAttribute: (_k, val) => { viewportContent = val; }
    };
    const originalRef = { current: null };
    const listeners = new Map();
    const doc = {
        documentElement: { classList: createClassList() },
        scrollingElement: { scrollTop: 0 },
        querySelector: (sel) => (sel === 'meta[name="viewport"]' ? meta : null),
        addEventListener: (type, fn, opts) => listeners.set(type, { fn, opts }),
        removeEventListener: (type) => listeners.delete(type)
    };
    const win = {
        navigator: { maxTouchPoints: 5 },
        scrollY: 0,
        matchMedia: (mq) => ({
            matches: mq === '(display-mode: standalone)',
            addEventListener: () => {},
            removeEventListener: () => {}
        })
    };

    const cleanup = initPwaAppBehavior(win, doc);
    assert.match(viewportContent, /maximum-scale=1\.0/);
    assert.match(viewportContent, /user-scalable=no/);

    let pinchPrevented = false;
    listeners.get('touchstart').fn({
        touches: [{ clientX: 10, clientY: 10 }, { clientX: 80, clientY: 80 }],
        cancelable: true,
        target: normalDiv,
        preventDefault: () => { pinchPrevented = true; }
    });
    assert.equal(pinchPrevented, true);

    let viewerPinchPrevented = false;
    listeners.get('touchmove').fn({
        touches: [{ clientX: 10, clientY: 10 }, { clientX: 90, clientY: 90 }],
        cancelable: true,
        target: { tagName: 'CANVAS', parentElement: pinchViewer },
        preventDefault: () => { viewerPinchPrevented = true; }
    });
    assert.equal(viewerPinchPrevented, false);

    let uiSelectPrevented = false;
    listeners.get('selectstart').fn({
        cancelable: true,
        target: normalDiv,
        preventDefault: () => { uiSelectPrevented = true; }
    });
    assert.equal(uiSelectPrevented, true);

    let inputSelectPrevented = false;
    listeners.get('selectstart').fn({
        cancelable: true,
        target: inputEl,
        preventDefault: () => { inputSelectPrevented = true; }
    });
    assert.equal(inputSelectPrevented, false);

    let touchMenuPrevented = false;
    listeners.get('contextmenu').fn({
        pointerType: 'touch',
        cancelable: true,
        target: normalDiv,
        preventDefault: () => { touchMenuPrevented = true; }
    });
    assert.equal(touchMenuPrevented, true);

    cleanup();
    assert.equal(viewportContent, 'width=device-width, initial-scale=1.0, viewport-fit=cover');

    syncStandaloneViewport(doc, true, originalRef);
    assert.match(viewportContent, /user-scalable=no/);
    syncStandaloneViewport(doc, false, originalRef);
    assert.equal(viewportContent, 'width=device-width, initial-scale=1.0, viewport-fit=cover');
});
