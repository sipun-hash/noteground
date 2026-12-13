/* global HTMLRewriter */
export const SITE_NAME = 'Noteground';
export const BASE_URL = 'https://noteground.in';
export const DEFAULT_TITLE = 'Noteground | Share & Explore Free Academic Notes';
export const DEFAULT_DESC = 'Browse free academic notes shared by students. Download verified PDFs for Mathematics, Physics, Chemistry, Engineering and use free client-side PDF tools on Noteground.';
export const DEFAULT_IMAGE = 'https://noteground.in/og-default.jpg';

export const WORKSPACE_TOOLS = {
  'pdf-viewer': {
    title: 'Free Online PDF Viewer - Read, Highlight & Annotate PDFs',
    description: 'Open, read, highlight text, add sticky margin notes, and export annotated PDFs privately in your browser on Noteground.',
    features: [
      'Highlight sentences, draw freehand marks, and pin margin notes.',
      'Reading themes (Light, Sepia, Crisp Contrast, Night) and page bookmarks.',
      '100% client-side offline support via PWA file handling.'
    ]
  },
  'pdf-merge': {
    title: 'Merge PDF - Combine PDF Files Online Free',
    description: 'Combine multiple PDF files into one single document quickly and easily online. No file limits, safe, secure, and 100% free on Noteground.',
    features: [
      'Merge lecture slides, assignments, and scanned chapters in seconds.',
      'Reorder pages or files before exporting with zero server upload.'
    ]
  },
  'pdf-split': {
    title: 'Split PDF - Extract Pages from PDF Online Free',
    description: 'Extract pages or split your PDF into separate files online. Custom ranges, instant download, and 100% free on Noteground.',
    features: [
      'Extract exact page ranges or split every page into separate PDFs.',
      'Preview pages live before downloading.'
    ]
  },
  'pdf-rearrange': {
    title: 'Rearrange PDF Pages Online - Reorder PDFs Free',
    description: 'Drag and drop to reorder, rotate, or delete PDF pages online. Fully client-side, secure, and free on Noteground.',
    features: [
      'Drag thumbnails to reorder pages, rotate sideways scans, or delete blanks.'
    ]
  },
  'pdf-to-img': {
    title: 'Convert PDF to Image - High-Quality JPG/PNG Free',
    description: 'Convert PDF pages into high-resolution JPG or PNG images online. Free, fast, and secure client-side extraction on Noteground.',
    features: [
      'Export individual pages or batch ZIP archives as crisp JPG or PNG images.'
    ]
  },
  'img-to-pdf': {
    title: 'Convert Image to PDF - JPG/PNG to PDF Free',
    description: 'Transform your photos, scans, and images (JPG, PNG, WebP) into a clean, high-quality PDF document online. Drag, sort, and convert free on Noteground.',
    features: [
      'Combine whiteboard photos and handwritten sheets into one clean PDF.'
    ]
  },
  'scanner': {
    title: 'Quick Scanner - Scan Physical Notes to PDF Free',
    description: 'Convert physical paper notes and documents into high-quality digital PDF scans. Clean, fast, and free mobile document scanner on Noteground.',
    features: [
      'Capture pages from camera or gallery with clarity filters and PDF export.'
    ]
  },
  'micro-pdf': {
    title: 'Micro PDF Xerox - Print Multiple Pages per Sheet Free',
    description: 'Compress multiple pages onto a single sheet with custom N-up grids, zero-margin cropping, and folding guides for pocket notes on Noteground.',
    features: [
      'Pack 2, 4, 6, or 8 note pages onto a single sheet for economical printing.'
    ]
  },
  'img-compressor': {
    title: 'Image Size Optimizer - Compress Image in KB/MB Free',
    description: 'Optimize image sizes in KB or MB with a perfect balance of dimensions, format, and quality. Client-side WebP, PNG, and JPG compression on Noteground.',
    features: [
      'Hit exact KB/MB upload limits for college portals and forms privately.'
    ]
  },
  'pdf-compressor': {
    title: 'PDF Size Optimizer - Compress PDF in KB/MB Free',
    description: 'Compress PDF files to a specific target size in KB or MB. Smart client-side rescaling and resource optimization on Noteground.',
    features: [
      'Target exact KB or MB size limits with live before/after page previews.',
      'Chain compressed PDFs directly into Watermark, Protect, or Viewer.'
    ]
  },
  'pdf-unlock': {
    title: 'Unlock PDF - Remove Password & Restrictions Free',
    description: 'Remove password protection, owner restrictions, and security locks from authorized PDF files instantly online. 100% client-side on Noteground.',
    features: [
      'Decrypt password-protected PDFs locally in your browser.'
    ]
  },
  'pdf-protect': {
    title: 'Protect PDF - Encrypt and Password Lock PDFs Free',
    description: 'Apply user/owner passwords and rights restrictions to your PDF documents. Secure AES-256 encryption client-side on Noteground.',
    features: [
      'Lock sensitive academic or personal PDFs with AES-256 encryption.'
    ]
  },
  'pdf-watermark': {
    title: 'PDF Watermark - Add Text/Image & Page Numbers Free',
    description: 'Add visual text/image watermarks and dynamic page numbers to PDF documents. Customize position, opacity, and styling online on Noteground.',
    features: [
      'Stamp custom diagonal/tiled text, logos, and automatic page numbering.'
    ]
  }
};

