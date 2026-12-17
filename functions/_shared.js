/* global HTMLRewriter */
export const SITE_NAME = 'Noteground';
export const BASE_URL = 'https://noteground.in';
export const DEFAULT_TITLE = 'Noteground | Share & Explore Free Academic Notes';
export const DEFAULT_DESC = 'Browse free academic notes shared by students. Download Maths, Physics, Chemistry & Engineering PDFs with clear review status and use free PDF tools on Noteground.';
export const DEFAULT_IMAGE = 'https://noteground.in/og-default.jpg';

export const WORKSPACE_TOOLS = {
  'pdf-viewer': {
    title: 'Free Online PDF Viewer – Read & Annotate PDFs',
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
    title: 'Micro PDF Xerox – Print N-Up Pages per Sheet Free',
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

export const PUBLIC_ROUTES = {
  '/search': {
    title: `Search Notes – Find Academic PDFs | ${SITE_NAME}`,
    description: 'Search thousands of free academic notes on Noteground by subject, title, or topic. Sort by newest, downloads, ratings, or moderator-reviewed uploads.',
    h1: 'Search Academic Notes & Study PDFs',
    items: [
      'Filter notes by Mathematics, Physics, Chemistry, Engineering, Computer Science, and more.',
      'Sort by newest, most downloaded, highest rated, or moderator-reviewed student uploads.'
    ],
    links: [
      { href: '/', label: 'Browse All Notes' },
      { href: '/bounties', label: 'Note Bounties' },
      { href: '/workspace', label: 'Student PDF Workspace' }
    ]
  },
  '/bounties': {
    title: `Note Bounties – Request & Fulfill Academic Material | ${SITE_NAME}`,
    description: 'Stuck on a subject? Stake download credits and request missing PYQs, lecture notes, or lab manuals. Help others by fulfilling active note bounties.',
    h1: 'Note Bounties – Request & Fulfill Study Material',
    items: [
      'Post requests for missing previous year question papers, lecture notes, and lab manuals.',
      'Upload requested PDFs to earn download credits and help classmates.'
    ],
    links: [
      { href: '/', label: 'Browse Notes' },
      { href: '/search', label: 'Search Notes' },
      { href: '/rank', label: 'Top Contributors' }
    ]
  },
  '/rank': {
    title: `Leaderboard – Top Note Contributors | ${SITE_NAME}`,
    description: 'See who tops the Noteground leaderboard. Discover top student note contributors ranked by uploads, downloads, and community ratings.',
    h1: 'Noteground Hall of Fame & Contributor Leaderboard',
    items: [
      'Explore top student contributors ranked by uploads, downloads, and community ratings.',
      'Unlock contributor milestones from Newbie to Legend by sharing quality study material.'
    ],
    links: [
      { href: '/', label: 'Browse Notes' },
      { href: '/bounties', label: 'Note Bounties' },
      { href: '/workspace', label: 'PDF Workspace' }
    ]
  },
  '/support': {
    title: `Support Center – Contact Noteground | ${SITE_NAME}`,
    description: 'Need help with Noteground? Contact our support team for help, note requests, or questions. Average reply time under 2 hours.',
    h1: 'Noteground Support Center',
    items: [
      'Read answers to common questions about credits, uploads, PDF tools, and accounts.',
      'Reach the Noteground support team directly at support@noteground.in.'
    ],
    links: [
      { href: '/', label: 'Noteground Home' },
      { href: '/guidelines', label: 'Community Guidelines' },
      { href: '/privacy', label: 'Privacy Policy' }
    ]
  },
  '/privacy': {
    title: `Privacy Policy – Data Collection, Storage & Deletion | ${SITE_NAME}`,
    description: 'Plain-language Noteground privacy policy explaining data collection, Firebase & Cloudinary storage, retention, account deletion, local-only PDF tools, and third-party services.',
    h1: 'Privacy Policy',
    items: [
      'Client-side PDF workspace tools process files locally in your browser without uploading them.',
      'Structured accounts, notes, and messages use Google Firebase; uploaded PDFs use Cloudinary; zero data selling to ad brokers.'
    ],
    links: [
      { href: '/', label: 'Noteground Home' },
      { href: '/guidelines', label: 'Community Guidelines' },
      { href: '/support', label: 'Support Center' }
    ]
  },
  '/guidelines': {
    title: `Community Guidelines – Content Rules | ${SITE_NAME}`,
    description: 'Read the Noteground community guidelines: allowed academic materials, conduct standards, copyright rules, and our 5-strike safety system.',
    h1: 'Community Guidelines',
    items: [
      'Share authentic, clear academic notes, lecture slides, lab manuals, and study guides.',
      'Respect academic integrity, copyright policies, and respectful peer conduct.'
    ],
    links: [
      { href: '/', label: 'Noteground Home' },
      { href: '/privacy', label: 'Privacy Policy' },
      { href: '/support', label: 'Support Center' }
    ]
  }
};

export const PRIVATE_ROUTE_PREFIXES = [
  '/login',
  '/signup',
  '/upload',
  '/profile',
  '/notifications',
  '/activity',
  '/admin',
  '/messages',
  '/chat',
  '/credits',
  '/settings',
  '/maintenance',
  '/suspended'
];

export function isPrivateSpaRoute(pathname) {
  const clean = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return PRIVATE_ROUTE_PREFIXES.some(
    (prefix) => clean === prefix || clean.startsWith(`${prefix}/`)
  );
}

export function sanitizeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;');
}

export function stripControlChars(str) {
  // Strip ASCII control characters while letting HTMLRewriter escape HTML text/attributes once
  let out = '';
  for (const ch of String(str || '')) {
    const code = ch.charCodeAt(0);
    out += (code < 0x20 || code === 0x7f) ? ' ' : ch;
  }
  return out.trim();
}

export function decodeHtmlEntities(str) {
  // Collapse any pre-escaped HTML entities (including accidental double-encoding) before HTMLRewriter runs
  let prev;
  let current = String(str || '');
  do {
    prev = current;
    current = current
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#x27;|&#39;/gi, "'");
  } while (current !== prev);
  return current;
}

export function normalizeTextForRewriter(str) {
  return stripControlChars(decodeHtmlEntities(str));
}

export function isSafeInternalOrHttpsHref(href) {
  if (typeof href !== 'string') return false;
  const trimmed = href.trim();
  return (trimmed.startsWith('/') && !trimmed.startsWith('//')) || trimmed.startsWith('https://');
}

export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "script-src 'self' https://apis.google.com https://accounts.google.com https://www.gstatic.com https://www.googletagmanager.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "connect-src 'self' blob: https://*.googleapis.com https://*.firebaseio.com wss://*.firebaseio.com https://*.firebaseapp.com https://accounts.google.com https://api.cloudinary.com https://res.cloudinary.com https://fonts.googleapis.com https://fonts.gstatic.com",
  "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com https://apis.google.com blob:",
  "worker-src 'self' blob:",
  "media-src 'self' blob:",
  "manifest-src 'self'",
  'upgrade-insecure-requests'
].join('; ');

