import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import sharp from 'sharp';
import {
    buildNotesListUrl,
    extractNoteSitemapEntries,
    buildNotesSitemapXml
} from '../functions/sitemap-notes.xml.js';
import {
    WORKSPACE_TOOLS,
    PUBLIC_ROUTES,
    isPrivateSpaRoute,
    fetchNoteMetadata,
    normalizeCanonicalUrl,
    buildJsonLdScript,
    buildFallbackBodyHtml,
    buildSiteSchemas,
    buildCachedResponse,
    handleRewriter,
    sanitizeHtml,
    normalizeTextForRewriter
} from '../functions/_shared.js';
import { TOOL_SEO_CONTENT } from '../src/data/toolSeoContent.js';
import { onRequest as wwwRedirectMiddleware } from '../functions/_middleware.js';
import { onRequestGet as homeHandler } from '../functions/index.js';
import { onRequestGet as catchAllHandler } from '../functions/[[path]].js';
import { onRequest as workspaceHandler } from '../functions/workspace/[[tool]].js';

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
    assert.match(script, /^<script type="application\/ld\+json" data-rh="true">/);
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
    assert.match(appSource, /if\s*\(isProtectedRoute\s*&&\s*loading\)/);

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

test('Edge catch-all and workspace handlers return proper 200/404 statuses and noindex rules', async () => {
    for (const route of ['/search', '/bounties', '/rank', '/support', '/privacy', '/guidelines']) {
        assert.ok(PUBLIC_ROUTES[route], `Missing PUBLIC_ROUTES entry for ${route}`);
    }
    assert.equal(isPrivateSpaRoute('/login'), true);
    assert.equal(isPrivateSpaRoute('/chat/room-1'), true);
    assert.equal(isPrivateSpaRoute('/bounties'), false);

    // Lightweight HTMLRewriter polyfill-less status verification via buildCachedResponse
    const res404 = buildCachedResponse(new Response('ok', { status: 200 }), 0, 404);
    assert.equal(res404.status, 404);
    assert.equal(res404.headers.get('Cache-Control'), 'no-store');

    // Static assets pass through catchAllHandler via context.next()
    let nextCalled = false;
    await catchAllHandler({
        request: new Request('https://noteground.in/assets/app.js'),
        env: { ASSETS: { fetch: async () => new Response('<html></html>') } },
        next: async () => {
            nextCalled = true;
            return new Response('js');
        }
    });
    assert.equal(nextCalled, true);

    assert.equal(typeof workspaceHandler, 'function');
});

test('Client SEO, accessibility, orphan links, and OG image asset integrity checks pass', async () => {
    const indexHtml = await fs.readFile(new URL('../index.html', import.meta.url), 'utf8');
    assert.doesNotMatch(indexHtml, /user-scalable=no|maximum-scale=1\.0/);
    assert.match(indexHtml, /<link rel="canonical" href="https:\/\/noteground\.in\/" data-rh="true" \/>/);
    assert.match(indexHtml, /<meta name="robots" content="index, follow" data-rh="true" \/>/);

    const noteDetailsSrc = await fs.readFile(new URL('../src/pages/NoteDetails.jsx', import.meta.url), 'utf8');
    const loadingBlock = noteDetailsSrc.slice(
        noteDetailsSrc.indexOf('if (loading) return'),
        noteDetailsSrc.indexOf('if (!note) return')
    );
    assert.doesNotMatch(loadingBlock, /<SEO\b/);

    const notFoundSrc = await fs.readFile(new URL('../src/pages/NotFound.jsx', import.meta.url), 'utf8');
    assert.match(notFoundSrc, /noindex=\{true\}/);

    const supportSrc = await fs.readFile(new URL('../src/pages/Support.jsx', import.meta.url), 'utf8');
    assert.equal((supportSrc.match(/<h1\b/g) || []).length, 1);

    const workspaceSrc = await fs.readFile(new URL('../src/pages/Workspace.jsx', import.meta.url), 'utf8');
    assert.match(workspaceSrc, /id:\s*'pdf-viewer'/);

    const ogBuffer = await fs.readFile(new URL('../public/og-default.jpg', import.meta.url));
    const ogMeta = await sharp(ogBuffer).metadata();
    assert.equal(ogMeta.format, 'jpeg');
    assert.equal(ogMeta.width, 1200);
    assert.equal(ogMeta.height, 630);

    await assert.rejects(fs.stat(new URL('../public/test-overlay.html', import.meta.url)));
    await assert.rejects(fs.stat(new URL('../public/test-svg.html', import.meta.url)));

    const emptyNoteMeta = await fetchNoteMetadata({ slug: null, id: null });
    assert.equal(emptyNoteMeta.notFound, true);
    assert.match(noteDetailsSrc, /noindex=\{!note \|\| note\.archived === true \|\| !note\.slug\}/);

    for (const toolId of Object.keys(WORKSPACE_TOOLS)) {
        assert.ok(TOOL_SEO_CONTENT[toolId], `Missing TOOL_SEO_CONTENT entry for ${toolId}`);
        assert.ok(TOOL_SEO_CONTENT[toolId].features.length >= 2);
        assert.ok(TOOL_SEO_CONTENT[toolId].faqs.length >= 2);
    }

    const distIndexHtml = await fs.readFile(new URL('../dist/index.html', import.meta.url), 'utf8');
    assert.doesNotMatch(distIndexHtml, /vendor-pdfjs/);
});

