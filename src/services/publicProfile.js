import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from './firebase';
import { buildPublicProfilePayload } from '../utils/publicProfileFields';

export { buildPublicProfilePayload };

/**
 * Best-effort sync of non-PII contributor fields into /publicProfiles/{uid}.
 */
export async function syncPublicProfile(uid, data = {}, { touchLastSeen = false } = {}) {
    if (!uid || typeof uid !== 'string') return;
    const payload = buildPublicProfilePayload(uid, data);
    if (touchLastSeen) {
        payload.lastSeen = serverTimestamp();
    }
    payload.updatedAt = serverTimestamp();
    try {
        await setDoc(doc(db, 'publicProfiles', uid), payload, { merge: true });
    } catch {
        // Non-critical mirror sync; private /users/{uid} remains authoritative
    }
}
