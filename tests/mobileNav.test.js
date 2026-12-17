import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { createFastTouchNavProps } from '../src/utils/mobileNav.js';

test('createFastTouchNavProps navigates immediately on clean touch tap, ignores drags, and prevents double click', () => {
    const visited = [];
    const el = {};
    const navigate = (to) => visited.push(to);

    // Simulate re-render between pointerDown and pointerUp (different props objects, same DOM element)
    const propsBefore = createFastTouchNavProps(navigate, '/workspace');
    propsBefore.onPointerDown({ pointerType: 'touch', isPrimary: true, clientX: 100, clientY: 500, currentTarget: el });

    const propsAfter = createFastTouchNavProps(navigate, '/workspace');
    propsAfter.onPointerUp({ pointerType: 'touch', clientX: 104, clientY: 503, currentTarget: el });
    assert.deepEqual(visited, ['/workspace']);

    // Trailing synthetic click must be prevented so React Router does not navigate twice
    let defaultPrevented = false;
    propsAfter.onClick({ currentTarget: el, preventDefault: () => { defaultPrevented = true; } });
    assert.equal(defaultPrevented, true);
    assert.deepEqual(visited, ['/workspace']);

    // Touch drag (>10px) must NOT trigger navigation
    const dragProps = createFastTouchNavProps(navigate, '/rank');
    dragProps.onPointerDown({ pointerType: 'touch', isPrimary: true, clientX: 50, clientY: 50, currentTarget: el });
    dragProps.onPointerUp({ pointerType: 'touch', clientX: 50, clientY: 90, currentTarget: el });
    assert.deepEqual(visited, ['/workspace']);

    // Desktop mouse clicks pass through normally without navigating on pointerUp
    const desktopProps = createFastTouchNavProps(navigate, '/search');
    desktopProps.onPointerDown({ pointerType: 'mouse', isPrimary: true, clientX: 10, clientY: 10, currentTarget: el });
    desktopProps.onPointerUp({ pointerType: 'mouse', clientX: 10, clientY: 10, currentTarget: el });
    assert.deepEqual(visited, ['/workspace']);
});

