/**
 * Safely converts Firestore Timestamps, serialized { seconds }, Date instances,
 * numbers, or ISO date strings to epoch milliseconds, returning null if invalid.
 */
export function toTimestampMs(value) {
    if (!value) return null;
    try {
        if (typeof value.toMillis === 'function') {
            const ms = value.toMillis();
            return Number.isFinite(ms) ? ms : null;
        }
        if (typeof value.toDate === 'function') {
            const d = value.toDate();
            const ms = d instanceof Date ? d.getTime() : NaN;
            return Number.isFinite(ms) ? ms : null;
        }
        if (typeof value === 'object' && typeof value.seconds === 'number') {
            const ms = value.seconds * 1000 + (typeof value.nanoseconds === 'number' ? value.nanoseconds / 1e6 : 0);
            return Number.isFinite(ms) ? ms : null;
        }
        if (value instanceof Date) {
            const ms = value.getTime();
            return Number.isFinite(ms) ? ms : null;
        }
        if (typeof value === 'number') {
            return Number.isFinite(value) ? value : null;
        }
        if (typeof value === 'string') {
            const ms = Date.parse(value);
            return Number.isFinite(ms) ? ms : null;
        }
    } catch {
        return null;
    }
    return null;
}

export function formatRelativeTimeCompact(timestamp, nowMs = Date.now()) {
    const ms = toTimestampMs(timestamp);
    if (ms === null) return 'Just now';
    const diffMs = Math.max(0, nowMs - ms);
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    return `${diffDays}d ago`;
}
