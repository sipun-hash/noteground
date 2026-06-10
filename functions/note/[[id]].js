import { fetchNoteMetadata, handleRewriter, buildCachedResponse } from '../_shared';

export async function onRequest(context) {
  const { request, env, params } = context;

  // Resolve index.html by fetching the pretty root path
  const url = new URL('/', request.url);
  const response = await env.ASSETS.fetch(url);

  const id = params.id ? (Array.isArray(params.id) ? params.id[0] : params.id) : null;

  const metadata = await fetchNoteMetadata({ id });
  const rewrittenResponse = handleRewriter(response, metadata, request.url);

  // Cache note pages for 1 hour at edge
  return buildCachedResponse(rewrittenResponse, 3600);
}
