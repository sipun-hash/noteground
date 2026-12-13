import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { createSwUpdateManager } from '../src/services/swUpdater.js';
import { DEFAULT_RELEASE_NOTES, normalizeReleaseNotes } from '../src/data/releaseHighlights.js';
import { routeLoaders, prefetchRoute, getPrefetchProps } from '../src/routes/routeLoaders.js';

const createMockEventTarget = () => {
    const listeners = new Map();
    return {
        addEventListener(type, fn) {
            if (!listeners.has(type)) listeners.set(type, new Set());
            listeners.get(type).add(fn);
        },
        removeEventListener(type, fn) {
            listeners.get(type)?.delete(fn);
        },
        dispatch(type, event = {}) {
            listeners.get(type)?.forEach((fn) => fn(event));
        }
    };
};

test('createSwUpdateManager ignores initial SW install when no controller exists', () => {
    const swContainer = { ...createMockEventTarget(), controller: null };
    const installingWorker = { ...createMockEventTarget(), state: 'installing' };
    const registration = { ...createMockEventTarget(), installing: null, waiting: null };

    const manager = createSwUpdateManager({ swContainer, onReload: () => {} });
    manager.attachRegistration(registration);

    registration.installing = installingWorker;
    registration.dispatch('updatefound');
    installingWorker.state = 'installed';
    installingWorker.dispatch('statechange');

    assert.equal(manager.getState().updateAvailable, false);
    manager.destroy();
});

test('createSwUpdateManager surfaces waiting worker immediately and posts SKIP_WAITING on applyUpdate', () => {
    const swContainer = { ...createMockEventTarget(), controller: { state: 'activated' } };
    const postedMessages = [];
    const waitingWorker = {
        state: 'installed',
        postMessage: (msg) => postedMessages.push(msg)
    };
    const registration = { ...createMockEventTarget(), waiting: waitingWorker, updateCalled: false };
    registration.update = async () => { registration.updateCalled = true; };

    let reloadCount = 0;
    const manager = createSwUpdateManager({
        swContainer,
        onReload: () => { reloadCount += 1; }
    });

    const states = [];
    const unsub = manager.subscribe((s) => states.push(s));
    manager.attachRegistration(registration);

    assert.equal(manager.getState().updateAvailable, true);
    assert.equal(manager.applyUpdate(), true);
    assert.deepEqual(postedMessages, [{ type: 'SKIP_WAITING' }]);
    assert.equal(manager.getState().updating, true);

    // Reload triggers once when new SW takes control
    swContainer.dispatch('controllerchange');
    swContainer.dispatch('controllerchange');
    assert.equal(reloadCount, 1);

    unsub();
    manager.destroy();
});

test('createSwUpdateManager detects onupdatefound -> installed updates, supports dismiss and background check', async () => {
    const swContainer = { ...createMockEventTarget(), controller: { state: 'activated' } };
    const installingWorker = {
        ...createMockEventTarget(),
        state: 'installing',
        posted: [],
        postMessage(msg) { this.posted.push(msg); }
    };
    const registration = {
        ...createMockEventTarget(),
        installing: null,
        waiting: null,
        updates: 0,
        async update() { this.updates += 1; }
    };

    let reloads = 0;
    const manager = createSwUpdateManager({
        swContainer,
        onReload: () => { reloads += 1; }
    });
    manager.attachRegistration(registration);

    assert.equal(await manager.checkForUpdates(), true);
    assert.equal(registration.updates, 1);

    // Simulate background update finishing install
    registration.installing = installingWorker;
    registration.dispatch('updatefound');
    installingWorker.state = 'installed';
    registration.waiting = installingWorker;
    installingWorker.dispatch('statechange');

    assert.equal(manager.getState().updateAvailable, true);

    // Controllerchange before user asks for reload should NOT force reload
    swContainer.dispatch('controllerchange');
    assert.equal(reloads, 0);

    manager.dismissUpdate();
    assert.equal(manager.getState().dismissed, true);

    // Re-applying still works cleanly
    assert.equal(manager.applyUpdate(), true);
    assert.deepEqual(installingWorker.posted, [{ type: 'SKIP_WAITING' }]);
    swContainer.dispatch('controllerchange');
    assert.equal(reloads, 1);

    manager.destroy();
});

test('App.jsx uses React.lazy code splitting for workspace PDF tools and AdminPanel', async () => {
    const appUrl = new URL('../src/App.jsx', import.meta.url);
    const source = await fs.readFile(appUrl, 'utf8');

    assert.match(source, /import\s+React,\s*\{\s*Suspense,\s*lazy\s*\}/);
    assert.match(source, /const\s+AdminPanel\s*=\s*lazy\(/);
    assert.match(source, /const\s+PdfViewer\s*=\s*lazy\(/);
    assert.match(source, /const\s+PdfCompressor\s*=\s*lazy\(/);
    assert.match(source, /const\s+PdfWatermark\s*=\s*lazy\(/);
    assert.doesNotMatch(source, /^import\s+AdminPanel\s+from/m);
    assert.doesNotMatch(source, /^import\s+PdfViewer\s+from/m);
});

test('public/sw.js defers skipWaiting until explicit SKIP_WAITING message', async () => {
    const swUrl = new URL('../public/sw.js', import.meta.url);
    const source = await fs.readFile(swUrl, 'utf8');

    assert.match(source, /event\.data\.type\s*===\s*'SKIP_WAITING'/);
    assert.match(source, /self\.skipWaiting\(\)/);
    // Ensure self.skipWaiting() is NOT called directly inside the install handler
    const installMatch = source.match(/addEventListener\('install'[\s\S]*?\n\}\);/);
    assert.ok(installMatch);
    assert.doesNotMatch(installMatch[0], /skipWaiting/);
});

test('normalizeReleaseNotes falls back cleanly and sanitizes remote update points', () => {
    assert.deepEqual(normalizeReleaseNotes(null), DEFAULT_RELEASE_NOTES);
    assert.deepEqual(normalizeReleaseNotes({ points: [] }), {
        ...DEFAULT_RELEASE_NOTES,
        points: DEFAULT_RELEASE_NOTES.points
    });

    const normalized = normalizeReleaseNotes({
        version: ' 2.5 ',
        title: 'Fresh Update',
        points: [
            { title: '  Speed boost  ', description: 'Loads fast' },
            { title: '   ' },
            { title: 'Simpler updates', description: 'Cleaner glass sidebar' }
        ]
    });

    assert.equal(normalized.version, '2.5');
    assert.equal(normalized.points.length, 2);
    assert.equal(normalized.points[0].title, 'Speed boost');
    assert.equal(normalized.points[1].title, 'Simpler updates');
});

test('routeLoaders defines lazy loaders and prefetch handlers safely ignore unknown routes', () => {
    assert.equal(typeof routeLoaders['/workspace/pdf-viewer'], 'function');
    assert.equal(typeof routeLoaders['/admin'], 'function');
    assert.doesNotThrow(() => prefetchRoute('/unknown-route-123'));

    const props = getPrefetchProps('/workspace');
    assert.equal(typeof props.onPointerEnter, 'function');
    assert.equal(typeof props.onTouchStart, 'function');
    assert.equal(typeof props.onPointerDown, 'function');
    assert.equal(typeof props.onFocus, 'function');
});
