export const SITE_POLICY_STORAGE_KEY = 'ng_site_policy_v1';

/**
 * Reads cached boolean site-policy flags (allowGuest, allowSignups, maintenanceMode).
 * Rejects malformed payloads cleanly.
 */
export function readCachedSitePolicy(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
    if (!storage) return null;
    try {
        const raw = storage.getItem(SITE_POLICY_STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return null;
        if (
            typeof parsed.allowGuest !== 'boolean' ||
            typeof parsed.allowSignups !== 'boolean' ||
            typeof parsed.maintenanceMode !== 'boolean'
        ) {
            return null;
        }
        return {
            allowGuest: parsed.allowGuest,
            allowSignups: parsed.allowSignups,
            maintenanceMode: parsed.maintenanceMode
        };
    } catch {
        return null;
    }
}

export function writeCachedSitePolicy(data, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
    if (!storage || !data || typeof data !== 'object') return;
    try {
        storage.setItem(SITE_POLICY_STORAGE_KEY, JSON.stringify({
            allowGuest: data.allowGuest === true,
            allowSignups: data.allowSignups === true,
            maintenanceMode: data.maintenanceMode === true
        }));
    } catch {
        // Ignore quota / private-browsing storage errors
    }
}

/**
 * Resolves initial or fallback ConfigContext security booleans without failing open.
 * - Signups always default closed (`false`) until confirmed by live Firestore config.
 * - On Firestore read error, guest access is forced closed (`false`) and any prior
 *   maintenance lock is preserved.
 * - On slow-network timeout, signups stay closed and guest access stays closed unless
 *   a previously verified cached policy explicitly permitted guests.
 */
export function resolveSitePolicyFallback(prev, { reason = 'timeout', cachedPolicy = null } = {}) {
    if (reason === 'error') {
        return {
            ...prev,
            allowSignups: false,
            allowGuest: false,
            maintenanceMode: cachedPolicy?.maintenanceMode === true || prev?.maintenanceMode === true,
            configError: true,
            configLoaded: false
        };
    }

    return {
        ...prev,
        allowSignups: false,
        allowGuest: cachedPolicy ? cachedPolicy.allowGuest === true : false,
        maintenanceMode: cachedPolicy?.maintenanceMode === true || prev?.maintenanceMode === true,
        configTimedOut: true,
        configLoaded: false
    };
}
