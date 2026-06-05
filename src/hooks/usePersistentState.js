import { useState, useEffect } from 'react';

/**
 * A custom hook to persist state in localStorage.
 * @param {string} key - The localStorage key.
 * @param {any} defaultValue - The initial value if no saved state exists.
 * @param {boolean} persistOnlyIfDirty - If true, only save if the state differs from defaultValue.
 */
export const usePersistentState = (key, defaultValue, persistOnlyIfDirty = true) => {
    const [state, setState] = useState(() => {
        try {
            const saved = localStorage.getItem(key);
            if (saved !== null) {
                const parsed = JSON.parse(saved);
                // For objects, merge with default to ensure new fields are present
                if (typeof defaultValue === 'object' && defaultValue !== null && !Array.isArray(defaultValue)) {
                    return { ...defaultValue, ...parsed };
                }
                return parsed;
            }
        } catch (e) {
            console.warn(`[usePersistentState] Failed to load "${key}":`, e);
        }
        return defaultValue;
    });

    useEffect(() => {
        try {
            const isEmpty = (val) => {
                if (val === null || val === undefined) return true;
                if (typeof val === 'string') return !val.trim();
                if (Array.isArray(val)) return val.length === 0;
                if (typeof val === 'object') return Object.values(val).every(v => isEmpty(v));
                return false;
            };

            const isDirty = JSON.stringify(state) !== JSON.stringify(defaultValue);

            if (persistOnlyIfDirty && (isEmpty(state) || !isDirty)) {
                localStorage.removeItem(key);
            } else {
                localStorage.setItem(key, JSON.stringify(state));
            }
        } catch (e) {
            console.warn(`[usePersistentState] Failed to save "${key}":`, e);
        }
    // NOTE: `defaultValue` is intentionally excluded from the dependency array.
    // Including it would cause an infinite re-render loop when callers pass inline
    // object literals (e.g. usePersistentState('key', {})) since a new object
    // reference is created on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key, state, persistOnlyIfDirty]);

    const clear = () => {
        localStorage.removeItem(key);
        setState(defaultValue);
    };

    return [state, setState, clear];
};
