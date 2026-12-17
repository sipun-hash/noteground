const withRetry = (loader, retries = 2, delayMs = 260) => async () => {
    try {
        return await loader();
    } catch (err) {
        if (retries <= 0) throw err;
        await new Promise((r) => setTimeout(r, delayMs));
        return withRetry(loader, retries - 1, delayMs * 1.5)();
    }
};

const rawRouteLoaders = {
    '/upload': () => import('../pages/Upload'),
    '/profile': () => import('../pages/Profile'),
    '/admin': () => import('../pages/AdminPanel'),
    '/admin/migrate-slugs': () => import('../pages/MigrateSlugs'),
    '/rank': () => import('../pages/Leaderboard'),
    '/notifications': () => import('../pages/Notifications'),
    '/messages': () => import('../pages/Messages'),
    '/chat': () => import('../pages/ChatRoom'),
    '/credits': () => import('../pages/ManageCredits'),
    '/maintenance': () => import('../pages/Maintenance'),
    '/support': () => import('../pages/Support'),
    '/privacy': () => import('../pages/PrivacyPolicy'),
    '/guidelines': () => import('../pages/Guidelines'),
    '/suspended': () => import('../pages/Suspended'),
    '/not-found': () => import('../pages/NotFound'),
    '/activity': () => import('../pages/Activity'),
    '/settings': () => import('../pages/Settings'),
    '/bounties': () => import('../pages/Bounties'),
    '/workspace': () => import('../pages/Workspace'),
    '/workspace/pdf-rearrange': () => import('../pages/tools/PdfRearrange'),
    '/workspace/pdf-merge': () => import('../pages/tools/PdfMerge'),
    '/workspace/pdf-split': () => import('../pages/tools/PdfSplit'),
    '/workspace/pdf-to-img': () => import('../pages/tools/PdfToImg'),
    '/workspace/img-to-pdf': () => import('../pages/tools/ImgToPdf'),
    '/workspace/scanner': () => import('../pages/tools/Scanner'),
    '/workspace/micro-pdf': () => import('../pages/tools/MicroPdf'),
    '/workspace/img-compressor': () => import('../pages/tools/ImgCompressor'),
    '/workspace/pdf-compressor': () => import('../pages/tools/PdfCompressor'),
    '/workspace/pdf-unlock': () => import('../pages/tools/PdfUnlock'),
    '/workspace/pdf-protect': () => import('../pages/tools/PdfProtect'),
    '/workspace/pdf-watermark': () => import('../pages/tools/PdfWatermark'),
    '/workspace/pdf-viewer': () => import('../pages/tools/PdfViewer'),
    '/workspace/pdf-crop': () => import('../pages/tools/PdfCrop')
};

const inFlightOrResolved = new Map();

const createCachedLoader = (path, rawFn) => {
    const retryable = withRetry(rawFn);
    return () => {
        const existing = inFlightOrResolved.get(path);
        if (existing) return existing;
        const promise = retryable().catch((err) => {
            inFlightOrResolved.delete(path);
            throw err;
        });
        inFlightOrResolved.set(path, promise);
        return promise;
    };
};

export const routeLoaders = Object.fromEntries(
    Object.entries(rawRouteLoaders).map(([path, fn]) => [path, createCachedLoader(path, fn)])
);

const prefetchedPaths = new Set();

export const prefetchRoute = (rawPath) => {
    if (!rawPath || typeof rawPath !== 'string') return;
    const cleanPath = rawPath.split('?')[0].split('#')[0];
    const resolvedKey = cleanPath.startsWith('/chat/') ? '/chat' : cleanPath;
    if (prefetchedPaths.has(resolvedKey)) return;
    const loader = routeLoaders[resolvedKey];
    if (!loader) return;

    prefetchedPaths.add(resolvedKey);
    loader().catch(() => {
        prefetchedPaths.delete(resolvedKey);
    });
};

export const getPrefetchProps = (path) => ({
    onPointerEnter: () => prefetchRoute(path),
    onTouchStart: () => prefetchRoute(path),
    onPointerDown: () => prefetchRoute(path),
    onFocus: () => prefetchRoute(path)
});

// Warm common lightweight navigation routes in the background shortly after initial paint
// so switching primary tabs feels instantaneous while heavy PDF engines wait until idle/workspace.
const IDLE_WARM_ROUTES = [
    '/upload',
    '/workspace',
    '/bounties',
    '/rank',
    '/notifications',
    '/messages',
    '/chat',
    '/profile',
    '/activity',
    '/settings',
    '/credits'
];

const WORKSPACE_TOOL_WARM_ROUTES = [
    '/workspace/pdf-viewer',
    '/workspace/pdf-merge',
    '/workspace/pdf-compressor',
    '/workspace/pdf-split',
    '/workspace/img-to-pdf',
    '/workspace/scanner',
    '/workspace/pdf-crop',
    '/workspace/pdf-to-img',
    '/workspace/pdf-rearrange',
    '/workspace/micro-pdf',
    '/workspace/pdf-watermark',
    '/workspace/pdf-protect',
    '/workspace/pdf-unlock',
    '/workspace/img-compressor'
];

export const scheduleWorkspaceToolsPrefetch = (routes = WORKSPACE_TOOL_WARM_ROUTES) => {
    if (typeof window === 'undefined') return () => {};
    let cancelled = false;
    const timers = [];

    const startWarm = () => {
        if (cancelled) return;
        // Stagger tool imports in small 3-item waves so main thread stays silky-smooth
        const batchSize = 3;
        for (let i = 0; i < routes.length; i += batchSize) {
            const batch = routes.slice(i, i + batchSize);
            const tId = window.setTimeout(() => {
                if (cancelled) return;
                batch.forEach((route) => prefetchRoute(route));
            }, (i / batchSize) * 140);
            timers.push(tId);
        }
    };

    if (typeof window.requestIdleCallback === 'function') {
        const idleId = window.requestIdleCallback(startWarm, { timeout: 250 });
        return () => {
            cancelled = true;
            window.cancelIdleCallback?.(idleId);
            timers.forEach((id) => window.clearTimeout(id));
        };
    }

    const leadTimer = window.setTimeout(startWarm, 120);
    timers.push(leadTimer);
    return () => {
        cancelled = true;
        timers.forEach((id) => window.clearTimeout(id));
    };
};

export const scheduleIdlePrefetch = () => {
    if (typeof window === 'undefined') return () => {};
    let cancelled = false;
    let cancelTools = null;
    let toolWarmTimer = null;

    const runWarm = () => {
        if (cancelled) return;
        IDLE_WARM_ROUTES.forEach((route) => prefetchRoute(route));
        toolWarmTimer = window.setTimeout(() => {
            if (!cancelled) {
                cancelTools = scheduleWorkspaceToolsPrefetch(WORKSPACE_TOOL_WARM_ROUTES.slice(0, 6));
            }
        }, 180);
    };

    if (typeof window.requestIdleCallback === 'function') {
        const idleId = window.requestIdleCallback(runWarm, { timeout: 300 });
        return () => {
            cancelled = true;
            window.cancelIdleCallback?.(idleId);
            if (toolWarmTimer) window.clearTimeout(toolWarmTimer);
            cancelTools?.();
        };
    }

    const timerId = window.setTimeout(runWarm, 150);
    return () => {
        cancelled = true;
        window.clearTimeout(timerId);
        if (toolWarmTimer) window.clearTimeout(toolWarmTimer);
        cancelTools?.();
    };
};
