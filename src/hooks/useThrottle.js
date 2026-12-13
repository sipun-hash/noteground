import { useState, useEffect, useRef } from 'react';

/**
 * Hook to throttle a fast-changing value.
 *
 * @param {*} value The value to throttle
 * @param {number} limit Throttle interval in milliseconds
 * @returns {*} Throttled value
 */
export function useThrottle(value, limit = 100) {
    const [throttledValue, setThrottledValue] = useState(value);
    const lastRan = useRef(0);

    useEffect(() => {
        const handler = setTimeout(() => {
            const now = Date.now();
            if (now - lastRan.current >= limit) {
                setThrottledValue(value);
                lastRan.current = now;
            }
        }, Math.max(0, limit - (Date.now() - lastRan.current)));

        return () => {
            clearTimeout(handler);
        };
    }, [value, limit]);

    return throttledValue;
}

export default useThrottle;
