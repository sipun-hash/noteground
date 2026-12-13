/**
 * Creates a throttled function that only invokes `func` at most once per
 * every `wait` milliseconds.
 * 
 * Supports options:
 * - `leading`: invoke on leading edge (default true)
 * - `trailing`: invoke on trailing edge (default true)
 * 
 * Provides `.cancel()` method.
 */
export function throttle(func, wait = 100, options = {}) {
    let timeoutId = null;
    let lastArgs = null;
    let lastThis = null;
    let lastCallTime = 0;

    const leading = options.leading !== false;
    const trailing = options.trailing !== false;

    function invoke() {
        lastCallTime = leading ? Date.now() : 0;
        timeoutId = null;
        if (lastArgs) {
            func.apply(lastThis, lastArgs);
            lastArgs = null;
            lastThis = null;
        }
    }

    function throttled(...args) {
        const now = Date.now();
        if (!lastCallTime && !leading) {
            lastCallTime = now;
        }

        const remaining = wait - (now - lastCallTime);

        lastArgs = args;
        lastThis = this;

        if (remaining <= 0 || remaining > wait) {
            if (timeoutId) {
                clearTimeout(timeoutId);
                timeoutId = null;
            }
            lastCallTime = now;
            func.apply(lastThis, lastArgs);
            lastArgs = null;
            lastThis = null;
        } else if (!timeoutId && trailing) {
            timeoutId = setTimeout(invoke, remaining);
        }
    }

    throttled.cancel = () => {
        if (timeoutId) {
            clearTimeout(timeoutId);
            timeoutId = null;
        }
        lastCallTime = 0;
        lastArgs = null;
        lastThis = null;
    };

    return throttled;
}

export default throttle;
