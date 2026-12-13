import { useRef, useEffect, useMemo } from 'react';
import { debounce } from '../utils/debounce';

/**
 * Hook returning a memoized debounced callback that preserves identity across renders
 * while always having access to the latest state.
 *
 * @param {Function} callback The function to debounce
 * @param {number} delay Delay in milliseconds
 * @returns {Function} Debounced callback with `.cancel()` and `.flush()`
 */
export function useDebouncedCallback(callback, delay = 300) {
    const callbackRef = useRef(callback);

    useEffect(() => {
        callbackRef.current = callback;
    }, [callback]);

    const debouncedFn = useMemo(() => {
        return debounce((...args) => {
            if (callbackRef.current) {
                callbackRef.current(...args);
            }
        }, delay);
    }, [delay]);

    useEffect(() => {
        return () => {
            debouncedFn.cancel();
        };
    }, [debouncedFn]);

    return debouncedFn;
}

export default useDebouncedCallback;
