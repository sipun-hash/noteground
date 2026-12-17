import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

test('Homepage leads with action-focused copy and surfaces Find, Upload, and PDF Tools actions cleanly', async () => {
    const homeSrc = await fs.readFile(new URL('../src/pages/Home.jsx', import.meta.url), 'utf8');
    const configSrc = await fs.readFile(new URL('../src/context/ConfigContext.jsx', import.meta.url), 'utf8');
    const adminSrc = await fs.readFile(new URL('../src/pages/AdminPanel.jsx', import.meta.url), 'utf8');

    // Old generic hero defaults removed from ConfigContext & AdminPanel
    assert.doesNotMatch(configSrc, /The Smart Way to Share Notes\./);
    assert.doesNotMatch(adminSrc, /The Smart Way to Share Notes\./);
    assert.doesNotMatch(adminSrc, /Free academic notes by students, for students\./);

    // Home gracefully replaces legacy Firestore config values if present
    assert.match(homeSrc, /'Find & Share Academic Notes\.'/);

    // Three clear actions appear in the hero in priority order: Find notes -> Upload notes -> Use PDF tools
    const heroSection = homeSrc.slice(homeSrc.indexOf('<section className="hero-section">'), homeSrc.indexOf('<div className="hero-visual hide-on-mobile">'));
    const findIndex = heroSection.indexOf('Find Notes');
    const uploadIndex = heroSection.indexOf('Upload Notes');
    const toolsIndex = heroSection.indexOf('Use PDF Tools');

    assert.ok(findIndex !== -1, 'Missing primary Find Notes action in hero');
    assert.ok(uploadIndex !== -1, 'Missing contribution Upload Notes action in hero');
    assert.ok(toolsIndex !== -1, 'Missing distinct Use PDF Tools entry point in hero');
    assert.ok(findIndex < uploadIndex && uploadIndex < toolsIndex, 'Hero actions must prioritize Find Notes, then Upload Notes, then Use PDF Tools');

    assert.match(heroSection, /to="\/search"/);
    assert.match(heroSection, /to=\{currentUser \? '\/upload' : '\/login'\}/);
    assert.match(heroSection, /to="\/workspace"/);
});

