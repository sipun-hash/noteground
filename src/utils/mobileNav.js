import { prefetchRoute } from '../routes/routeLoaders.js';

const TOUCH_MOVE_THRESHOLD_PX = 10;
const touchTapState = new WeakMap();

/**
 * Eliminates mobile touch->click synthesis delay by navigating on clean touch `pointerup`
 * (movement <= 10px), stored per-element in a WeakMap so React re-renders between
 * pointerdown and pointerup never lose tap state. Preserves desktop clicks & hover prefetching.
 */
export function createFastTouchNavProps(navigate, to, existingOnClick = null) {
    return {
        onPointerEnter: () => prefetchRoute(to),
        onFocus: () => prefetchRoute(to),
        onPointerDown: (e) => {
            prefetchRoute(to);
            if (e.pointerType !== 'touch' || e.isPrimary === false || !e.currentTarget) {
                return;
            }
            touchTapState.set(e.currentTarget, {
                startX: e.clientX,
                startY: e.clientY,
                handledByTouch: false,
                tracking: true
            });
        },
        onPointerUp: (e) => {
            if (e.pointerType !== 'touch' || !e.currentTarget) return;
            const state = touchTapState.get(e.currentTarget);
            if (!state?.tracking) return;

            state.tracking = false;
            const moved = Math.hypot(e.clientX - state.startX, e.clientY - state.startY);
            if (moved <= TOUCH_MOVE_THRESHOLD_PX) {
                state.handledByTouch = true;
                navigate(to);
            }
        },
        onPointerCancel: (e) => {
            if (e.currentTarget) touchTapState.delete(e.currentTarget);
        },
        onClick: (e) => {
            const state = e.currentTarget ? touchTapState.get(e.currentTarget) : null;
            if (state?.handledByTouch) {
                state.handledByTouch = false;
                e.preventDefault();
                return;
            }
            if (typeof existingOnClick === 'function') {
                existingOnClick(e);
            }
        }
    };
}
