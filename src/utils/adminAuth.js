export const ADMIN_EMAIL = 'mrsipun476@gmail.com';

/**
 * Matches Firestore Security Rules `isAdmin()`: requires both exact admin email
 * and verified email status before unlocking admin UI routes or controls.
 */
export function isAdminUser(user) {
  return Boolean(user && user.email === ADMIN_EMAIL && user.emailVerified === true);
}

/**
 * Validates external URLs (restricts to https: and optionally specific hostnames)
 * to block `javascript:`, `data:`, and open-redirect vectors.
 */
export function isSafeHttpsUrl(rawUrl, allowedHostnames = null) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    if (Array.isArray(allowedHostnames) && allowedHostnames.length > 0) {
      return allowedHostnames.includes(parsed.hostname.toLowerCase());
    }
    return true;
  } catch {
    return false;
  }
}