export const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(self), microphone=(), geolocation=()',
  'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'Content-Security-Policy': CONTENT_SECURITY_POLICY
};

const NULL_BODY_STATUSES = new Set([101, 204, 205, 304]);

export function applySecurityHeaders(response) {
  const headers = new Headers(response.headers);
  for (const [header, value] of Object.entries(SECURITY_HEADERS)) {
    if (!headers.has(header)) {
      headers.set(header, value);
    }
  }
  const body = NULL_BODY_STATUSES.has(response.status) ? null : response.body;
  return new Response(body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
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
  return `<script type="application/ld+json" data-rh="true">${safeJson}</script>`;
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

export async function fetchRecentPublishedNotes(limitCount = 12) {
  try {
    const firestoreUrl = 'https://firestore.googleapis.com/v1/projects/notes-64721/databases/(default)/documents:runQuery';
    const queryBody = {
      structuredQuery: {
        from: [{ collectionId: 'notes' }],
        select: {
          fields: [
            { fieldPath: 'title' },
            { fieldPath: 'slug' },
            { fieldPath: 'subject' },
            { fieldPath: 'archived' }
          ]
        },
        orderBy: [{ field: { fieldPath: 'createdAt' }, direction: 'DESCENDING' }],
        limit: limitCount
      }
    };

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 1500) : null;
    const response = await fetch(firestoreUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(queryBody),
      ...(controller ? { signal: controller.signal } : {})
    });
    if (timer) clearTimeout(timer);
    if (!response.ok) return [];

    const results = await response.json();
    return (Array.isArray(results) ? results : [])
      .map((row) => row?.document?.fields)
      .filter((f) => f && f.archived?.booleanValue !== true && typeof f.slug?.stringValue === 'string' && f.slug.stringValue.trim())
      .map((f) => ({
        title: f.title?.stringValue || 'Academic Note',
        slug: f.slug.stringValue.trim(),
        subject: f.subject?.stringValue || ''
      }));
  } catch {
    return [];
  }
}

