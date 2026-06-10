import { WORKSPACE_TOOLS, SITE_NAME, DEFAULT_TITLE, DEFAULT_DESC, DEFAULT_IMAGE, handleRewriter, buildCachedResponse } from '../_shared';

export async function onRequest(context) {
  const { request, env, params } = context;

  // env.ASSETS.fetch needs the root pretty path to resolve index.html
  const url = new URL('/', request.url);
  const response = await env.ASSETS.fetch(url);

  // Catch-all params in Pages Functions are arrays
  const tool = params.tool ? (Array.isArray(params.tool) ? params.tool[0] : params.tool) : null;

  let title = DEFAULT_TITLE;
  let desc = DEFAULT_DESC;
  const ogImage = DEFAULT_IMAGE;

  if (tool) {
    const toolInfo = WORKSPACE_TOOLS[tool];
    if (toolInfo) {
      title = `${toolInfo.title} | ${SITE_NAME}`;
      desc = toolInfo.description;
    } else if (tool === 'workspace') {
      title = `Student Workspace - Free Academic Tools | ${SITE_NAME}`;
      desc = `Access free student tools on Noteground: merge, split, compress, watermark PDFs, convert images, build resumes, scan documents, and more.`;
    }
  } else {
    title = `Student Workspace - Free Academic Tools | ${SITE_NAME}`;
    desc = `Access free student tools on Noteground: merge, split, compress, watermark PDFs, convert images, build resumes, scan documents, and more.`;
  }

  const metadata = { title, desc, ogImage };
  const rewrittenResponse = handleRewriter(response, metadata, request.url);

  // Cache static workspace tools for 24 hours at edge
  return buildCachedResponse(rewrittenResponse, 86400);
}
