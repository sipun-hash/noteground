import { useRef, useEffect, useMemo } from 'react';
import { throttle } from '../utils/throttle';

/**
 * Hook returning a memoized throttled callback.
 *
 * @param {Function} callback Function to throttle
 * @param {number} limit Throttle interval in milliseconds
 * @param {object} options Options { leading: boolean, trailing: boolean }
 * @returns {Function} Throttled callback with `.cancel()`
 */
export function useThrottledCallback(callback, limit = 100, options = {}) {
    const callbackRef = useRef(callback);

    useEffect(() => {
        callbackRef.current = callback;
    }, [callback]);

    const throttledFn = useMemo(() => {
        return throttle((...args) => {
            if (callbackRef.current) {
                callbackRef.current(...args);
            }
        }, limit, options);
    }, [limit, options]);

    useEffect(() => {
        return () => {
            throttledFn.cancel();
        };
    }, [throttledFn]);

    return throttledFn;
}

export default useThrottledCallback;