test('Homepage WorkspacePromo displays curated most-used PDF tools in a responsive grid without full-directory carousel', async () => {
    const homeSrc = await fs.readFile(new URL('../src/pages/Home.jsx', import.meta.url), 'utf8');
    const toolsDataSrc = await fs.readFile(new URL('../src/utils/mostUsedTools.js', import.meta.url), 'utf8');

    assert.match(homeSrc, /import MostUsedToolsCard from '\.\.\/components\/MostUsedToolsCard'/);
    assert.match(homeSrc, /import \{ MOST_USED_TOOLS \} from '\.\.\/utils\/mostUsedTools'/);
    const toolsMatch = toolsDataSrc.match(/export const MOST_USED_TOOLS = \[([\s\S]*?)\];/);
    assert.ok(toolsMatch, 'Expected curated MOST_USED_TOOLS export in mostUsedTools.js');

    const ids = [...toolsMatch[1].matchAll(/id:\s*'([^']+)'/g)].map((m) => m[1]);
    assert.ok(ids.length >= 4 && ids.length <= 6, `Expected 4-6 curated tools on homepage, got ${ids.length}`);

    // No horizontal auto-scrolling carousel clones, icon boxes, or brief subtitle clutter
    assert.doesNotMatch(homeSrc, /workspace-promo-recessed/);
    assert.doesNotMatch(homeSrc, /\[\.\.\.promoTools,\s*\.\.\.promoTools\]/);
    assert.doesNotMatch(homeSrc, /Resume Builder|Passphoto Gen/);
    assert.doesNotMatch(homeSrc, /workspace-promo-card-sub|workspace-promo-subtitle|workspace-promo-badge-icon/);

    // Clear heading, full workspace CTA, Bounties-inspired gradient & depth UI, and responsive grid
    assert.match(homeSrc, /Most Used PDF Tools/);
    assert.match(homeSrc, /All 15 Tools/);
    assert.match(homeSrc, /linear-gradient\(135deg,\s*#f5f3ff/);
    assert.match(homeSrc, /inset 0 5px 12px rgba\(124, 58, 237/);
    assert.match(homeSrc, /grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/);
    assert.match(homeSrc, /grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);

    // Ensure motion remains imported whenever <motion.*> JSX tags are present
    if (/<motion\./.test(homeSrc)) {
        assert.match(homeSrc, /import\s*\{[^}]*\bmotion\b[^}]*\}\s*from\s*['"]framer-motion['"]/);
    }
});

test('Browse All Notes grid keeps equal 2-column mobile tracks without layout FLIP squishing on filter/sort', async () => {
    const indexCss = await fs.readFile(new URL('../src/index.css', import.meta.url), 'utf8');
    const homeSrc = await fs.readFile(new URL('../src/pages/Home.jsx', import.meta.url), 'utf8');
    const noteCardSrc = await fs.readFile(new URL('../src/components/NoteCard.jsx', import.meta.url), 'utf8');
    const bountyCardSrc = await fs.readFile(new URL('../src/components/CantFindNoteCard.jsx', import.meta.url), 'utf8');

    assert.match(indexCss, /\.notes-grid\s*>\s*\*\s*\{[\s\S]*?min-width:\s*0;/);
    assert.match(indexCss, /@media\s*\(max-width:\s*640px\)[\s\S]*?\.notes-grid\s*\{[\s\S]*?grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\);/);
    assert.match(homeSrc, /<div className="notes-grid" key=\{filterOption\}>/);
    assert.doesNotMatch(noteCardSrc, /<motion\.div\s+layout\b/);
    assert.doesNotMatch(bountyCardSrc, /<motion\.div\s+layout\b/);
    assert.match(noteCardSrc, /minWidth:\s*0,\s*width:\s*'100%'/);
    assert.match(noteCardSrc, /className="note-card-page-badge"[\s\S]*?\{pageCount\}p/);
    assert.doesNotMatch(noteCardSrc, /specs\.summaryLine/);
});

test('Redesigned Request Note and Suggest Upload Note cards share GridActionCard and surface in Home and Search', async () => {
    const baseSrc = await fs.readFile(new URL('../src/components/GridActionCard.jsx', import.meta.url), 'utf8');
    const requestSrc = await fs.readFile(new URL('../src/components/CantFindNoteCard.jsx', import.meta.url), 'utf8');
    const uploadSrc = await fs.readFile(new URL('../src/components/SuggestUploadNoteCard.jsx', import.meta.url), 'utf8');
    const homeSrc = await fs.readFile(new URL('../src/pages/Home.jsx', import.meta.url), 'utf8');
    const searchSrc = await fs.readFile(new URL('../src/pages/Search.jsx', import.meta.url), 'utf8');

    assert.match(baseSrc, /height:\s*compact\s*\?\s*'140px'\s*:\s*'176px'/);
    assert.match(requestSrc, /import GridActionCard from '\.\/GridActionCard'/);
    assert.match(requestSrc, /REQUEST NOTE/);
    assert.match(uploadSrc, /import GridActionCard from '\.\/GridActionCard'/);
    assert.match(uploadSrc, /UPLOAD NOTE/);
    assert.match(uploadSrc, /to=\{currentUser \? '\/upload' : '\/login'\}/);

    assert.match(homeSrc, /<SuggestUploadNoteCard/);
    assert.match(searchSrc, /<SuggestUploadNoteCard/);
});

test('Desktop Trending Notes row fills the open 5th column with a stacked MostUsedToolsCard', async () => {
    const homeSrc = await fs.readFile(new URL('../src/pages/Home.jsx', import.meta.url), 'utf8');
    const toolsCardSrc = await fs.readFile(new URL('../src/components/MostUsedToolsCard.jsx', import.meta.url), 'utf8');

    // NoteCard-matched stack geometry and layered backing plates
    assert.match(toolsCardSrc, /className="soft-card tools-stack-front"/);
    assert.match(toolsCardSrc, /tools-stack-layer-back/);
    assert.match(toolsCardSrc, /tools-stack-layer-mid/);
    assert.match(toolsCardSrc, /height:\s*140px;/);
    assert.match(toolsCardSrc, /All 15/);

    // Rendered inside Trending Notes slot on wide 5-col desktop and swapped cleanly with full-width promo
    assert.match(homeSrc, /<div className="trending-tools-card-slot">\s*<MostUsedToolsCard \/>\s*<\/div>/);
    assert.match(homeSrc, /recommendedNotes\.length > 0 \|\| \(loading && notes\.length === 0\) \? 'workspace-promo-desktop-slot-fallback' : undefined/);
    assert.match(homeSrc, /@media \(min-width: 1278px\)\s*\{[\s\S]*?\.trending-tools-card-slot\s*\{[\s\S]*?display:\s*flex;/);
    assert.match(homeSrc, /@media \(min-width: 1278px\)\s*\{[\s\S]*?\.workspace-promo-desktop-slot-fallback\s*\{[\s\S]*?display:\s*none;/);

    // Clean Trending Notes heading without icon box or rotating right-side text slider
    assert.doesNotMatch(homeSrc, /recommendation-badge|recTextIdx|Fresh for today/);
    assert.match(homeSrc, /<Flame size=\{17\}[\s\S]*?Trending Notes/);
});

test('Homepage Hero and FeatureSlider use cohesive violet-indigo depth UI without dark search rim or coin overlap', async () => {
    const homeSrc = await fs.readFile(new URL('../src/pages/Home.jsx', import.meta.url), 'utf8');
    const sliderSrc = await fs.readFile(new URL('../src/components/FeatureSlider.jsx', import.meta.url), 'utf8');

    // Search bar uses hero-search-pill instead of dark premium-border-wrapper rim
    assert.match(homeSrc, /className="hero-search-pill"/);
    assert.doesNotMatch(homeSrc, /className="premium-border-wrapper"/);
    assert.match(homeSrc, /linear-gradient\(135deg,\s*#7c3aed 0%,\s*#6d28d9 100%\)/);
    assert.match(homeSrc, /className="hero-bounty-card"/);

    // FeatureSlider credits widget avoids overlapping floating '+5' badges over '+50'
    assert.doesNotMatch(sliderSrc, />\s*\+5\s*<\/motion\.div>/);
    assert.match(sliderSrc, /Instant credit reward/);
    assert.match(sliderSrc, /border-radius:\s*24px;/);
});

test('ReferralBanner footer is minimal without card/depth containers and Home removes extra bottom space', async () => {
    const footerSrc = await fs.readFile(new URL('../src/components/ReferralBanner.jsx', import.meta.url), 'utf8');
    const homeSrc = await fs.readFile(new URL('../src/pages/Home.jsx', import.meta.url), 'utf8');

    assert.doesNotMatch(footerSrc, /footer-depth-card|footer-visual-well|box-shadow/);
    assert.match(footerSrc, /className="site-footer"/);
    assert.match(footerSrc, /10,000\+/);
    assert.match(footerSrc, /100% Secure/);
    for (const route of ['/search', '/workspace', '/bounties', '/rank', '/guidelines', '/support', '/privacy']) {
        assert.ok(footerSrc.includes(`to: '${route}'`), `Missing footer link ${route}`);
    }
    assert.match(homeSrc, /You've reached the end/);
    assert.match(homeSrc, /className="container pop-in home-main"/);
    assert.doesNotMatch(homeSrc, /paddingBottom:\s*'5rem'/);
});

test('Home skeleton loading mirrors modern NoteCard proportions, filter bar, and staggered wave shimmer', async () => {
    const skeletonSrc = await fs.readFile(new URL('../src/components/Skeleton.jsx', import.meta.url), 'utf8');
    const homeSrc = await fs.readFile(new URL('../src/pages/Home.jsx', import.meta.url), 'utf8');
    const indexCss = await fs.readFile(new URL('../src/index.css', import.meta.url), 'utf8');

    assert.ok(skeletonSrc.includes('HomeFeedSkeletonHeader'));
    assert.ok(skeletonSrc.includes('HomeFeedSkeleton'));
    assert.ok(skeletonSrc.includes('note-skeleton-card'));
    assert.ok(skeletonSrc.includes('--sk-delay'));
    assert.match(homeSrc, /HomeFeedSkeletonHeader/);
    assert.match(homeSrc, /\[\.\.\.Array\(10\)\]\.map/);
    assert.match(homeSrc, /trend-sk-/);
    assert.match(indexCss, /animation-delay:\s*var\(--sk-delay/);

    // NoteDetails uses sleek NotePreviewSheetSkeleton + shared NoteDetailsSkeleton without grey rgb(190,190,190) flash
    const noteDetailsSrc = await fs.readFile(new URL('../src/pages/NoteDetails.jsx', import.meta.url), 'utf8');
    assert.ok(skeletonSrc.includes('NotePreviewSheetSkeleton'));
    assert.ok(skeletonSrc.includes('nd-skel-grid'));
    assert.ok(noteDetailsSrc.includes('NotePreviewSheetSkeleton'));
    assert.ok(noteDetailsSrc.includes('loadedUrlMap'));
    assert.ok(noteDetailsSrc.includes('NoteDetailsSkeleton embedded={true}'));
    assert.ok(noteDetailsSrc.includes('nd-preview-shell'));
    assert.ok(noteDetailsSrc.includes('nd-preview-paper'));
    assert.match(noteDetailsSrc, /\.nd-preview-paper\s*\{[\s\S]*border:\s*1px solid rgba\(99, 102, 241, 0\.22\)/);
    assert.match(noteDetailsSrc, /@media \(max-width:\s*900px\)[\s\S]*\.nd-preview-paper[\s\S]*box-shadow:\s*none !important/);
    assert.match(noteDetailsSrc, /grid-template-columns:\s*108px minmax\(0, 1fr\)/);
    assert.match(noteDetailsSrc, /<section className="soft-card nd-qa-col"[\s\S]*<\/section>\s*<\/motion\.aside>/);
    assert.ok(!noteDetailsSrc.includes('Synchronizing...'));
    assert.ok(!noteDetailsSrc.includes('setIsPageLoading'));
    assert.ok(skeletonSrc.includes('sharp = false'));
    assert.ok(skeletonSrc.includes('fullscreen = false'));
    assert.ok(skeletonSrc.includes('is-sharp'));
});
