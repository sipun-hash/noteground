import { fetchNoteMetadata, handleRewriter, buildCachedResponse } from '../_shared';

export async function onRequest(context) {
  const { request, env, params } = context;

  // Resolve index.html by fetching the pretty root path
  const url = new URL('/', request.url);
  const response = await env.ASSETS.fetch(url);

  const slug = params.slug ? (Array.isArray(params.slug) ? params.slug[0] : params.slug) : null;

  const metadata = await fetchNoteMetadata({ slug });
  const rewrittenResponse = handleRewriter(response, metadata, request.url);

  // Cache note pages for 1 hour at edge (stale-while-revalidate handles dynamic updates)
  return buildCachedResponse(rewrittenResponse, 3600);
}
