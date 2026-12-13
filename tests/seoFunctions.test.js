import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {
    buildNotesListUrl,
    extractNoteSitemapEntries,
    buildNotesSitemapXml
} from '../functions/sitemap-notes.xml.js';
import {
    WORKSPACE_TOOLS,
    normalizeCanonicalUrl,
    buildJsonLdScript,
    buildFallbackBodyHtml,
    buildSiteSchemas
} from '../functions/_shared.js';

test('sitemap-notes uses valid Firestore mask.fieldPaths and pagination parameter', () => {
    const firstUrl = buildNotesListUrl();
    assert.match(firstUrl, /mask\.fieldPaths=slug/);
    assert.match(firstUrl, /mask\.fieldPaths=archived/);
    assert.doesNotMatch(firstUrl, /[?&]fields=/);

    const nextUrl = buildNotesListUrl('token-123');
    assert.match(nextUrl, /pageToken=token-123/);
});

test('extractNoteSitemapEntries excludes archived or slugless notes and builds valid XML', () => {
    const entries = extractNoteSitemapEntries([
        {
            fields: {
                slug: { stringValue: 'linear-algebra-notes' },
                updatedAt: { timestampValue: '2026-12-10T10:00:00Z' },
                archived: { booleanValue: false }
            }
        },
        {
            fields: {
                slug: { stringValue: 'archived-note' },
                archived: { booleanValue: true }
            }
        },
        {
            fields: {
                createdAt: { timestampValue: '2026-12-01T00:00:00Z' }
            }
        }
    ]);

    assert.deepEqual(entries, [{ slug: 'linear-algebra-notes', lastmod: '2026-12-10' }]);

    const xml = buildNotesSitemapXml(entries);
    assert.match(xml, /<loc>https:\/\/noteground\.in\/notes\/linear-algebra-notes<\/loc>/);
    assert.match(xml, /<lastmod>2026-12-10<\/lastmod>/);
    assert.doesNotMatch(xml, /archived-note/);
});

test('normalizeCanonicalUrl strips trailing slashes and query parameters', () => {
    assert.equal(normalizeCanonicalUrl('https://noteground.in/?utm=test'), 'https://noteground.in/');
    assert.equal(normalizeCanonicalUrl('https://noteground.in/workspace/'), 'https://noteground.in/workspace');
    assert.equal(normalizeCanonicalUrl('https://noteground.in/notes/calc-1/?p=2'), 'https://noteground.in/notes/calc-1');
    assert.equal(normalizeCanonicalUrl('https://noteground.in/x', '/workspace/pdf-viewer/'), 'https://noteground.in/workspace/pdf-viewer');
});

test('WORKSPACE_TOOLS includes pdf-viewer and buildJsonLdScript escapes inline HTML breaks', () => {
    assert.ok(WORKSPACE_TOOLS['pdf-viewer']);
    assert.ok(WORKSPACE_TOOLS['pdf-compressor']);

    const script = buildJsonLdScript([
        ...buildSiteSchemas(),
        { '@type': 'LearningResource', name: 'A</script><script>alert(1)' }
    ]);
    assert.match(script, /^<script type="application\/ld\+json">/);
    assert.match(script, /\\u003c\/script>/);
    assert.doesNotMatch(script, /<\/script><script>/);

    const html = buildFallbackBodyHtml({
        h1: 'Title <tag>',
        description: 'Desc & more',
        links: [{ href: '/search', label: 'Search' }]
    });
    assert.match(html, /<h1>Title &lt;tag&gt;<\/h1>/);
    assert.match(html, /<p>Desc &amp; more<\/p>/);
});

test('App.jsx does not block public SEO routes behind auth/config skeleton and Home.jsx always renders SEO', async () => {
    const appSource = await fs.readFile(new URL('../src/App.jsx', import.meta.url), 'utf8');
    assert.match(appSource, /isProtectedRoute\s*&&\s*\(loading\s*\|\|\s*!config\?\.configLoaded\)/);

    const homeSource = await fs.readFile(new URL('../src/pages/Home.jsx', import.meta.url), 'utf8');
    const seoMatches = homeSource.match(/<SEO\b/g) || [];
    assert.equal(seoMatches.length, 1);
    const seoIndex = homeSource.indexOf('<SEO');
    const mainIndex = homeSource.indexOf('<main className="container');
    assert.ok(seoIndex !== -1 && seoIndex < mainIndex);

    const staticSitemap = await fs.readFile(new URL('../public/sitemap-static.xml', import.meta.url), 'utf8');
    assert.match(staticSitemap, /https:\/\/noteground\.in\/bounties<\/loc>/);
    assert.match(staticSitemap, /https:\/\/noteground\.in\/workspace\/pdf-viewer<\/loc>/);
});
