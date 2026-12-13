import { useState, useEffect, useCallback, useRef } from 'react';
import { cacheService } from '../services/cacheService';

/**
 * Hook to read and write from cacheService with async fetching and loading states.
 * 
 * @param {string} cacheKey Unique cache key
 * @param {Function} fetcherFn Async function returning fresh data
 * @param {object} options Configuration options
 * @param {number} [options.ttlMs] Time to live in ms (default: 3 mins)
 * @param {boolean} [options.enabled] Whether fetching is enabled (default: true)
 * @param {boolean} [options.revalidateOnMount] Whether to revalidate in background if cached (default: false)
 * @returns {object} { data, loading, error, refetch, setData }
 */
export function useCachedData(cacheKey, fetcherFn, options = {}) {
    const { ttlMs, enabled = true, revalidateOnMount = false } = options;

    const cachedInitial = cacheKey ? cacheService.get(cacheKey) : null;
    const [data, setData] = useState(cachedInitial);
    const [loading, setLoading] = useState(cachedInitial === null && enabled);
    const [error, setError] = useState(null);
    const fetcherRef = useRef(fetcherFn);

    useEffect(() => {
        fetcherRef.current = fetcherFn;
    }, [fetcherFn]);

    const executeFetch = useCallback(async (isBackground = false) => {
        if (!cacheKey || !fetcherRef.current) return;

        if (!isBackground) {
            setLoading(true);
        }
        setError(null);

        try {
            const fresh = await fetcherRef.current();
            if (fresh !== undefined && fresh !== null) {
                cacheService.set(cacheKey, fresh, ttlMs);
                setData(fresh);
            }
        } catch (err) {
            console.error(`[useCachedData] Fetch error for key "${cacheKey}":`, err);
            setError(err);
        } finally {
            if (!isBackground) {
                setLoading(false);
            }
        }
    }, [cacheKey, ttlMs]);

    useEffect(() => {
        if (!enabled || !cacheKey) return;

        const cached = cacheService.get(cacheKey);
        if (cached !== null) {
            setData(cached);
            setLoading(false);
            if (revalidateOnMount) {
                executeFetch(true);
            }
        } else {
            executeFetch(false);
        }
    }, [cacheKey, enabled, revalidateOnMount, executeFetch]);

    const refetch = useCallback(() => {
        if (cacheKey) {
            cacheService.invalidate(cacheKey);
        }
        return executeFetch(false);
    }, [cacheKey, executeFetch]);

    return { data, loading, error, refetch, setData };
}

export default useCachedData;
