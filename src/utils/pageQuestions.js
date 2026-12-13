// Pure helpers for Page-Anchored Q&A & Doubt Threads on NoteDetails

export const QUESTION_TAGS = ['Doubt', 'Formula', 'Typo'];

export const clampQuestionPage = (pageNum, maxPage = 1) => {
    const ceiling = Math.max(1, parseInt(maxPage, 10) || 1);
    const parsed = parseInt(pageNum, 10);
    if (Number.isNaN(parsed) || parsed < 1) return 1;
    return Math.min(ceiling, parsed);
};

export const normalizeQuestionTag = (tag) => {
    return QUESTION_TAGS.includes(tag) ? tag : 'Doubt';
};

export const buildPageQuestionPayload = ({ pageNumber, text, tag, user, maxPage = 1 }, nowMs = Date.now()) => {
    if (!user?.uid) {
        throw new Error('Authentication required to post a question.');
    }
    const cleanText = String(text || '').trim();
    if (cleanText.length < 3) {
        throw new Error('Question must be at least 3 characters long.');
    }
    if (cleanText.length > 500) {
        throw new Error('Question cannot exceed 500 characters.');
    }

    return {
        pageNumber: clampQuestionPage(pageNumber, maxPage),
        text: cleanText,
        tag: normalizeQuestionTag(tag),
        authorId: user.uid,
        authorName: user.displayName || user.email?.split('@')[0] || 'Student',
        authorPhoto: user.photoURL || '',
        replies: [],
        upvotedBy: [user.uid],
        resolved: false,
        createdAtMs: Number(nowMs) || Date.now()
    };
};

export const buildReplyPayload = ({ text, user, noteUploaderId }, nowMs = Date.now()) => {
    if (!user?.uid) {
        throw new Error('Authentication required to post a reply.');
    }
    const cleanText = String(text || '').trim();
    if (!cleanText) {
        throw new Error('Reply cannot be empty.');
    }
    if (cleanText.length > 400) {
        throw new Error('Reply cannot exceed 400 characters.');
    }

    return {
        id: `rep_${nowMs}_${Math.random().toString(36).slice(2, 7)}`,
        text: cleanText,
        authorId: user.uid,
        authorName: user.displayName || user.email?.split('@')[0] || 'Student',
        authorPhoto: user.photoURL || '',
        isUploader: Boolean(noteUploaderId && user.uid === noteUploaderId),
        createdAtMs: Number(nowMs) || Date.now()
    };
};

export const countQuestionsPerPage = (questions = []) => {
    const counts = {};
    for (const q of questions) {
        const p = Number(q?.pageNumber);
        if (p >= 1) {
            counts[p] = (counts[p] || 0) + 1;
        }
    }
    return counts;
};

export const filterAndSortQuestions = (questions = [], filterMode = 'all', currentPage = 1) => {
    const filtered = (questions || []).filter((q) => {
        if (filterMode === 'all') return true;
        if (filterMode === 'current') return Number(q?.pageNumber) === Number(currentPage);
        return Number(q?.pageNumber) === Number(filterMode);
    });

    return filtered.slice().sort((a, b) => {
        // Show unresolved questions first, then highest upvotes, then newest
        if (Boolean(a.resolved) !== Boolean(b.resolved)) {
            return a.resolved ? 1 : -1;
        }
        const upA = Array.isArray(a.upvotedBy) ? a.upvotedBy.length : 0;
        const upB = Array.isArray(b.upvotedBy) ? b.upvotedBy.length : 0;
        if (upB !== upA) return upB - upA;
        return (Number(b.createdAtMs) || 0) - (Number(a.createdAtMs) || 0);
    });
};

export const formatRelativeTimeShort = (ms, nowMs = Date.now()) => {
    if (!ms) return 'Just now';
    const diffSec = Math.max(0, Math.floor((nowMs - ms) / 1000));
    if (diffSec < 60) return 'Just now';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHrs = Math.floor(diffMin / 60);
    if (diffHrs < 24) return `${diffHrs}h ago`;
    const diffDays = Math.floor(diffHrs / 24);
    if (diffDays < 30) return `${diffDays}d ago`;
    return new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
};
