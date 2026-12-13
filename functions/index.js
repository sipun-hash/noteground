import {
  BASE_URL,
  SITE_NAME,
  DEFAULT_TITLE,
  DEFAULT_DESC,
  DEFAULT_IMAGE,
  buildSiteSchemas,
  buildFallbackBodyHtml,
  handleRewriter,
  buildCachedResponse
} from './_shared';

export async function onRequestGet(context) {
  const { request, env } = context;
  const assetUrl = new URL('/', request.url);
  const response = await env.ASSETS.fetch(assetUrl);

  const fallbackHtml = buildFallbackBodyHtml({
    h1: `${SITE_NAME} — Free Academic Notes & Student PDF Workspace`,
    description: DEFAULT_DESC,
    items: [
      'Browse and download verified Mathematics, Physics, Chemistry, Engineering, and Computer Science notes.',
      'Free client-side PDF tools: PDF Viewer & Annotator, PDF Compressor, Merge, Split, Watermark, Protect, Unlock, and Scanner.'
    ],
    links: [
      { href: '/search', label: 'Search Notes' },
      { href: '/workspace', label: 'PDF Workspace' },
      { href: '/workspace/pdf-viewer', label: 'PDF Viewer' },
      { href: '/workspace/pdf-compressor', label: 'Compress PDF' },
      { href: '/bounties', label: 'Note Requests' },
      { href: '/rank', label: 'Leaderboard' }
    ]
  });

  const metadata = {
    title: DEFAULT_TITLE,
    desc: DEFAULT_DESC,
    ogImage: DEFAULT_IMAGE,
    canonicalPath: '/',
    schemas: [
      ...buildSiteSchemas(),
      {
        '@type': 'CollectionPage',
        name: DEFAULT_TITLE,
        description: DEFAULT_DESC,
        url: `${BASE_URL}/`
      }
    ],
    fallbackHtml
  };

  const rewritten = handleRewriter(response, metadata, request.url);
  return buildCachedResponse(rewritten, 3600);
}