export async function fetchNoteMetadata(params) {
  const { slug: rawSlug, id } = params;
  let slug = rawSlug;
  if (typeof rawSlug === 'string') {
    try {
      slug = decodeURIComponent(rawSlug).trim();
    } catch {
      slug = rawSlug.trim();
    }
  }
  let title = DEFAULT_TITLE;
  let desc = DEFAULT_DESC;
  let ogImage = DEFAULT_IMAGE;
  let noteSlug = '';
  let notFound = false;
  let transientError = false;
  let noteDetails = null;

  if (!slug && !id) {
    return { title, desc, ogImage, slug: noteSlug, notFound: true, transientError, noteDetails };
  }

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
      } else {
        transientError = true;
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
      } else {
        transientError = true;
      }
    }

    if (noteData) {
      const isArchived = noteData.archived?.booleanValue === true;
      if (isArchived) {
        notFound = true;
      } else {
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

        if (fileURL.startsWith('https://res.cloudinary.com/') && fileURL.includes('/upload/')) {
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
    }
  } catch (e) {
    transientError = true;
    console.error('Error fetching note metadata:', e);
  }

  return { title, desc, ogImage, slug: noteSlug, notFound, transientError, noteDetails };
}

export function buildFallbackBodyHtml({ h1, description, items = [], links = [] }) {
  const safeH1 = sanitizeHtml(h1);
  const safeDesc = sanitizeHtml(description);
  const listHtml = items.length
    ? `<ul class="ng-ssr-list">${items.map((item) => `<li>${sanitizeHtml(item)}</li>`).join('')}</ul>`
    : '';
  const linksHtml = links.length
    ? `<nav class="ng-ssr-links" aria-label="Related links">${links
        .map((l) => `<a href="${sanitizeHtml(isSafeInternalOrHttpsHref(l.href) ? l.href : '/')}">${sanitizeHtml(l.label)}</a>`)
        .join('')}</nav>`
    : '';

  return `<div class="ng-ssr-wrap"><style>.ng-ssr-wrap{min-height:100svh;background:linear-gradient(180deg,#f8fafc 0%,#ffffff 100%);font-family:'Outfit',system-ui,-apple-system,sans-serif;color:#0f172a;padding:1.25rem 1rem 3rem;box-sizing:border-box}.ng-ssr-bar{max-width:1100px;margin:0 auto 2rem;height:54px;border-radius:999px;background:rgba(255,255,255,.92);border:1px solid rgba(15,23,42,.06);box-shadow:0 8px 24px rgba(15,23,42,.05);display:flex;align-items:center;justify-content:space-between;padding:0 1.25rem}.ng-ssr-brand{font-weight:800;font-size:1.05rem;letter-spacing:-.03em;color:#3b0764;text-decoration:none}.ng-ssr-pill{height:10px;width:72px;border-radius:999px;background:#e2e8f0}.ng-ssr-main{max-width:860px;margin:0 auto;background:#ffffff;border:1px solid rgba(15,23,42,.06);border-radius:24px;padding:1.75rem 1.5rem;box-shadow:0 12px 32px rgba(15,23,42,.05)}.ng-ssr-main h1{margin:0 0 .55rem;font-size:clamp(1.35rem,3vw,1.95rem);font-weight:800;letter-spacing:-.03em;line-height:1.18;color:#0f172a}.ng-ssr-main p{margin:0 0 1rem;font-size:.92rem;line-height:1.6;color:#475569}.ng-ssr-list{list-style:none;margin:0 0 1.1rem;padding:0;display:grid;gap:.45rem}.ng-ssr-list li{font-size:.84rem;color:#334155;background:#f8fafc;border:1px solid rgba(15,23,42,.05);border-radius:10px;padding:.55rem .8rem}.ng-ssr-links{display:flex;flex-wrap:wrap;gap:.45rem}.ng-ssr-links a{text-decoration:none;font-size:.78rem;font-weight:700;color:#4338ca;background:#eef2ff;border:1px solid rgba(99,102,241,.18);padding:.36rem .78rem;border-radius:999px}</style><header class="ng-ssr-bar"><a class="ng-ssr-brand" href="/">Noteground</a><span class="ng-ssr-pill" aria-hidden="true"></span></header><main class="ng-ssr-main"><h1>${safeH1}</h1><p>${safeDesc}</p>${listHtml}${linksHtml}</main></div>`;
}