export function sanitizeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;');
}

export function normalizeCanonicalUrl(requestUrl, overridePath = '') {
  const url = new URL(requestUrl);
  const rawPath = overridePath || url.pathname || '/';
  const normalizedPath = rawPath.length > 1 ? rawPath.replace(/\/+$/, '') || '/' : '/';
  return `${BASE_URL}${normalizedPath}`;
}

export function buildJsonLdScript(schemas) {
  const list = (Array.isArray(schemas) ? schemas : [schemas]).filter(Boolean);
  if (!list.length) return '';
  const payload = list.length === 1 ? list[0] : { '@context': 'https://schema.org', '@graph': list };
  // Escape '<' so inline JSON-LD cannot close script tags prematurely
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  return `<script type="application/ld+json">${safeJson}</script>`;
}

export function buildSiteSchemas() {
  return [
    {
      '@type': 'Organization',
      '@id': `${BASE_URL}/#organization`,
      name: SITE_NAME,
      url: BASE_URL,
      logo: {
        '@type': 'ImageObject',
        url: `${BASE_URL}/pwa-512x512.png`
      },
      sameAs: [
        'https://github.com/sipun-hash/noteground',
        'https://www.linkedin.com/company/noteground'
      ]
    },
    {
      '@type': 'WebSite',
      '@id': `${BASE_URL}/#website`,
      name: SITE_NAME,
      alternateName: ['Noteground Notes', 'noteground.in'],
      url: BASE_URL,
      publisher: { '@id': `${BASE_URL}/#organization` },
      potentialAction: {
        '@type': 'SearchAction',
        target: `${BASE_URL}/search?q={search_term_string}`,
        'query-input': 'required name=search_term_string'
      }
    }
  ];
}

