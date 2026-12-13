import { useState, useEffect } from 'react';

/**
 * Hook to debounce any fast-changing value (e.g. search query, slider value).
 *
 * @param {*} value The value to debounce
 * @param {number} delay Delay in milliseconds (default: 300)
 * @returns {*} Debounced value
 */
export function useDebounce(value, delay = 300) {
    const [debouncedValue, setDebouncedValue] = useState(value);

    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedValue(value);
        }, delay);

        return () => {
            clearTimeout(timer);
        };
    }, [value, delay]);

    return debouncedValue;
}

export default useDebounce;
