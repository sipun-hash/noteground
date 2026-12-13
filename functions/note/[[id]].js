import {
  BASE_URL,
  fetchNoteMetadata,
  buildSiteSchemas,
  buildFallbackBodyHtml,
  handleRewriter,
  buildCachedResponse
} from '../_shared';

export async function onRequest(context) {
  const { request, env, params } = context;
  const id = params.id ? (Array.isArray(params.id) ? params.id[0] : params.id) : null;

  const metadata = await fetchNoteMetadata({ id });

  // Issue a real HTTP 301 redirect to the canonical /notes/:slug URL when slug exists
  if (metadata.slug) {
    return Response.redirect(`${BASE_URL}/notes/${encodeURIComponent(metadata.slug)}`, 301);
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

  const enrichedMeta = {
    ...metadata,
    noindex: true,
    schemas: buildSiteSchemas(),
    fallbackHtml
  };

  const rewrittenResponse = handleRewriter(response, enrichedMeta, request.url);
  return buildCachedResponse(rewrittenResponse, metadata.notFound ? 0 : 1800);
}