test('BottomBar, Navbar, and index.css eliminate mobile tap, blur, and pop-in animation delays', async () => {
    const bottomBarSrc = await fs.readFile(new URL('../src/components/BottomBar.jsx', import.meta.url), 'utf8');
    assert.doesNotMatch(bottomBarSrc, /motion\.nav/);
    assert.doesNotMatch(bottomBarSrc, /backdropFilter/);
    assert.match(bottomBarSrc, /createFastTouchNavProps/);
    assert.doesNotMatch(bottomBarSrc, /to="\/search"/);

    const navbarSrc = await fs.readFile(new URL('../src/components/Navbar.jsx', import.meta.url), 'utf8');
    assert.doesNotMatch(navbarSrc, /onMouseOver/);
    assert.match(navbarSrc, /@media\s*\(max-width:\s*768px\)[\s\S]*?\.nav-header\s*\{[\s\S]*?border-bottom:\s*none\s*!important/);
    assert.match(navbarSrc, /@media\s*\(max-width:\s*768px\)[\s\S]*?\.nav-circle-btn[\s\S]*?background:\s*transparent\s*!important/);
    assert.match(navbarSrc, /@media\s*\(max-width:\s*768px\)[\s\S]*?\.nav-circle-btn[\s\S]*?box-shadow:\s*none\s*!important/);
    assert.match(navbarSrc, /\.nav-circle-btn\.is-active/);
    assert.doesNotMatch(navbarSrc, /onMouseOut/);
    assert.match(navbarSrc, /@media\s*\(hover:\s*hover\)/);
    assert.match(navbarSrc, /backdrop-filter:\s*none\s*!important/);
    assert.match(navbarSrc, /--mobile-nav-push/);

    const homeSrc = await fs.readFile(new URL('../src/pages/Home.jsx', import.meta.url), 'utf8');
    assert.match(homeSrc, /home-search-dock/);
    assert.match(homeSrc, /mobile-sticky-search-active/);
    assert.match(homeSrc, /--mobile-nav-push/);

    const indexCss = await fs.readFile(new URL('../src/index.css', import.meta.url), 'utf8');
    assert.match(indexCss, /@media\s*\(max-width:\s*768px\)\s*\{\s*\.pop-in,\s*\.fade-up\s*\{\s*animation:\s*none\s*!important;/);
    const bottomNavSection = indexCss.slice(indexCss.indexOf('.bottom-nav-item {'), indexCss.indexOf('/* Custom Premium Toasts */'));
    assert.doesNotMatch(bottomNavSection, /drop-shadow/);
    assert.doesNotMatch(bottomNavSection, /transition:\s*all/);
});

test('Upload route pre-warms cleanly on idle and keeps pdfjs-dist lazy until a file is chosen', async () => {
    const loadersSrc = await fs.readFile(new URL('../src/routes/routeLoaders.js', import.meta.url), 'utf8');
    const uploadSrc = await fs.readFile(new URL('../src/pages/Upload.jsx', import.meta.url), 'utf8');
    const analyzerSrc = await fs.readFile(new URL('../src/services/pdfUploadAnalyzer.js', import.meta.url), 'utf8');

    assert.match(loadersSrc, /IDLE_WARM_ROUTES\s*=\s*\[[\s\S]*?'\/upload'/);
    assert.match(loadersSrc, /IDLE_WARM_ROUTES\s*=\s*\[[\s\S]*?'\/activity'/);
    assert.match(loadersSrc, /IDLE_WARM_ROUTES\s*=\s*\[[\s\S]*?'\/settings'/);
    assert.doesNotMatch(uploadSrc, /from '\.\.\/services\/pdfUploadAnalyzer'/);
    assert.match(uploadSrc, /import\('\.\.\/services\/pdfUploadAnalyzer'\)/);
    assert.doesNotMatch(analyzerSrc, /from 'pdfjs-dist'/);
    assert.match(analyzerSrc, /import\('pdfjs-dist'\)/);
    assert.match(uploadSrc, /@media\s*\(max-width:\s*640px\)[\s\S]*?\.upload-full-header\s*\{[\s\S]*?backdrop-filter:\s*none;/);
});

test('Messages and ChatRoom pre-warm chat routes, use flat avatars, remove encryption badge, and adopt lighter compact typography', async () => {
    const loadersSrc = await fs.readFile(new URL('../src/routes/routeLoaders.js', import.meta.url), 'utf8');
    const avatarSrc = await fs.readFile(new URL('../src/components/Avatar.jsx', import.meta.url), 'utf8');
    const messagesSrc = await fs.readFile(new URL('../src/pages/Messages.jsx', import.meta.url), 'utf8');
    const chatRoomSrc = await fs.readFile(new URL('../src/pages/ChatRoom.jsx', import.meta.url), 'utf8');

    assert.match(loadersSrc, /IDLE_WARM_ROUTES\s*=\s*\[[\s\S]*?'\/chat'/);
    assert.match(avatarSrc, /flat\s*=\s*false/);
    assert.match(avatarSrc, /boxShadow:\s*flat\s*\?\s*'none'/);

    assert.doesNotMatch(messagesSrc, /\bSOFT_UI\b/);
    assert.match(messagesSrc, /createFastTouchNavProps/);
    assert.match(messagesSrc, /cacheService/);
    assert.match(messagesSrc, /<Avatar[\s\S]*?flat=\{true\}/);

    assert.doesNotMatch(chatRoomSrc, /end-to-end encrypted/i);
    assert.match(chatRoomSrc, /chat_msgs:/);
    assert.match(chatRoomSrc, /useState\(\(\)\s*=>\s*!targetUid\)/);
    assert.match(chatRoomSrc, /<Avatar[\s\S]*?flat=\{true\}/);
    assert.match(chatRoomSrc, /\.message-bubble\s*\{[\s\S]*?font-size:\s*0\.81rem;/);
});

test('First-time unauthenticated visits warm routes immediately and eliminate touch delays on guest actions', async () => {
    const appSrc = await fs.readFile(new URL('../src/App.jsx', import.meta.url), 'utf8');
    const loadersSrc = await fs.readFile(new URL('../src/routes/routeLoaders.js', import.meta.url), 'utf8');
    const navbarSrc = await fs.readFile(new URL('../src/components/Navbar.jsx', import.meta.url), 'utf8');
    const noteCardSrc = await fs.readFile(new URL('../src/components/NoteCard.jsx', import.meta.url), 'utf8');
    const homeSrc = await fs.readFile(new URL('../src/pages/Home.jsx', import.meta.url), 'utf8');

    assert.match(appSrc, /useEffect\(\(\)\s*=>\s*\{\s*return scheduleIdlePrefetch\(\);\s*\},\s*\[\]\)/);
    assert.doesNotMatch(appSrc, /if\s*\(loading\s*\|\|\s*!config\?\.configLoaded\)\s*return undefined;\s*return scheduleIdlePrefetch\(\)/);
    assert.match(appSrc, /if\s*\(isProtectedRoute\s*&&\s*loading\)/);

    assert.match(
        loadersSrc,
        /WORKSPACE_TOOL_WARM_ROUTES\s*=\s*\[\s*'\/workspace\/pdf-viewer',\s*'\/workspace\/pdf-merge',\s*'\/workspace\/pdf-compressor',\s*'\/workspace\/pdf-split',\s*'\/workspace\/img-to-pdf',\s*'\/workspace\/scanner'/
    );

    assert.match(navbarSrc, /<Link to="\/login"[^>]*createFastTouchNavProps\(navigate,\s*'\/login'\)/);
    assert.match(noteCardSrc, /createFastTouchNavProps\(navigate,\s*noteHref\)/);
    assert.match(homeSrc, /className="hero-action-btn hero-action-tools"/);
    assert.match(homeSrc, /createFastTouchNavProps\(navigate,\s*'\/workspace'\)/);
});