export function handleRewriter(response, metadata, requestUrl) {
  const safeTitle = normalizeTextForRewriter(metadata.title);
  const safeDesc = normalizeTextForRewriter(metadata.desc);
  const rawOgImage = stripControlChars(metadata.ogImage || DEFAULT_IMAGE);
  const safeOgImage = rawOgImage.startsWith('https://') ? rawOgImage : DEFAULT_IMAGE;
  const cleanCanonical = stripControlChars(normalizeCanonicalUrl(requestUrl, metadata.canonicalPath || ''));
  const robotsValue = metadata.noindex ? 'noindex, follow' : 'index, follow';
  const jsonLd = buildJsonLdScript(metadata.schemas);

  const rewriter = new HTMLRewriter()
    .on('title', {
      element(el) {
        el.setInnerContent(safeTitle);
      }
    })
    .on('meta[name="description"]', {
      element(el) {
        el.setAttribute('content', safeDesc);
      }
    })
    .on('meta[name="robots"]', {
      element(el) {
        el.setAttribute('content', robotsValue);
      }
    })
    .on('link[rel="canonical"]', {
      element(el) {
        el.setAttribute('href', cleanCanonical);
      }
    })
    .on('meta[property="og:title"]', {
      element(el) {
        el.setAttribute('content', safeTitle);
      }
    })
    .on('meta[property="og:description"]', {
      element(el) {
        el.setAttribute('content', safeDesc);
      }
    })
    .on('meta[property="og:url"]', {
      element(el) {
        el.setAttribute('content', cleanCanonical);
      }
    })
    .on('meta[property="og:image"]', {
      element(el) {
        el.setAttribute('content', safeOgImage);
      }
    })
    .on('meta[property="og:image:secure_url"]', {
      element(el) {
        el.setAttribute('content', safeOgImage);
      }
    })
    .on('meta[name="twitter:title"]', {
      element(el) {
        el.setAttribute('content', safeTitle);
      }
    })
    .on('meta[name="twitter:description"]', {
      element(el) {
        el.setAttribute('content', safeDesc);
      }
    })
    .on('meta[name="twitter:image"]', {
      element(el) {
        el.setAttribute('content', safeOgImage);
      }
    })
    .on('head', {
      element(el) {
        if (jsonLd) {
          el.append(`\n          ${jsonLd}\n        `, { html: true });
        }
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

export function buildCachedResponse(rewrittenResponse, maxAge = 86400, statusOverride = null) {
  const status = statusOverride ?? rewrittenResponse.status;
  const effectiveMaxAge = status === 404 || status >= 500 ? 0 : maxAge;
  const resHeaders = new Headers(rewrittenResponse.headers);
  resHeaders.set('Content-Type', 'text/html; charset=utf-8');
  resHeaders.set(
    'Cache-Control',
    effectiveMaxAge > 0 ? `public, max-age=0, s-maxage=${effectiveMaxAge}, stale-while-revalidate` : 'no-store'
  );
  if (status === 503) {
    resHeaders.set('Retry-After', '30');
  }
  for (const [header, value] of Object.entries(SECURITY_HEADERS)) {
    resHeaders.set(header, value);
  }

  const statusText =
    status === 404 ? 'Not Found'
      : status === 503 ? 'Service Unavailable'
        : rewrittenResponse.statusText;
  const body = NULL_BODY_STATUSES.has(status) ? null : rewrittenResponse.body;

  return new Response(body, {
    status,
    statusText,
    headers: resHeaders
  });
}
