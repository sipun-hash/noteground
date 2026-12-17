const STANDALONE_MEDIA_QUERIES = [
    '(display-mode: standalone)',
    '(display-mode: fullscreen)',
    '(display-mode: minimal-ui)'
];

const SELECTABLE_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT', 'CODE', 'PRE']);

/**
 * Returns true when running inside an installed PWA / standalone home-screen shell
 * rather than a standard browser tab.
 */
export function isStandalonePwa(win = typeof window !== 'undefined' ? window : null) {
    if (!win) return false;
    if (win.navigator?.standalone === true) return true;
    if (typeof win.document?.referrer === 'string' && win.document.referrer.startsWith('android-app://')) {
        return true;
    }
    if (typeof win.matchMedia === 'function') {
        return STANDALONE_MEDIA_QUERIES.some((mq) => {
            try {
                return Boolean(win.matchMedia(mq)?.matches);
            } catch {
                return false;
            }
        });
    }
    return false;
}

/**
 * Checks whether the touch target resides inside an inner scrollable container
 * that is scrolled down (scrollTop > 0) or explicitly opts into pull gestures.
 */
export function shouldAllowPullGesture(target, rootEl, getComputedStyleFn) {
    let el = target;
    while (el && el !== rootEl) {
        if (el.dataset?.allowPull === 'true' || el.tagName === 'INPUT') {
            return true;
        }
        const scrollTop = Number(el.scrollTop) || 0;
        const scrollHeight = Number(el.scrollHeight) || 0;
        const clientHeight = Number(el.clientHeight) || 0;
        if (scrollTop > 0 && scrollHeight > clientHeight) {
            const overflowY = getComputedStyleFn ? getComputedStyleFn(el)?.overflowY : '';
            if (!overflowY || overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') {
                return true;
            }
        }
        el = el.parentElement;
    }
    return false;
}

/**
 * Allows custom multi-touch pinch only inside elements explicitly opted in (e.g. PDF Viewer canvas).
 */
export function shouldAllowPinchGesture(target, rootEl) {
    let el = target;
    while (el && el !== rootEl) {
        if (el.dataset?.allowPinch === 'true') {
            return true;
        }
        el = el.parentElement;
    }
    return false;
}

/**
 * Allows text selection and native context menus only where genuinely required
 * (form inputs, editable areas, code blocks, and explicitly marked selectable text).
 */
export function shouldAllowTextInteraction(target, rootEl) {
    let el = target;
    while (el && el !== rootEl) {
        if (SELECTABLE_TAGS.has(el.tagName)) {
            return true;
        }
        if (
            el.isContentEditable ||
            el.getAttribute?.('contenteditable') === 'true' ||
            el.getAttribute?.('contenteditable') === ''
        ) {
            return true;
        }
        if (
            el.dataset?.selectable === 'true' ||
            el.dataset?.allowContext === 'true' ||
            el.classList?.contains?.('selectable-text')
        ) {
            return true;
        }
        el = el.parentElement;
    }
    return false;
}

/**
 * Dynamically locks viewport scaling inside installed standalone PWAs while leaving static
 * HTML accessible in regular browser tabs.
 */
export function syncStandaloneViewport(doc, standalone, originalContentRef) {
    const meta = doc?.querySelector?.('meta[name="viewport"]');
    if (!meta || typeof meta.getAttribute !== 'function' || typeof meta.setAttribute !== 'function') {
        return;
    }

    if (originalContentRef && originalContentRef.current === null) {
        originalContentRef.current = meta.getAttribute('content') || 'width=device-width, initial-scale=1.0, viewport-fit=cover';
    }

    const baseContent = originalContentRef?.current ?? meta.getAttribute('content') ?? '';
    if (!standalone) {
        if (baseContent) {
            meta.setAttribute('content', baseContent);
        }
        return;
    }

    const tokens = baseContent
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean)
        .filter((part) => !/^maximum-scale=/i.test(part) && !/^user-scalable=/i.test(part));

    tokens.push('maximum-scale=1.0', 'user-scalable=no');
    meta.setAttribute('content', tokens.join(', '));
}

function isTouchDevice(win) {
    if (!win) return false;
    if ((win.navigator?.maxTouchPoints || 0) > 0) return true;
    try {
        return Boolean(win.matchMedia?.('(pointer: coarse)')?.matches);
    } catch {
        return false;
    }
}

/**
 * Applies native-feeling PWA standalone behavior:
 * - Syncs `pwa-standalone` class on `<html>` so overscroll, pan touch-action, and selection rules apply cleanly.
 * - Dynamically locks viewport scaling when installed as a standalone PWA (without harming web SEO/accessibility).
 * - Blocks whole-page multi-touch pinch-to-zoom & Safari gesture zoom outside opted-in viewers (`data-allow-pinch`).
 * - Blocks accidental press-and-hold text selection & mobile callouts outside inputs/editable fields.
 * - On iOS standalone (`navigator.standalone === true`), blocks downward overscroll at top of page.
 */
