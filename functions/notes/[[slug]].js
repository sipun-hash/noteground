import {
  BASE_URL,
  SITE_NAME,
  fetchNoteMetadata,
  buildSiteSchemas,
  buildFallbackBodyHtml,
  handleRewriter,
  buildCachedResponse
} from '../_shared';

export async function onRequest(context) {
  const { request, env, params } = context;
  const url = new URL('/', request.url);
  const response = await env.ASSETS.fetch(url);

  const slug = params.slug ? (Array.isArray(params.slug) ? params.slug[0] : params.slug) : null;
  const metadata = await fetchNoteMetadata({ slug });
  const canonicalUrl = `${BASE_URL}/notes/${encodeURIComponent(slug || '')}`;

  const d = metadata.noteDetails;
  const fallbackHtml = d
    ? buildFallbackBodyHtml({
        h1: d.noteTitle,
        description: d.noteDesc || metadata.desc,
        items: [
          d.noteSubject ? `Subject: ${d.noteSubject}` : '',
          `Shared by: ${d.authorName}`,
          ...d.headings.slice(0, 5),
          ...d.keywords.slice(0, 6)
        ].filter(Boolean),
        links: [
          { href: '/', label: 'More Notes on Noteground' },
          d.noteSubject ? { href: `/search?q=${encodeURIComponent(d.noteSubject)}`, label: `Browse ${d.noteSubject}` } : null,
          { href: '/workspace', label: 'Free PDF Tools' }
        ].filter(Boolean)
      })
    : buildFallbackBodyHtml({
        h1: 'Note Not Found | Noteground',
        description: 'Explore free student notes on Noteground.',
        links: [{ href: '/', label: 'Browse Noteground' }]
      });

  const schemas = [
    ...buildSiteSchemas(),
    d
      ? {
          '@type': 'LearningResource',
          name: d.noteTitle,
          description: metadata.desc,
          url: canonicalUrl,
          image: metadata.ogImage,
          learningResourceType: 'Notes',
          educationalUse: 'Study Material',
          encodingFormat: 'application/pdf',
          isAccessibleForFree: true,
          ...(d.noteSubject ? { about: d.noteSubject } : {}),
          ...(d.createdAt ? { datePublished: d.createdAt } : {}),
          author: { '@type': 'Person', name: d.authorName },
          publisher: { '@type': 'Organization', name: SITE_NAME, url: BASE_URL }
        }
      : null,
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: SITE_NAME, item: `${BASE_URL}/` },
        ...(d?.noteSubject
          ? [{ '@type': 'ListItem', position: 2, name: d.noteSubject, item: `${BASE_URL}/search?q=${encodeURIComponent(d.noteSubject)}` }]
          : []),
        { '@type': 'ListItem', position: d?.noteSubject ? 3 : 2, name: d?.noteTitle || 'Note', item: canonicalUrl }
      ]
    }
  ];

  const rewrittenResponse = handleRewriter(
    response,
    {
      ...metadata,
      noindex: metadata.notFound,
      schemas,
      fallbackHtml
    },
    request.url
  );

  return buildCachedResponse(rewrittenResponse, metadata.notFound ? 0 : 3600);
}
