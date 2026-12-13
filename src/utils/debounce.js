/**
 * Creates a debounced function that delays invoking `func` until after `wait`
 * milliseconds have elapsed since the last time the debounced function was invoked.
 * 
 * Provides `.cancel()` and `.flush()` methods.
 */
export function debounce(func, wait = 300) {
    let timeoutId = null;
    let lastArgs = null;
    let lastThis = null;

    function debounced(...args) {
        lastArgs = args;
        lastThis = this;

        if (timeoutId) {
            clearTimeout(timeoutId);
        }

        timeoutId = setTimeout(() => {
            timeoutId = null;
            func.apply(lastThis, lastArgs);
            lastArgs = null;
            lastThis = null;
        }, wait);
    }

    debounced.cancel = () => {
        if (timeoutId) {
            clearTimeout(timeoutId);
            timeoutId = null;
        }
        lastArgs = null;
        lastThis = null;
    };

    debounced.flush = () => {
        if (timeoutId) {
            clearTimeout(timeoutId);
            timeoutId = null;
            func.apply(lastThis, lastArgs);
            lastArgs = null;
            lastThis = null;
        }
    };

    return debounced;
}

export default debounce;
