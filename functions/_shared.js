export const SITE_NAME = 'Noteground';
export const DEFAULT_TITLE = 'Noteground | Share & Explore Free Academic Notes';
export const DEFAULT_DESC = 'Browse thousands of free academic notes shared by students. Download PDFs for Mathematics, Physics, Chemistry and more on Noteground.';
export const DEFAULT_IMAGE = 'https://noteground.in/og-default.jpg';

export const WORKSPACE_TOOLS = {
  'pdf-merge': {
    title: 'Merge PDF - Combine PDF Files Online Free',
    description: 'Combine multiple PDF files into one single document quickly and easily online. No files limits, safe, secure, and 100% free on Noteground.'
  },
  'pdf-split': {
    title: 'Split PDF - Extract Pages from PDF Online Free',
    description: 'Extract pages or split your PDF into separate files online. Custom ranges, instant download, and 100% free.'
  },
  'pdf-rearrange': {
    title: 'Rearrange PDF Pages Online - Reorder PDFs Free',
    description: 'Drag and drop to reorder, rotate, or delete PDF pages online. Fully client-side, secure, and free.'
  },
  'pdf-to-img': {
    title: 'Convert PDF to Image - High-Quality JPG/PNG Free',
    description: 'Convert PDF pages into high-resolution JPG or PNG images online. Free, fast, and secure client-side extraction.'
  },
  'img-to-pdf': {
    title: 'Convert Image to PDF - JPG/PNG to PDF Free',
    description: 'Transform your photos, scans, and images (JPG, PNG, WebP) into a clean, high-quality PDF document online. Drag, sort, and convert free.'
  },
  'scanner': {
    title: 'Quick Scanner - Scan Physical Notes to PDF Free',
    description: 'Convert physical paper notes and documents into high-quality digital PDF scans. Clean, fast, and free mobile document scanner.'
  },
  'micro-pdf': {
    title: 'Micro PDF Xerox - Print Multiple Pages per Sheet Free',
    description: 'Compress multiple pages onto a single sheet with custom N-up grids, zero-margin cropping, and folding guides for pocket notes.'
  },
  'img-compressor': {
    title: 'Image Size Optimizer - Compress Image in KB/MB Free',
    description: 'Optimize image sizes in KB or MB with a perfect balance of dimensions, format, and quality. Client-side WebP, PNG, and JPG compression.'
  },
  'pdf-compressor': {
    title: 'PDF Size Optimizer - Compress PDF in KB/MB Free',
    description: 'Compress PDF files to a specific size in KB or MB. Smart client-side layer rescaling and resource optimization for fast uploads.'
  },
  'pdf-unlock': {
    title: 'Unlock PDF - Remove Password & Restrictions Free',
    description: 'Remove password protection, owner restrictions, and security locks from PDF files instantly online. 100% secure client-side decryption.'
  },
  'pdf-protect': {
    title: 'Protect PDF - Encrypt and Password Lock PDFs Free',
    description: 'Apply user/owner passwords and rights restrictions to your PDF documents. Secure AES-256 encryption client-side.'
  },
  'pdf-watermark': {
    title: 'PDF Watermark - Add Text/Image & Page Numbers Free',
    description: 'Add visual text/image watermarks and dynamic page numbers to PDF documents. Customize position, opacity, and styling online.'
  }
};

export async function fetchNoteMetadata(params) {
  const { slug, id } = params;
  let title = DEFAULT_TITLE;
  let desc = DEFAULT_DESC;
  let ogImage = DEFAULT_IMAGE;

  try {
    let noteData = null;
    if (slug) {
      const firestoreUrl = `https://firestore.googleapis.com/v1/projects/notes-64721/databases/(default)/documents:runQuery`;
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
        // runQuery returns an array. If matched, the first element has a 'document' field.
        const doc = results[0]?.document;
        if (doc && doc.fields) {
          noteData = doc.fields;
        }
      }
    } else if (id) {
      const firestoreUrl = `https://firestore.googleapis.com/v1/projects/notes-64721/databases/(default)/documents/notes/${id}`;
      const response = await fetch(firestoreUrl);
      if (response.ok) {
        const doc = await response.json();
        if (doc && doc.fields) {
          noteData = doc.fields;
        }
      }
    }

    if (noteData) {
      const noteTitle = noteData.title?.stringValue || 'Note';
      const noteSubject = noteData.subject?.stringValue || '';
      const noteDesc = noteData.description?.stringValue || '';
      const fileURL = noteData.fileURL?.stringValue || '';

      title = `${noteTitle.slice(0, 45) || 'Note'} – Free PDF | ${SITE_NAME}`;
      desc = `Download "${noteTitle}" ${noteSubject ? `(${noteSubject}) ` : ''}for free on Noteground. ${noteDesc ? noteDesc.slice(0, 80).trim() + '...' : 'Free academic PDF shared by the student community.'}`;
      
      if (fileURL) {
        // Cloudinary specific transformation for PDF preview image
        ogImage = fileURL.replace('.pdf', '.jpg').replace('/upload/', '/upload/w_1200,h_630,c_fill,pg_1,q_auto,f_jpg/');
      }
    }
  } catch (e) {
    console.error('Error fetching note metadata:', e);
  }

  return { title, desc, ogImage };
}

export function handleRewriter(response, metadata, requestUrl) {
  // Escape quotes for HTML attributes
  const escapedTitle = metadata.title.replace(/"/g, '&quot;');
  const escapedDesc = metadata.desc.replace(/"/g, '&quot;');
  const escapedOgImage = metadata.ogImage.replace(/"/g, '&quot;');

  // Clean canonical URL (no query params or hash)
  const cleanCanonical = new URL(requestUrl).origin + new URL(requestUrl).pathname;

  // Use HTMLRewriter to rewrite metadata tags on-the-fly
  const rewriter = new HTMLRewriter()
    .on('title', {
      element(el) {
        el.setInnerContent(metadata.title);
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
        el.append(`
          <meta property="og:image" content="${escapedOgImage}" />
          <meta name="twitter:card" content="summary_large_image" />
          <meta name="twitter:title" content="${escapedTitle}" />
          <meta name="twitter:description" content="${escapedDesc}" />
          <meta name="twitter:image" content="${escapedOgImage}" />
        `, { html: true });
      }
    });

  return rewriter.transform(response);
}

export function buildCachedResponse(rewrittenResponse, maxAge = 86400) {
  // Construct a new response with safe headers to avoid mutability errors
  const resHeaders = new Headers(rewrittenResponse.headers);
  resHeaders.set('Content-Type', 'text/html; charset=utf-8');
  resHeaders.set('Cache-Control', `public, max-age=0, s-maxage=${maxAge}, stale-while-revalidate`);

  return new Response(rewrittenResponse.body, {
    status: rewrittenResponse.status,
    statusText: rewrittenResponse.statusText,
    headers: resHeaders
  });
}
