 /**
 * functions/sitemap-notes.xml.js
 * Cloudflare Pages Function
 *
 * Route: GET /sitemap-notes.xml  (auto-routed by filename)
 * Queries Firestore REST API → returns a live XML sitemap
 * for every published note on noteground.in
 *
 * Uses the standard Web Request/Response API (not Node.js req/res).
 */

const BASE_URL    = 'https://noteground.in';
const PROJECT_ID  = 'notes-64721';

// ── Firestore REST (no Admin SDK needed) ─────────────────────────────────────
async function fetchPublishedNotes() {
  const endpoint =
    `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}` +
    `/databases/(default)/documents/notes` +
    `?pageSize=1000&fields=documents.name,documents.fields.updatedAt,documents.fields.createdAt,documents.fields.slug,documents.fields.archived`;

  const res = await fetch(endpoint);
  if (!res.ok) throw new Error(`Firestore REST error: ${res.status}`);
  const data = await res.json();

  return (data.documents || [])
    .filter((d) => {
      // Exclude archived notes — they show "Not found" to users and cause soft 404s
      const isArchived = d.fields?.archived?.booleanValue === true;
      // Exclude notes without a slug — they are legacy/incomplete records
      const hasSlug = !!d.fields?.slug?.stringValue;
      return !isArchived && hasSlug;
    })
    .map((d) => {
      const slug = d.fields.slug.stringValue;
      const raw =
        d.fields?.updatedAt?.timestampValue ||
        d.fields?.createdAt?.timestampValue ||
        new Date().toISOString();
      return { slug, lastmod: raw.split('T')[0] };
    });
}

// ── XML builder ───────────────────────────────────────────────────────────────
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

// ── Cloudflare Pages Function handler ────────────────────────────────────────
export async function onRequestGet() {
  try {
    const notes = await fetchPublishedNotes();
    const xml   = buildSitemap(notes);

    return new Response(xml, {
      headers: {
        'Content-Type':  'application/xml; charset=utf-8',
        // Cache 12 h on CDN, serve stale for up to 24 h while revalidating
        'Cache-Control': 'public, s-maxage=43200, stale-while-revalidate=86400',
      },
    });
  } catch (err) {
    console.error('[sitemap-notes]', err.message);
    return new Response(
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>',
      { headers: { 'Content-Type': 'application/xml; charset=utf-8' } }
    );
  }
}
