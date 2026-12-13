import {
  BASE_URL,
  WORKSPACE_TOOLS,
  SITE_NAME,
  DEFAULT_IMAGE,
  buildSiteSchemas,
  buildFallbackBodyHtml,
  handleRewriter,
  buildCachedResponse
} from '../_shared';

export async function onRequest(context) {
  const { request, env, params } = context;
  const url = new URL('/', request.url);
  const response = await env.ASSETS.fetch(url);

  const tool = params.tool ? (Array.isArray(params.tool) ? params.tool[0] : params.tool) : null;
  const toolInfo = tool ? WORKSPACE_TOOLS[tool] : null;

  const isSpecificTool = Boolean(toolInfo);
  const title = isSpecificTool
    ? `${toolInfo.title} | ${SITE_NAME}`
    : `Student Workspace - Free Online PDF & Academic Tools | ${SITE_NAME}`;
  const desc = isSpecificTool
    ? toolInfo.description
    : 'Access free client-side PDF tools on Noteground: merge, split, compress, annotate, watermark, protect, unlock PDFs, scan notes, and build resumes.';

  const pagePath = isSpecificTool ? `/workspace/${tool}` : '/workspace';
  const siblingLinks = Object.entries(WORKSPACE_TOOLS)
    .filter(([key]) => key !== tool)
    .slice(0, 6)
    .map(([key, info]) => ({ href: `/workspace/${key}`, label: info.title.split(' - ')[0] }));

  const fallbackHtml = buildFallbackBodyHtml({
    h1: title.replace(` | ${SITE_NAME}`, ''),
    description: desc,
    items: isSpecificTool
      ? toolInfo.features || []
      : Object.values(WORKSPACE_TOOLS).map((t) => `${t.title.split(' - ')[0]}: ${t.description}`),
    links: [
      { href: '/', label: 'Noteground Home' },
      { href: '/workspace', label: 'All PDF Tools' },
      ...siblingLinks
    ]
  });

  const schemas = [
    ...buildSiteSchemas(),
    {
      '@type': 'SoftwareApplication',
      name: title.replace(` | ${SITE_NAME}`, ''),
      applicationCategory: 'UtilitiesApplication',
      operatingSystem: 'Any',
      url: `${BASE_URL}${pagePath}`,
      description: desc,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      publisher: { '@type': 'Organization', name: SITE_NAME, url: BASE_URL }
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: SITE_NAME, item: `${BASE_URL}/` },
        { '@type': 'ListItem', position: 2, name: 'Workspace', item: `${BASE_URL}/workspace` },
        ...(isSpecificTool
          ? [{ '@type': 'ListItem', position: 3, name: toolInfo.title.split(' - ')[0], item: `${BASE_URL}/workspace/${tool}` }]
          : [])
      ]
    }
  ];

  const rewrittenResponse = handleRewriter(
    response,
    {
      title,
      desc,
      ogImage: DEFAULT_IMAGE,
      canonicalPath: pagePath,
      schemas,
      fallbackHtml
    },
    request.url
  );

  return buildCachedResponse(rewrittenResponse, 86400);
}