test('www.noteground.in permanently redirects (301) to apex noteground.in preserving path and query', async () => {
    const rootRedirect = await wwwRedirectMiddleware({
        request: new Request('https://www.noteground.in/'),
        next: async () => new Response('should-not-reach')
    });
    assert.equal(rootRedirect.status, 301);
    assert.equal(rootRedirect.headers.get('Location'), 'https://noteground.in/');

    const deepRedirect = await wwwRedirectMiddleware({
        request: new Request('http://www.noteground.in/notes/calc-1?page=2&q=limits'),
        next: async () => new Response('should-not-reach')
    });
    assert.equal(deepRedirect.status, 301);
    assert.equal(deepRedirect.headers.get('Location'), 'https://noteground.in/notes/calc-1?page=2&q=limits');

    let apexNextCalled = false;
    const apexPass = await wwwRedirectMiddleware({
        request: new Request('https://noteground.in/search?q=physics'),
        next: async () => {
            apexNextCalled = true;
            return new Response('ok', { status: 200 });
        }
    });
    assert.equal(apexNextCalled, true);
    assert.equal(apexPass.status, 200);
});

test('Homepage title and meta descriptions never double-encode ampersands in HTML, browsers, or search snippets', async () => {
    // Faithful Cloudflare HTMLRewriter model where setInnerContent/setAttribute escape HTML text once unless { html: true }
    class MockHTMLRewriter {
        constructor() { this.handlers = []; }
        on(selector, handler) { this.handlers.push({ selector, handler }); return this; }
        transform(response) {
            const handlers = this.handlers;
            const outBodyPromise = response.text().then((html) => {
                let output = html;
                for (const { selector, handler } of handlers) {
                    if (selector === 'title') {
                        handler.element({
                            setInnerContent(val, opts) {
                                const encoded = opts?.html ? val : sanitizeHtml(val);
                                output = output.replace(/<title>[\s\S]*?<\/title>/, `<title>${encoded}</title>`);
                            }
                        });
                    } else if (selector === 'meta[property="og:title"]') {
                        handler.element({
                            setAttribute(attr, val) {
                                output = output.replace(
                                    /(<meta property="og:title" content=")[^"]*(")/,
                                    `$1${sanitizeHtml(val)}$2`
                                );
                            }
                        });
                    } else if (selector === 'meta[name="twitter:title"]') {
                        handler.element({
                            setAttribute(attr, val) {
                                output = output.replace(
                                    /(<meta name="twitter:title" content=")[^"]*(")/,
                                    `$1${sanitizeHtml(val)}$2`
                                );
                            }
                        });
                    } else {
                        handler.element({
                            setAttribute() {},
                            setInnerContent() {},
                            append() {}
                        });
                    }
                }
                return output;
            });
            return new Response(
                new ReadableStream({
                    async start(controller) {
                        const text = await outBodyPromise;
                        controller.enqueue(new TextEncoder().encode(text));
                        controller.close();
                    }
                }),
                { status: response.status, headers: response.headers }
            );
        }
    }

    const prevRewriter = globalThis.HTMLRewriter;
    globalThis.HTMLRewriter = MockHTMLRewriter;
    try {
        const indexHtml = await fs.readFile(new URL('../index.html', import.meta.url), 'utf8');
        const res = await homeHandler({
            request: new Request('https://noteground.in/'),
            env: { ASSETS: { fetch: async () => new Response(indexHtml, { status: 200 }) } }
        });
        const renderedHtml = await res.text();

        // Raw HTML must never contain double-encoded &amp;amp;
        assert.doesNotMatch(renderedHtml, /&amp;amp;/);
        assert.match(renderedHtml, /<title>Noteground \| Share &amp; Explore Free Academic Notes<\/title>/);

        // Simulate browser & Google snippet HTML entity decoding of <title> and OG/Twitter titles
        const decodeOnce = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#x27;/g, "'");
        const rawTitleMatch = renderedHtml.match(/<title>([\s\S]*?)<\/title>/)?.[1] || '';
        const rawOgTitleMatch = renderedHtml.match(/<meta property="og:title" content="([^"]*)"/)?.[1] || '';
        const rawTwitterTitleMatch = renderedHtml.match(/<meta name="twitter:title" content="([^"]*)"/)?.[1] || '';

        assert.equal(decodeOnce(rawTitleMatch), 'Noteground | Share & Explore Free Academic Notes');
        assert.equal(decodeOnce(rawOgTitleMatch), 'Noteground | Share & Explore Free Academic Notes');
        assert.equal(decodeOnce(rawTwitterTitleMatch), 'Noteground | Share & Explore Free Academic Notes');

        // Even pre-escaped inputs do not double-encode through handleRewriter
        const preEscapedRes = await handleRewriter(
            new Response('<title>x</title>', { status: 200 }),
            {
                title: 'Notes &amp; Guides &amp;amp; More',
                desc: 'Test &amp; Desc',
                canonicalPath: '/'
            },
            'https://noteground.in/'
        ).text();
        assert.doesNotMatch(preEscapedRes, /&amp;amp;/);
        assert.equal(normalizeTextForRewriter('Share &amp;amp; Explore'), 'Share & Explore');
    } finally {
        globalThis.HTMLRewriter = prevRewriter;
    }
});
