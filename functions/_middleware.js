import { applySecurityHeaders, SECURITY_HEADERS } from './_shared.js';

const CANONICAL_HOST = 'noteground.in';
const WWW_HOST = 'www.noteground.in';

/**
 * Cloudflare Pages Middleware: runs before static assets and route functions.
 * 1. Permanently redirects www.noteground.in -> https://noteground.in (301) preserving path & query.
 * 2. Ensures every response leaving the edge includes all recommended security headers.
 */
export async function onRequest(context) {
  const { request } = context;
  const url = new URL(request.url);

  if (url.hostname.toLowerCase() === WWW_HOST) {
    const target = new URL(request.url);
    target.protocol = 'https:';
    target.hostname = CANONICAL_HOST;

    return new Response(null, {
      status: 301,
      headers: {
        ...SECURITY_HEADERS,
        Location: target.toString(),
        'Cache-Control': 'public, max-age=86400'
      }
    });
  }

  const response = await context.next();
  return applySecurityHeaders(response);
}