export async function fetchNoteMetadata(params) {
  const { slug, id } = params;
  let title = DEFAULT_TITLE;
  let desc = DEFAULT_DESC;
  let ogImage = DEFAULT_IMAGE;
  let noteSlug = '';
  let notFound = false;
  let noteDetails = null;

  try {
    let noteData = null;
    if (slug) {
      const firestoreUrl = 'https://firestore.googleapis.com/v1/projects/notes-64721/databases/(default)/documents:runQuery';
      const queryBody = {
        structuredQuery: {
          from: [{ collectionId: 'notes' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'slug' },
              op: 'EQUAL',
              value: { stringValue: slug }
            }
          },
          limit: 1
        }
      };

      const response = await fetch(firestoreUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(queryBody)
      });

      if (response.ok) {
        const results = await response.json();
        const doc = results[0]?.document;
        if (doc && doc.fields) {
          noteData = doc.fields;
        } else {
          notFound = true;
        }
      }
    } else if (id) {
      const firestoreUrl = `https://firestore.googleapis.com/v1/projects/notes-64721/databases/(default)/documents/notes/${encodeURIComponent(id)}`;
      const response = await fetch(firestoreUrl);
      if (response.ok) {
        const doc = await response.json();
        if (doc && doc.fields) {
          noteData = doc.fields;
        } else {
          notFound = true;
        }
      } else if (response.status === 404) {
        notFound = true;
      }
    }

    if (noteData) {
      const isArchived = noteData.archived?.booleanValue === true;
      if (isArchived) {
        notFound = true;
      }
      const noteTitle = noteData.title?.stringValue || 'Academic Note';
      const noteSubject = noteData.subject?.stringValue || '';
      const noteDesc = noteData.description?.stringValue || '';
      const fileURL = noteData.fileURL?.stringValue || '';
      const authorName = noteData.userName?.stringValue || 'Noteground Community';
      const createdAt = noteData.createdAt?.timestampValue || '';
      const headings = (noteData.headings?.arrayValue?.values || []).map((v) => v.stringValue).filter(Boolean);
      const keywords = (noteData.keywords?.arrayValue?.values || []).map((v) => v.stringValue).filter(Boolean);
      noteSlug = noteData.slug?.stringValue || '';

      title = `${noteTitle.slice(0, 52)} – Free PDF | ${SITE_NAME}`;
      desc = `Download "${noteTitle}" ${noteSubject ? `(${noteSubject}) ` : ''}for free on Noteground. ${
        noteDesc ? noteDesc.slice(0, 100).trim() : 'Free academic PDF shared by students.'
      }`;

      if (fileURL) {
        ogImage = fileURL
          .replace(/\.pdf($|\?)/i, '.jpg$1')
          .replace('/upload/', '/upload/w_1200,h_630,c_fill,g_north,pg_1,q_auto,f_jpg/');
      }

      noteDetails = {
        noteTitle,
        noteSubject,
        noteDesc,
        authorName,
        createdAt,
        headings,
        keywords
      };
    }
  } catch (e) {
    console.error('Error fetching note metadata:', e);
  }

  return { title, desc, ogImage, slug: noteSlug, notFound, noteDetails };
}

export function buildFallbackBodyHtml({ h1, description, items = [], links = [] }) {
  const safeH1 = sanitizeHtml(h1);
  const safeDesc = sanitizeHtml(description);
  const listHtml = items.length
    ? `<ul class="ng-ssr-list">${items.map((item) => `<li>${sanitizeHtml(item)}</li>`).join('')}</ul>`
    : '';
  const linksHtml = links.length
    ? `<nav class="ng-ssr-links" aria-label="Related links">${links
        .map((l) => `<a href="${sanitizeHtml(l.href)}">${sanitizeHtml(l.label)}</a>`)
        .join('')}</nav>`
    : '';

  return `<div class="ng-ssr-wrap"><style>.ng-ssr-wrap{min-height:100svh;background:linear-gradient(180deg,#f8fafc 0%,#ffffff 100%);font-family:'Outfit',system-ui,-apple-system,sans-serif;color:#0f172a;padding:1.25rem 1rem 3rem;box-sizing:border-box}.ng-ssr-bar{max-width:1100px;margin:0 auto 2rem;height:54px;border-radius:999px;background:rgba(255,255,255,.92);border:1px solid rgba(15,23,42,.06);box-shadow:0 8px 24px rgba(15,23,42,.05);display:flex;align-items:center;justify-content:space-between;padding:0 1.25rem}.ng-ssr-brand{font-weight:800;font-size:1.05rem;letter-spacing:-.03em;color:#3b0764;text-decoration:none}.ng-ssr-pill{height:10px;width:72px;border-radius:999px;background:#e2e8f0}.ng-ssr-main{max-width:860px;margin:0 auto;background:#ffffff;border:1px solid rgba(15,23,42,.06);border-radius:24px;padding:1.75rem 1.5rem;box-shadow:0 12px 32px rgba(15,23,42,.05)}.ng-ssr-main h1{margin:0 0 .55rem;font-size:clamp(1.35rem,3vw,1.95rem);font-weight:800;letter-spacing:-.03em;line-height:1.18;color:#0f172a}.ng-ssr-main p{margin:0 0 1rem;font-size:.92rem;line-height:1.6;color:#475569}.ng-ssr-list{list-style:none;margin:0 0 1.1rem;padding:0;display:grid;gap:.45rem}.ng-ssr-list li{font-size:.84rem;color:#334155;background:#f8fafc;border:1px solid rgba(15,23,42,.05);border-radius:10px;padding:.55rem .8rem}.ng-ssr-links{display:flex;flex-wrap:wrap;gap:.45rem}.ng-ssr-links a{text-decoration:none;font-size:.78rem;font-weight:700;color:#4338ca;background:#eef2ff;border:1px solid rgba(99,102,241,.18);padding:.36rem .78rem;border-radius:999px}</style><header class="ng-ssr-bar"><a class="ng-ssr-brand" href="/">Noteground</a><span class="ng-ssr-pill" aria-hidden="true"></span></header><main class="ng-ssr-main"><h1>${safeH1}</h1><p>${safeDesc}</p>${listHtml}${linksHtml}</main></div>`;
}

