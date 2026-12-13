export const routeLoaders = {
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
    '/workspace/pdf-viewer': () => import('../pages/tools/PdfViewer')
};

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
// so switching primary tabs feels instantaneous while heavy PDF engines stay lazy.
const IDLE_WARM_ROUTES = [
    '/workspace',
    '/bounties',
    '/rank',
    '/notifications',
    '/messages',
    '/profile',
    '/credits'
];

export const scheduleIdlePrefetch = () => {
    if (typeof window === 'undefined') return () => {};
    let cancelled = false;

    const runWarm = () => {
        if (cancelled) return;
        IDLE_WARM_ROUTES.forEach((route) => prefetchRoute(route));
    };

    if (typeof window.requestIdleCallback === 'function') {
        const idleId = window.requestIdleCallback(runWarm, { timeout: 700 });
        return () => {
            cancelled = true;
            window.cancelIdleCallback?.(idleId);
        };
    }

    const timerId = window.setTimeout(runWarm, 450);
    return () => {
        cancelled = true;
        window.clearTimeout(timerId);
    };
};
