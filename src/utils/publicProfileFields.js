const ALLOWED_PUBLIC_KEYS = [
    'userId',
    'name',
    'displayName',
    'photoURL',
    'bio',
    'college',
    'major',
    'uploadCount'
];

/**
 * Builds a strictly sanitized public profile payload containing only non-PII
 * contributor/display fields safe for /publicProfiles/{uid}.
 */
export function buildPublicProfilePayload(uid, data = {}) {
    const payload = {};
    if (uid && typeof uid === 'string') {
        payload.userId = uid;
    }

    for (const key of ALLOWED_PUBLIC_KEYS) {
        if (key === 'userId') continue;
        const val = data[key];
        if (val === undefined || val === null) continue;
        if (key === 'uploadCount') {
            const count = Number(val);
            if (Number.isInteger(count) && count >= 0) {
                payload.uploadCount = count;
            }
        } else if (typeof val === 'string') {
            payload[key] = val;
        }
    }

    if (!payload.displayName && payload.name) {
        payload.displayName = payload.name;
    } else if (!payload.name && payload.displayName) {
        payload.name = payload.displayName;
    }

    return payload;
}