export function handleRewriter(response, metadata, requestUrl) {
  const escapedTitle = sanitizeHtml(metadata.title);
  const escapedDesc = sanitizeHtml(metadata.desc);
  const escapedOgImage = sanitizeHtml(metadata.ogImage || DEFAULT_IMAGE);
  const cleanCanonical = sanitizeHtml(normalizeCanonicalUrl(requestUrl, metadata.canonicalPath || ''));
  const jsonLd = buildJsonLdScript(metadata.schemas);

  const rewriter = new HTMLRewriter()
    .on('title', {
      element(el) {
        el.setInnerContent(escapedTitle);
      }
    })
    .on('meta[name="description"]', {
      element(el) {
        el.setAttribute('content', escapedDesc);
      }
    })
    .on('link[rel="canonical"]', {
      element(el) {
        el.setAttribute('href', cleanCanonical);
      }
    })
    .on('meta[property="og:title"]', {
      element(el) {
        el.setAttribute('content', escapedTitle);
      }
    })
    .on('meta[property="og:description"]', {
      element(el) {
        el.setAttribute('content', escapedDesc);
      }
    })
    .on('meta[property="og:url"]', {
      element(el) {
        el.setAttribute('content', cleanCanonical);
      }
    })
    .on('head', {
      element(el) {
        const robotsOverride = metadata.noindex
          ? '<meta name="robots" content="noindex, follow" />'
          : '';
        el.append(
          `
          ${robotsOverride}
          <meta property="og:image" content="${escapedOgImage}" />
          <meta property="og:image:secure_url" content="${escapedOgImage}" />
          <meta property="og:image:type" content="image/jpeg" />
          <meta property="og:image:width" content="1200" />
          <meta property="og:image:height" content="630" />
          <meta name="twitter:card" content="summary_large_image" />
          <meta name="twitter:title" content="${escapedTitle}" />
          <meta name="twitter:description" content="${escapedDesc}" />
          <meta name="twitter:image" content="${escapedOgImage}" />
          ${jsonLd}
        `,
          { html: true }
        );
      }
    });

  if (metadata.fallbackHtml) {
    rewriter.on('#root', {
      element(el) {
        el.setInnerContent(metadata.fallbackHtml, { html: true });
      }
    });
  }

  return rewriter.transform(response);
}

export function buildCachedResponse(rewrittenResponse, maxAge = 86400) {
  const resHeaders = new Headers(rewrittenResponse.headers);
  resHeaders.set('Content-Type', 'text/html; charset=utf-8');
  resHeaders.set(
    'Cache-Control',
    maxAge > 0 ? `public, max-age=0, s-maxage=${maxAge}, stale-while-revalidate` : 'no-store'
  );

  return new Response(rewrittenResponse.body, {
    status: rewrittenResponse.status,
    statusText: rewrittenResponse.statusText,
    headers: resHeaders
  });
}
