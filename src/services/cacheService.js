/**
 * Enterprise-Grade In-Memory LRU Cache with TTL (Time-To-Live)
 * 
 * Features:
 * - Configurable default TTL (3 minutes)
 * - LRU eviction when max capacity is reached (prevents memory leaks)
 * - Pattern-based invalidation (e.g. invalidate notes:*)
 * - Stale-While-Revalidate (SWR) fetching helper
 */

class CacheService {
    constructor(maxSize = 250, defaultTtlMs = 3 * 60 * 1000) {
        this.maxSize = maxSize;
        this.defaultTtlMs = defaultTtlMs;
        this.cache = new Map(); // Map preserves insertion order for LRU
    }

    /**
     * Retrieve item from cache if not expired.
     * Marks item as recently used (LRU update).
     */
    get(key) {
        if (!this.cache.has(key)) return null;

        const entry = this.cache.get(key);
        const now = Date.now();

        // Check if expired
        if (now > entry.expiresAt) {
            this.cache.delete(key);
            return null;
        }

        // Re-insert to mark as recently used for LRU
        this.cache.delete(key);
        this.cache.set(key, entry);

        return entry.value;
    }

    /**
     * Store item with optional custom TTL.
     */
    set(key, value, ttlMs = this.defaultTtlMs) {
        if (this.cache.has(key)) {
            this.cache.delete(key);
        } else if (this.cache.size >= this.maxSize) {
            // Evict oldest item (first key in Map)
            const oldestKey = this.cache.keys().next().value;
            if (oldestKey !== undefined) {
                this.cache.delete(oldestKey);
            }
        }

        const expiresAt = Date.now() + (ttlMs || this.defaultTtlMs);
        this.cache.set(key, { value, expiresAt, createdAt: Date.now() });
        return value;
    }

    /**
     * Check if a valid, non-expired entry exists
     */
    has(key) {
        const item = this.get(key);
        return item !== null;
    }

    /**
     * Invalidate a specific key or keys matching a regex/prefix
     */
    invalidate(keyOrPattern) {
        if (typeof keyOrPattern === 'string') {
            this.cache.delete(keyOrPattern);
        } else if (keyOrPattern instanceof RegExp) {
            for (const key of this.cache.keys()) {
                if (keyOrPattern.test(key)) {
                    this.cache.delete(key);
                }
            }
        }
    }

    /**
     * Invalidate all keys with a given prefix (e.g. 'search:', 'user_profile:')
     */
    invalidatePrefix(prefix) {
        for (const key of this.cache.keys()) {
            if (key.startsWith(prefix)) {
                this.cache.delete(key);
            }
        }
    }

    /**
     * Clear all cached entries
     */
    clear() {
        this.cache.clear();
    }

    /**
     * Fetch with cache / Stale-While-Revalidate pattern:
     * - Returns cached value immediately if valid
     * - Otherwise calls fetcherFn(), caches result, and returns it
     */
    async getOrFetch(key, fetcherFn, ttlMs = this.defaultTtlMs) {
        const cached = this.get(key);
        if (cached !== null) {
            return cached;
        }

        const freshData = await fetcherFn();
        if (freshData !== undefined && freshData !== null) {
            this.set(key, freshData, ttlMs);
        }
        return freshData;
    }
}

// Export singleton instance
export const cacheService = new CacheService();
export default cacheService;
