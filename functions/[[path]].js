import {
  BASE_URL,
  SITE_NAME,
  DEFAULT_TITLE,
  DEFAULT_DESC,
  DEFAULT_IMAGE,
  PUBLIC_ROUTES,
  isPrivateSpaRoute,
  buildSiteSchemas,
  buildFallbackBodyHtml,
  handleRewriter,
  buildCachedResponse
} from './_shared.js';

const STATIC_ASSET_EXT_RE = /\.(js|mjs|css|png|jpe?g|webp|svg|ico|json|xml|txt|woff2?|ttf|eot|map|pdf|webmanifest)$/i;

export async function onRequestGet(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const rawPath = url.pathname || '/';
  const cleanPath = rawPath.length > 1 ? rawPath.replace(/\/+$/, '') || '/' : '/';

  // Let static assets, service worker, manifest, sitemaps, and icons pass directly to static hosting
  if (cleanPath.startsWith('/assets/') || STATIC_ASSET_EXT_RE.test(cleanPath)) {
    return context.next();
  }

  const assetUrl = new URL('/', request.url);
  const response = await env.ASSETS.fetch(assetUrl);

  const publicRoute = PUBLIC_ROUTES[cleanPath];
  if (publicRoute) {
    const isSearchWithQuery = cleanPath === '/search' && Boolean(url.searchParams.get('q')?.trim());
    const canonicalUrl = `${BASE_URL}${cleanPath}`;
    const fallbackHtml = buildFallbackBodyHtml({
      h1: publicRoute.h1,
      description: publicRoute.description,
      items: publicRoute.items,
      links: publicRoute.links
    });
    const schemas = [
      ...buildSiteSchemas(),
      {
        '@type': cleanPath === '/search' ? 'SearchResultsPage' : 'WebPage',
        name: publicRoute.title,
        description: publicRoute.description,
        url: canonicalUrl
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: SITE_NAME, item: `${BASE_URL}/` },
          { '@type': 'ListItem', position: 2, name: publicRoute.h1, item: canonicalUrl }
        ]
      }
    ];

    const rewritten = handleRewriter(
      response,
      {
        title: publicRoute.title,
        desc: publicRoute.description,
        ogImage: DEFAULT_IMAGE,
        canonicalPath: cleanPath,
        noindex: isSearchWithQuery,
        schemas,
        fallbackHtml
      },
      request.url
    );
    return buildCachedResponse(rewritten, isSearchWithQuery ? 0 : 3600);
  }

  if (isPrivateSpaRoute(cleanPath)) {
    const rewritten = handleRewriter(
      response,
      {
        title: DEFAULT_TITLE,
        desc: DEFAULT_DESC,
        ogImage: DEFAULT_IMAGE,
        canonicalPath: cleanPath,
        noindex: true,
        schemas: buildSiteSchemas()
      },
      request.url
    );
    return buildCachedResponse(rewritten, 0);
  }

  // Unknown route -> true HTTP 404 + noindex (no Soft 404)
  const notFoundDesc = 'The page you are looking for does not exist on Noteground. Return home to browse free academic notes and PDF tools.';
  const rewritten = handleRewriter(
    response,
    {
      title: `404 - Page Not Found | ${SITE_NAME}`,
      desc: notFoundDesc,
      ogImage: DEFAULT_IMAGE,
      canonicalPath: cleanPath,
      noindex: true,
      schemas: buildSiteSchemas(),
      fallbackHtml: buildFallbackBodyHtml({
        h1: '404 — Page Not Found',
        description: notFoundDesc,
        links: [
          { href: '/', label: 'Noteground Home' },
          { href: '/search', label: 'Search Notes' },
          { href: '/workspace', label: 'PDF Workspace' }
        ]
      })
    },
    request.url
  );
  return buildCachedResponse(rewritten, 0, 404);
}
