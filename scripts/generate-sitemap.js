/**
 * scripts/generate-sitemap.js
 * Runs at build time to auto-generate public/sitemap-static.xml
 * covering all static + tool pages on noteground.in
 *
 * Usage: node scripts/generate-sitemap.js   (or wired into "prebuild")
 */

import { writeFileSync, mkdirSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const BASE_URL = 'https://noteground.in';
// Use an explicit release date for static routes rather than shifting lastmod on every build
const STATIC_LASTMOD = process.env.SITEMAP_LASTMOD || '2026-12-14';

// ── Static routes ─────────────────────────────────────────────
// priority: 1.0 = most important, 0.5 = normal, 0.3 = low
const STATIC_PAGES = [
  { path: '/', changefreq: 'daily', priority: '1.0' },
  { path: '/search', changefreq: 'daily', priority: '0.9' },
  { path: '/bounties', changefreq: 'daily', priority: '0.8' },
  { path: '/rank', changefreq: 'daily', priority: '0.8' },
  { path: '/workspace', changefreq: 'weekly', priority: '0.8' },
  { path: '/support', changefreq: 'monthly', priority: '0.5' },
  { path: '/privacy', changefreq: 'monthly', priority: '0.4' },
  { path: '/guidelines', changefreq: 'monthly', priority: '0.5' },
  // ── Tool pages ─────────────────────────────────────
  { path: '/workspace/pdf-viewer', changefreq: 'monthly', priority: '0.7' },
  { path: '/workspace/pdf-merge', changefreq: 'monthly', priority: '0.7' },
  { path: '/workspace/pdf-split', changefreq: 'monthly', priority: '0.7' },
  { path: '/workspace/pdf-rearrange', changefreq: 'monthly', priority: '0.7' },
  { path: '/workspace/pdf-to-img', changefreq: 'monthly', priority: '0.7' },
  { path: '/workspace/img-to-pdf', changefreq: 'monthly', priority: '0.7' },
  { path: '/workspace/scanner', changefreq: 'monthly', priority: '0.7' },
  { path: '/workspace/micro-pdf', changefreq: 'monthly', priority: '0.7' },
  { path: '/workspace/img-compressor', changefreq: 'monthly', priority: '0.7' },
  { path: '/workspace/pdf-compressor', changefreq: 'monthly', priority: '0.7' },
  { path: '/workspace/pdf-unlock', changefreq: 'monthly', priority: '0.7' },
  { path: '/workspace/pdf-protect', changefreq: 'monthly', priority: '0.7' },
  { path: '/workspace/pdf-watermark', changefreq: 'monthly', priority: '0.7' },
  { path: '/workspace/pdf-crop', changefreq: 'monthly', priority: '0.7' },
];

// ── XML builder ───────────────────────────────────────────────
const urlEntry = ({ path, changefreq, priority }) => `
  <url>
    <loc>${BASE_URL}${path}</loc>
    <lastmod>${STATIC_LASTMOD}</lastmod>
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>
  </url>`;

const sitemapXML = `<?xml version="1.0" encoding="UTF-8"?>
<urlset
  xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://www.sitemaps.org/schemas/sitemap/0.9
    http://www.sitemaps.org/schemas/sitemap/0.9/sitemap.xsd">
${STATIC_PAGES.map(urlEntry).join('')}
</urlset>
`;

// ── Sitemap Index (points to static + dynamic sitemaps) ───────
const sitemapIndex = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <sitemap>
    <loc>${BASE_URL}/sitemap-static.xml</loc>
    <lastmod>${STATIC_LASTMOD}</lastmod>
  </sitemap>
  <sitemap>
    <loc>${BASE_URL}/sitemap-notes.xml</loc>
    <lastmod>${STATIC_LASTMOD}</lastmod>
  </sitemap>
</sitemapindex>
`;

// ── Write files ────────────────────────────────────────────────
const publicDir = resolve(__dirname, '../public');
mkdirSync(publicDir, { recursive: true });

writeFileSync(resolve(publicDir, 'sitemap-static.xml'), sitemapXML.trimStart());
writeFileSync(resolve(publicDir, 'sitemap.xml'), sitemapIndex.trimStart());

console.log('✅ sitemap-static.xml generated (' + STATIC_PAGES.length + ' URLs)');
console.log('✅ sitemap.xml generated');
