import {
  BASE_URL,
  fetchNoteMetadata,
  buildSiteSchemas,
  buildFallbackBodyHtml,
  handleRewriter,
  buildCachedResponse,
  SECURITY_HEADERS
} from '../_shared.js';

export async function onRequest(context) {
  const { request, env, params } = context;
  const idSegments = Array.isArray(params.id)
    ? params.id.filter(Boolean)
    : params.id
      ? [params.id]
      : [];
  const id = idSegments.length === 1 ? idSegments[0] : null;

  const metadata = await fetchNoteMetadata({ id });

  // Issue a real HTTP 301 redirect to the canonical /notes/:slug URL when slug exists
  if (metadata.slug) {
    return new Response(null, {
      status: 301,
      headers: {
        ...SECURITY_HEADERS,
        Location: `${BASE_URL}/notes/${encodeURIComponent(metadata.slug)}`,
        'Cache-Control': 'public, max-age=86400'
      }
    });
  }

  const url = new URL('/', request.url);
  const response = await env.ASSETS.fetch(url);

  const fallbackHtml = buildFallbackBodyHtml({
    h1: metadata.noteDetails?.noteTitle || metadata.title,
    description: metadata.desc,
    links: [
      { href: '/', label: 'Browse Notes on Noteground' },
      { href: '/search', label: 'Search Notes' }
    ]
  });

  const isTransientMiss = !metadata.noteDetails && !metadata.notFound;
  const enrichedMeta = {
    ...metadata,
    noindex: !isTransientMiss,
    schemas: buildSiteSchemas(),
    fallbackHtml
  };

  const rewrittenResponse = handleRewriter(response, enrichedMeta, request.url);
  return buildCachedResponse(
    rewrittenResponse,
    metadata.notFound || isTransientMiss ? 0 : 1800,
    metadata.notFound ? 404 : isTransientMiss ? 503 : null
  );
}
