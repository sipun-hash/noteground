// Framework-agnostic Service Worker update manager with reactive subscription for PWA update prompts

export const createSwUpdateManager = ({
    swContainer = typeof navigator !== 'undefined' && 'serviceWorker' in navigator ? navigator.serviceWorker : null,
    onReload = () => {
        if (typeof window !== 'undefined' && window.location) {
            window.location.reload();
        }
    }
} = {}) => {
    let state = {
        updateAvailable: false,
        updating: false,
        dismissed: false
    };
    let activeRegistration = null;
    let waitingWorker = null;
    let controllerListenerAttached = false;
    let reloadRequestedByUser = false;
    let hasReloaded = false;
    const listeners = new Set();

    const notify = () => {
        const snapshot = { ...state };
        listeners.forEach((cb) => {
            try {
                cb(snapshot);
            } catch (err) {
                console.warn('[PWA] Update subscriber error:', err);
            }
        });
    };

    const setState = (patch) => {
        state = { ...state, ...patch };
        notify();
    };

    const markUpdateReady = (worker) => {
        if (!worker) return;
        waitingWorker = worker;
        setState({
            updateAvailable: true,
            updating: false,
            dismissed: false
        });
    };

    const handleControllerChange = () => {
        if (!reloadRequestedByUser || hasReloaded) return;
        hasReloaded = true;
        onReload();
    };

    const ensureControllerListener = () => {
        if (!swContainer || controllerListenerAttached) return;
        if (typeof swContainer.addEventListener === 'function') {
            swContainer.addEventListener('controllerchange', handleControllerChange);
            controllerListenerAttached = true;
        }
    };

    const attachRegistration = (registration) => {
        if (!registration) return () => {};
        activeRegistration = registration;
        ensureControllerListener();

        // Case 1: An updated worker is already waiting (e.g. opened from another tab)
        if (registration.waiting) {
            markUpdateReady(registration.waiting);
        }

        const watchInstalling = (installing) => {
            if (!installing) return;
            installing.addEventListener('statechange', () => {
                // Only treat as an app update when a previous SW already controls the page
                if (installing.state === 'installed' && swContainer?.controller) {
                    markUpdateReady(registration.waiting || installing);
                }
            });
        };

        if (registration.installing) {
            watchInstalling(registration.installing);
        }

        const onUpdateFound = () => {
            watchInstalling(registration.installing);
        };

        if (typeof registration.addEventListener === 'function') {
            registration.addEventListener('updatefound', onUpdateFound);
        } else {
            registration.onupdatefound = onUpdateFound;
        }

        return () => {
            if (typeof registration.removeEventListener === 'function') {
                registration.removeEventListener('updatefound', onUpdateFound);
            } else if (registration.onupdatefound === onUpdateFound) {
                registration.onupdatefound = null;
            }
        };
    };

    const applyUpdate = () => {
        const target = waitingWorker || activeRegistration?.waiting;
        if (!target) return false;

        reloadRequestedByUser = true;
        ensureControllerListener();
        setState({ updating: true });
        target.postMessage({ type: 'SKIP_WAITING' });
        return true;
    };

    const dismissUpdate = () => {
        setState({ dismissed: true });
    };

    const checkForUpdates = async () => {
        if (!activeRegistration || typeof activeRegistration.update !== 'function') return false;
        try {
            await activeRegistration.update();
            return true;
        } catch {
            return false;
        }
    };

    const subscribe = (cb) => {
        if (typeof cb !== 'function') return () => {};
        listeners.add(cb);
        cb({ ...state });
        return () => {
            listeners.delete(cb);
        };
    };

    const destroy = () => {
        if (swContainer && controllerListenerAttached && typeof swContainer.removeEventListener === 'function') {
            swContainer.removeEventListener('controllerchange', handleControllerChange);
            controllerListenerAttached = false;
        }
        listeners.clear();
    };

    return {
        getState: () => ({ ...state }),
        attachRegistration,
        applyUpdate,
        dismissUpdate,
        checkForUpdates,
        subscribe,
        destroy
    };
};

export const swUpdater = createSwUpdateManager();