export function initPwaAppBehavior(
    win = typeof window !== 'undefined' ? window : null,
    doc = typeof document !== 'undefined' ? document : null
) {
    if (!win || !doc?.documentElement) return () => {};

    const originalViewportRef = { current: null };

    let startX = 0;
    let startY = 0;
    let trackingSingleTouch = false;
    let listenersAttached = false;

    const onTouchStart = (e) => {
        if (e.touches && e.touches.length > 1) {
            trackingSingleTouch = false;
            if (!shouldAllowPinchGesture(e.target, doc.documentElement) && e.cancelable) {
                e.preventDefault();
            }
            return;
        }
        if (win.navigator?.standalone !== true || !e.touches || e.touches.length !== 1) {
            trackingSingleTouch = false;
            return;
        }
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
        trackingSingleTouch = true;
    };

    const onTouchMove = (e) => {
        if (e.touches && e.touches.length > 1) {
            trackingSingleTouch = false;
            if (!shouldAllowPinchGesture(e.target, doc.documentElement) && e.cancelable) {
                e.preventDefault();
            }
            return;
        }

        if (win.navigator?.standalone !== true) return;
        if (!trackingSingleTouch || !e.touches || e.touches.length !== 1) return;

        const dy = e.touches[0].clientY - startY;
        const dx = e.touches[0].clientX - startX;
        if (dy <= 0 || Math.abs(dy) <= Math.abs(dx)) return;

        const scrollTop = Number(doc.scrollingElement?.scrollTop ?? win.scrollY ?? 0);
        if (scrollTop > 0) return;

        const getStyle = typeof win.getComputedStyle === 'function' ? (el) => win.getComputedStyle(el) : null;
        if (shouldAllowPullGesture(e.target, doc.documentElement, getStyle)) return;

        if (e.cancelable) {
            e.preventDefault();
        }
    };

    const resetTouch = () => {
        trackingSingleTouch = false;
    };

    const onGestureBlock = (e) => {
        if (!shouldAllowPinchGesture(e.target, doc.documentElement) && e.cancelable) {
            e.preventDefault();
        }
    };

    const onSelectStart = (e) => {
        if (!shouldAllowTextInteraction(e.target, doc.documentElement) && e.cancelable) {
            e.preventDefault();
        }
    };

    const onContextMenu = (e) => {
        const touchOrigin = e.pointerType ? e.pointerType === 'touch' : isTouchDevice(win);
        if (!touchOrigin) return;
        if (!shouldAllowTextInteraction(e.target, doc.documentElement) && e.cancelable) {
            e.preventDefault();
        }
    };

    const attachStandaloneListeners = () => {
        if (listenersAttached) return;
        listenersAttached = true;
        // touchstart passive:false is needed in iOS/Android standalone to intercept 2-finger pinch before browser scales
        doc.addEventListener('touchstart', onTouchStart, { passive: false });
        doc.addEventListener('touchmove', onTouchMove, { passive: false });
        doc.addEventListener('touchend', resetTouch, { passive: true });
        doc.addEventListener('touchcancel', resetTouch, { passive: true });
        doc.addEventListener('gesturestart', onGestureBlock, { passive: false });
        doc.addEventListener('gesturechange', onGestureBlock, { passive: false });
        doc.addEventListener('selectstart', onSelectStart);
        doc.addEventListener('contextmenu', onContextMenu);
    };

    const detachStandaloneListeners = () => {
        if (!listenersAttached) return;
        listenersAttached = false;
        doc.removeEventListener('touchstart', onTouchStart);
        doc.removeEventListener('touchmove', onTouchMove);
        doc.removeEventListener('touchend', resetTouch);
        doc.removeEventListener('touchcancel', resetTouch);
        doc.removeEventListener('gesturestart', onGestureBlock);
        doc.removeEventListener('gesturechange', onGestureBlock);
        doc.removeEventListener('selectstart', onSelectStart);
        doc.removeEventListener('contextmenu', onContextMenu);
    };

    const syncStandaloneMode = () => {
        const standalone = isStandalonePwa(win);
        doc.documentElement.classList.toggle('pwa-standalone', standalone);
        syncStandaloneViewport(doc, standalone, originalViewportRef);
        if (standalone) {
            attachStandaloneListeners();
        } else {
            detachStandaloneListeners();
        }
    };

    syncStandaloneMode();

    const mqlCleanups = [];
    if (typeof win.matchMedia === 'function') {
        for (const mq of STANDALONE_MEDIA_QUERIES) {
            try {
                const mql = win.matchMedia(mq);
                if (typeof mql?.addEventListener === 'function') {
                    mql.addEventListener('change', syncStandaloneMode);
                    mqlCleanups.push(() => mql.removeEventListener?.('change', syncStandaloneMode));
                } else if (typeof mql?.addListener === 'function') {
                    mql.addListener(syncStandaloneMode);
                    mqlCleanups.push(() => mql.removeListener?.(syncStandaloneMode));
                }
            } catch {
                // Ignore unsupported media query syntax
            }
        }
    }

    return () => {
        for (const fn of mqlCleanups) fn();
        detachStandaloneListeners();
        syncStandaloneViewport(doc, false, originalViewportRef);
    };
}
