export const DEFAULT_RELEASE_NOTES = {
    version: '2.4',
    title: "What's new",
    points: [
        {
            id: 'fast-load',
            title: 'Faster mobile page loads',
            description: 'PDF libraries now load only when opening a workspace tool.'
        },
        {
            id: 'pdf-chain',
            title: 'Send PDF output directly to the next tool',
            description: 'Pass files between Viewer, Compressor, Watermark, Protect, and Unlock without re-uploading.'
        },
        {
            id: 'quick-annotate',
            title: 'Highlights & margin notes in PDF Viewer',
            description: 'Draw highlights, freehand strokes, or sticky notes and flatten them on Save.'
        },
        {
            id: 'offline-pwa',
            title: 'Offline reading & safer updates',
            description: 'Save unlocked notes offline and install updates cleanly when ready.'
        }
    ]
};

export const normalizeReleaseNotes = (raw) => {
    if (!raw || typeof raw !== 'object') {
        return DEFAULT_RELEASE_NOTES;
    }

    const version = typeof raw.version === 'string' && raw.version.trim()
        ? raw.version.trim().slice(0, 24)
        : DEFAULT_RELEASE_NOTES.version;

    const title = typeof raw.title === 'string' && raw.title.trim()
        ? raw.title.trim().slice(0, 80)
        : DEFAULT_RELEASE_NOTES.title;

    const rawPoints = Array.isArray(raw.points) ? raw.points : [];
    const points = rawPoints
        .filter((item) => item && typeof item.title === 'string' && item.title.trim())
        .slice(0, 6)
        .map((item, idx) => ({
            id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `pt-${idx + 1}`,
            title: item.title.trim().slice(0, 72),
            description: typeof item.description === 'string' ? item.description.trim().slice(0, 160) : ''
        }));

    return {
        version,
        title,
        points: points.length > 0 ? points : DEFAULT_RELEASE_NOTES.points
    };
};
