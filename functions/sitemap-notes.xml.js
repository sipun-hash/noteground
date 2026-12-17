/**
 * functions/sitemap-notes.xml.js
 * Cloudflare Pages Function
 *
 * Route: GET /sitemap-notes.xml (auto-routed by filename)
 * Queries Firestore REST API with valid mask.fieldPaths + pagination -> returns live XML sitemap
 * for every published note on noteground.in.
 */

import { SECURITY_HEADERS } from './_shared.js';

const BASE_URL = 'https://noteground.in';
const PROJECT_ID = 'notes-64721';
const MAX_PAGES = 40;

export function buildNotesListUrl(pageToken = '') {
  const params = new URLSearchParams({ pageSize: '1000' });
  ['slug', 'updatedAt', 'createdAt', 'archived'].forEach((field) => {
    params.append('mask.fieldPaths', field);
  });
  if (pageToken) {
    params.set('pageToken', pageToken);
  }
  return `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/notes?${params.toString()}`;
}

export function extractNoteSitemapEntries(documents = []) {
  return (Array.isArray(documents) ? documents : [])
    .filter((d) => {
      const isArchived = d?.fields?.archived?.booleanValue === true;
      const slug = d?.fields?.slug?.stringValue;
      return !isArchived && typeof slug === 'string' && slug.trim().length > 0;
    })
    .map((d) => {
      const slug = d.fields.slug.stringValue.trim();
      const raw =
        d.fields?.updatedAt?.timestampValue ||
        d.fields?.createdAt?.timestampValue ||
        new Date().toISOString();
      return { slug, lastmod: String(raw).split('T')[0] };
    });
}

async function fetchPublishedNotes() {
  const allEntries = [];
  let pageToken = '';
  let page = 0;

  while (page < MAX_PAGES) {
    const endpoint = buildNotesListUrl(pageToken);
    const res = await fetch(endpoint);
    if (!res.ok) {
      throw new Error(`Firestore REST error: ${res.status}`);
    }
    const data = await res.json();
    allEntries.push(...extractNoteSitemapEntries(data.documents));

    if (!data.nextPageToken) break;
    pageToken = data.nextPageToken;
    page += 1;
  }

  return allEntries;
}

export function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildNotesSitemapXml(notes) {
  const urls = (Array.isArray(notes) ? notes : [])
    .map(
      ({ slug, lastmod }) => `
  <url>
    <loc>${BASE_URL}/notes/${escapeXml(encodeURIComponent(slug))}</loc>
    <lastmod>${escapeXml(lastmod)}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>`
    )
    .join('');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset
  xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://www.sitemaps.org/schemas/sitemap/0.9
    http://www.sitemaps.org/schemas/sitemap/0.9/sitemap.xsd">${urls}
</urlset>`;
}

export async function onRequestGet() {
  try {
    const notes = await fetchPublishedNotes();
    const xml = buildNotesSitemapXml(notes);

    return new Response(xml, {
      headers: {
        ...SECURITY_HEADERS,
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, s-maxage=43200, stale-while-revalidate=86400',
      },
    });
  } catch (err) {
    console.error('[sitemap-notes]', err.message);
    return new Response(
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>',
      {
        status: 503,
        headers: {
          ...SECURITY_HEADERS,
          'Content-Type': 'application/xml; charset=utf-8',
          'Cache-Control': 'no-store',
        },
      }
    );
  }
}
