/**
 * api/sitemap-notes.js
 * Vercel Serverless Function
 *
 * Served at: GET /sitemap-notes.xml  (rewritten via vercel.json)
 * Queries Firestore REST API → returns a live XML sitemap
 * for every published note on noteground.in
 */

const BASE_URL = 'https://noteground.in';
const PROJECT_ID = 'notes-64721';

// ── Firestore REST (no Admin SDK needed) ──────────────────────
async function fetchPublishedNotes() {
  const endpoint =
    `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}` +
    `/databases/(default)/documents/notes` +
    `?pageSize=1000&fields=documents.name,documents.fields.updatedAt,documents.fields.createdAt,documents.fields.slug`;

  const res = await fetch(endpoint);
  if (!res.ok) throw new Error(`Firestore REST error: ${res.status}`);
  const data = await res.json();

  return (data.documents || []).map((d) => {
    const id = d.name.split('/').pop();
    const slug = d.fields?.slug?.stringValue || id;
    const raw =
      d.fields?.updatedAt?.timestampValue ||
      d.fields?.createdAt?.timestampValue ||
      new Date().toISOString();
    return { slug, lastmod: raw.split('T')[0] };
  });
}

// ── XML builder ───────────────────────────────────────────────
function buildSitemap(notes) {
  const urls = notes
    .map(
      ({ slug, lastmod }) => `
  <url>
    <loc>${BASE_URL}/notes/${slug}</loc>
    <lastmod>${lastmod}</lastmod>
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
    http://www.sitemaps.org/schemas/sitemap/0.9/sitemap.xsd">
${urls}
</urlset>`;
}

// ── Vercel handler ────────────────────────────────────────────
export default async function handler(req, res) {
  try {
    const notes = await fetchPublishedNotes();
    const xml = buildSitemap(notes);

    // Cache 12 h on CDN, serve stale for up to 24 h while revalidating
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader(
      'Cache-Control',
      'public, s-maxage=43200, stale-while-revalidate=86400'
    );
    res.status(200).send(xml);
  } catch (err) {
    console.error('[sitemap-notes]', err.message);
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.status(200).send(
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>'
    );
  }
}
