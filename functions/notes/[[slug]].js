import {
  BASE_URL,
  SITE_NAME,
  fetchNoteMetadata,
  buildSiteSchemas,
  buildFallbackBodyHtml,
  handleRewriter,
  buildCachedResponse
} from '../_shared.js';

export async function onRequest(context) {
  const { request, env, params } = context;
  const url = new URL('/', request.url);
  const response = await env.ASSETS.fetch(url);

  const slugSegments = Array.isArray(params.slug)
    ? params.slug.filter(Boolean)
    : params.slug
      ? [params.slug]
      : [];
  const slug = slugSegments.length === 1 ? slugSegments[0] : null;
  const metadata = await fetchNoteMetadata({ slug });
  const canonicalSlug = metadata.slug || slug || '';
  const canonicalPath = `/notes/${encodeURIComponent(canonicalSlug)}`;
  const canonicalUrl = `${BASE_URL}${canonicalPath}`;

  const d = metadata.noteDetails;
  const isTransientMiss = !d && !metadata.notFound;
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
    : isTransientMiss
      ? buildFallbackBodyHtml({
          h1: 'Loading Academic Note | Noteground',
          description: 'Fetching note details from Noteground.',
          links: [{ href: '/', label: 'Browse Noteground' }]
        })
      : buildFallbackBodyHtml({
          h1: 'Note Not Found | Noteground',
          description: 'Explore free student notes on Noteground.',
          links: [{ href: '/', label: 'Browse Noteground' }]
        });

  const schemas = d
    ? [
        ...buildSiteSchemas(),
        {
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
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: SITE_NAME, item: `${BASE_URL}/` },
            ...(d.noteSubject
              ? [{ '@type': 'ListItem', position: 2, name: d.noteSubject, item: `${BASE_URL}/search?q=${encodeURIComponent(d.noteSubject)}` }]
              : []),
            { '@type': 'ListItem', position: d.noteSubject ? 3 : 2, name: d.noteTitle || 'Note', item: canonicalUrl }
          ]
        }
      ]
    : buildSiteSchemas();

  const rewrittenResponse = handleRewriter(
    response,
    {
      ...metadata,
      canonicalPath: metadata.slug ? canonicalPath : undefined,
      noindex: metadata.notFound,
      schemas,
      fallbackHtml
    },
    request.url
  );

  return buildCachedResponse(
    rewrittenResponse,
    metadata.notFound || isTransientMiss ? 0 : 3600,
    metadata.notFound ? 404 : isTransientMiss ? 503 : null
  );
}
