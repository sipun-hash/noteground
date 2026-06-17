import SEO from '../components/SEO';
import React, { useEffect, useState, useRef } from 'react';

import { createPortal } from 'react-dom';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { doc, getDoc, updateDoc, increment, arrayUnion, arrayRemove, setDoc, addDoc, collection, query, where, limit, getDocs } from 'firebase/firestore';
import { db } from '../services/firebase';
import { Download, ChevronLeft, ChevronRight, Calendar, User, Book, Share2, Bookmark, CheckCircle2, Flame, Flag, Star, Maximize, X, MessageSquare, Loader2, Search, Zap } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { useConfig } from '../context/ConfigContext';
import { ConfirmModal, AlertModal, UniqueLoader } from '../components/Feedback';
import VerifiedBadge from '../components/VerifiedBadge';
import NoteCard from '../components/NoteCard';
import Avatar from '../components/Avatar';
import { usePersistentState } from '../hooks/usePersistentState';
import { downloadFile } from '../services/download';

const NoteDetailsComponent = () => {
    const { id, slug } = useParams();
    const navigate = useNavigate();
    const { currentUser, userProfile } = useAuth();
    const config = useConfig();
    const [note, setNote] = useState(null);
    const [loading, setLoading] = useState(true);

    // Dynamic SEO – derived from the fetched note
    const seoTitle = note
        ? `${note.title?.slice(0, 45) || 'Note'} – Free PDF`
        : 'View Note – Noteground';
    const seoDesc = note
        ? `Download "${note.title}" ${note.subject ? `(${note.subject}) ` : ''}for free on Noteground. ${note.description ? note.description.slice(0, 80).trim() + '...' : 'Free academic PDF shared by the student community.'}`
        : 'View and download this free academic note PDF on Noteground. Shared by students, for students.';

    const [showLoginModal, setShowLoginModal] = useState(false);
    const [showCreditsModal, setShowCreditsModal] = useState(false);
    const [isSaved, setIsSaved] = useState(false);
    const [hasReported, setHasReported] = useState(false);
    const [showReportModal, setShowReportModal] = useState(false);
    const [reportReason, setReportReason, clearReportDraft] = usePersistentState(`report_draft_${id || slug}`, '');
    const [submittingReport, setSubmittingReport] = useState(false);
    const [hoverScore, setHoverScore] = useState(0);
    const [alertConfig, setAlertConfig] = useState({ isOpen: false, title: '', message: '', type: 'success' });

    const [page, setPage] = useState(1);
    const [maxPage, setMaxPage] = useState(1); // Discovered dynamically
    const [direction, setDirection] = useState(1); // 1 = right, -1 = left
    const [imgError, setImgError] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [isPageLoading, setIsPageLoading] = useState(false);
    const [relatedNotes, setRelatedNotes] = useState([]);
    const [isLandscape, setIsLandscape] = useState(false);
    const [isDiscoveringPages, setIsDiscoveringPages] = useState(true);
    const [uploaderProfile, setUploaderProfile] = useState(null);
    const [searchParams, setSearchParams] = useSearchParams();
    const modalOpenedRef = useRef(false);

    // Modals synced with URL
    useEffect(() => {
        const modal = searchParams.get('modal');
        const view = searchParams.get('view');

        setShowLoginModal(modal === 'login');
        setShowCreditsModal(modal === 'credits');
        setShowReportModal(modal === 'report');
        setIsFullscreen(view === 'fullscreen');

        if (!modal && !view) {
            modalOpenedRef.current = false;
        }
    }, [searchParams]);

    const openModal = (name) => {
        modalOpenedRef.current = true;
        setSearchParams({ modal: name });
    };
    const openFullscreen = () => {
        modalOpenedRef.current = true;
        setSearchParams({ view: 'fullscreen' });
    };
    const closeModals = () => {
        if (modalOpenedRef.current) {
            modalOpenedRef.current = false;
            navigate(-1);
        } else {
            setSearchParams({}, { replace: true });
        }
    };

    const PageSkeleton = () => (
        <div
            className="shimmer"
            style={{
                width: '100%', maxWidth: isLandscape ? '100%' : '420px',
                aspectRatio: isLandscape ? '1.4/1' : '1/1.4',
                borderRadius: '4px', boxShadow: 'var(--shadow-inset)'
            }}
        />
    );

    const handleImageLoad = (e) => {
        const { naturalWidth, naturalHeight } = e.target;
        if (naturalWidth > naturalHeight && !isLandscape) setIsLandscape(true);
        setIsPageLoading(false);
    };
    const [touchStart, setTouchStart] = useState(null);
    const [touchEnd, setTouchEnd] = useState(null);
    const onTouchStart = (e) => { setTouchEnd(null); setTouchStart(e.targetTouches[0].clientX); };
    const onTouchMove = (e) => setTouchEnd(e.targetTouches[0].clientX);
    const onTouchEnd = () => {
        if (!touchStart || !touchEnd) return;
        const dist = touchStart - touchEnd;
        if (dist > 50 && page < maxPage) { setDirection(1); setPage(p => p + 1); setIsPageLoading(true); }
        if (dist < -50 && page > 1) { setDirection(-1); setPage(p => p - 1); setIsPageLoading(true); }
    };

    useEffect(() => {
        const fetchNote = async () => {
            let fetchedId = id;
            let docSnap = null;

            if (slug) {
                // Fetch by slug
                const q = query(collection(db, 'notes'), where('slug', '==', slug));
                const snap = await getDocs(q);
                if (!snap.empty) {
                    docSnap = snap.docs[0];
                    fetchedId = docSnap.id;
                }
            } else if (id) {
                // Fetch by legacy ID
                const docRef = doc(db, 'notes', id);
                docSnap = await getDoc(docRef);
                
                // If it has a slug, redirect to the slug route
                if (docSnap.exists() && docSnap.data().slug) {
                    navigate(`/notes/${docSnap.data().slug}`, { replace: true });
                    return;
                }
            }

            if (docSnap && (docSnap.exists ? docSnap.exists() : true)) {
                const data = docSnap.data();
                setNote({ id: fetchedId, ...data });

                // Track view with session deduplication
                if (currentUser) {
                    const sessionKey = `viewed_${fetchedId}`;
                    if (!sessionStorage.getItem(sessionKey)) {
                        sessionStorage.setItem(sessionKey, '1');
                        updateDoc(doc(db, 'notes', fetchedId), { viewCount: increment(1) }).catch(e => console.error("View tracking failed:", e));
                    }
                }

                let recent = JSON.parse(localStorage.getItem('recentNotes') || '[]');
                recent = recent.filter(nId => nId !== fetchedId);
                recent.unshift(fetchedId);
                if (recent.length > 20) recent.pop();
                localStorage.setItem('recentNotes', JSON.stringify(recent));
            }
            setLoading(false);
        };
        fetchNote();
    }, [id, slug, currentUser, navigate]);

    useEffect(() => {
        if (!note?.fileURL) return;

        if (note.pages) {
            setMaxPage(note.pages);
            setIsDiscoveringPages(false);
            return;
        }

        let isMounted = true;
        const checkPage = (p) => {
            return new Promise(resolve => {
                const img = new Image();
                const url = note.fileURL.replace('.pdf', '.jpg').replace('/upload/', `/upload/w_10,c_limit,pg_${p},q_10,f_auto/`);
                img.onload = () => resolve(true);
                img.onerror = () => resolve(false);
                img.src = url;
            });
        };

        const discoverPages = async () => {
            let currentBase = 1;
            const BATCH_SIZE = 10;

            while (isMounted) {
                // Check a batch of pages in parallel
                const batch = Array.from({ length: BATCH_SIZE }, (_, i) => currentBase + i + 1);
                const results = await Promise.all(batch.map(p => checkPage(p)));

                if (!isMounted) break;

                const firstFalseIndex = results.indexOf(false);
                if (firstFalseIndex === -1) {
                    // All pages in batch exist
                    currentBase += BATCH_SIZE;
                    setMaxPage(currentBase);
                } else {
                    // Some pages in batch don't exist
                    currentBase += firstFalseIndex;
                    setMaxPage(currentBase);
                    setIsDiscoveringPages(false);
                    break;
                }
            }
        };
        discoverPages();
        return () => { isMounted = false; };
    }, [note?.fileURL]);

    // Preload next and previous high-res pages for instant transitions
    useEffect(() => {
        if (!note?.fileURL || maxPage <= 1) return;
        if (page < maxPage) {
            const nextImg = new Image();
            nextImg.src = note.fileURL.replace('.pdf', '.jpg').replace('/upload/', `/upload/w_900,c_limit,pg_${page + 1},q_auto,f_auto/`);
        }
        if (page > 1) {
            const prevImg = new Image();
            prevImg.src = note.fileURL.replace('.pdf', '.jpg').replace('/upload/', `/upload/w_900,c_limit,pg_${page - 1},q_auto,f_auto/`);
        }
    }, [page, maxPage, note?.fileURL]);

    useEffect(() => {
        if (!currentUser || !note?.id) return;
        getDoc(doc(db, 'users', currentUser.uid)).then(snap => {
            if (snap.exists() && snap.data().savedNotes?.includes(note.id)) {
                setIsSaved(true);
            }
        });
    }, [currentUser, note?.id]);

    useEffect(() => {
        if (!note || !note.id) return;
        const q = query(collection(db, 'notes'), limit(100));
        getDocs(q).then(snap => {
            const stopWords = new Set([
                'the', 'a', 'an', 'is', 'of', 'and', 'or', 'in', 'on', 'to', 'for', 'with', 
                'at', 'by', 'from', 'as', 'about', 'your', 'my', 'our', 'their', 'her', 'his', 
                'its', 'it', 'this', 'that', 'these', 'those', 'be', 'are', 'was', 'were', 'been',
                'has', 'have', 'had', 'do', 'does', 'did', 'but', 'if', 'then', 'else', 'i', 'you',
                'he', 'she', 'we', 'they', 'us', 'them', 'me', 'him', 'her'
            ]);

            const getWords = (text) => {
                if (!text) return [];
                const tokens = text.toLowerCase().match(/\b[a-z0-9]+\b/g) || [];
                return tokens.filter(word => word.length >= 1 && !/^\d+$/.test(word) && !stopWords.has(word));
            };

            const currentWords = new Set([
                ...getWords(note.title),
                ...getWords(note.subject),
                ...getWords(note.description)
            ]);

            if (currentWords.size === 0) {
                setRelatedNotes([]);
                return;
            }

            const scoredNotes = snap.docs
                .map(doc => ({ id: doc.id, ...doc.data() }))
                .filter(n => n.id !== note.id)
                .map(n => {
                    const nWords = [
                        ...getWords(n.title),
                        ...getWords(n.subject),
                        ...getWords(n.description)
                    ];
                    let matches = 0;
                    const matchedWords = new Set();
                    for (const w of nWords) {
                        if (currentWords.has(w) && !matchedWords.has(w)) {
                            matches++;
                            matchedWords.add(w);
                        }
                    }
                    return { note: n, score: matches };
                })
                .filter(item => item.score > 0)
                .sort((a, b) => b.score - a.score)
                .map(item => item.note)
                .slice(0, 4);

            setRelatedNotes(scoredNotes);
        });
    }, [note?.id, note?.title, note?.subject, note?.description]);

    useEffect(() => {
        if (!note?.uploadedBy) return;
        getDoc(doc(db, 'users', note.uploadedBy)).then(snap => {
            if (snap.exists()) setUploaderProfile(snap.data());
        });
    }, [note?.uploadedBy]);

    useEffect(() => {
        const shouldLock = showLoginModal || showCreditsModal || showReportModal || isFullscreen || alertConfig.isOpen;
        if (shouldLock) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = 'unset';
        }
        return () => {
            document.body.style.overflow = 'unset';
        };
    }, [showLoginModal, showCreditsModal, showReportModal, isFullscreen, alertConfig.isOpen]);

    // Keyboard Shortcuts
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'ArrowRight' && page < maxPage) {
                setDirection(1);
                setPage(p => p + 1);
                setIsPageLoading(true);
            } else if (e.key === 'ArrowLeft' && page > 1) {
                setDirection(-1);
                setPage(p => p - 1);
                setIsPageLoading(true);
            } else if (e.key === 'Escape' && isFullscreen) {
                closeModals();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [page, maxPage, isFullscreen]);

    const handleSave = async () => {
        if (!currentUser) return openModal('login');
        const userRef = doc(db, 'users', currentUser.uid);
        try {
            if (isSaved) {
                await updateDoc(userRef, { savedNotes: arrayRemove(note.id) });
                setIsSaved(false);
            } else {
                await setDoc(userRef, { savedNotes: arrayUnion(note.id) }, { merge: true });
                setIsSaved(true);
            }
        } catch (e) {
            console.error(e);
        }
    };

    const handleDownload = async () => {
        if (!currentUser) {
            openModal('login');
            return;
        }
        const cost = config?.downloadCost || 1;
        const credits = userProfile?.credits ?? 5;
        if (currentUser.email !== 'mrsipun476@gmail.com' && credits < cost) {
            openModal('credits');
            return;
        }

        try {
            await updateDoc(doc(db, 'notes', note.id), { downloadCount: increment(1) });
            await setDoc(doc(db, 'users', currentUser.uid), {
                downloadHistory: arrayUnion(note.id),
                credits: increment(-cost)
            }, { merge: true });

            if (note.uploadedBy && note.uploadedBy !== currentUser.uid) {
                await setDoc(doc(db, 'users', note.uploadedBy), {
                    notifications: arrayUnion({
                        id: 'dl_' + Date.now() + Math.random().toString(36).substr(2, 5),
                        type: 'download',
                        title: 'Note Activity',
                        message: `Archive Access: A user has downloaded your resource "${note.title}".`,
                        time: new Date().toISOString(),
                        read: false
                    })
                }, { merge: true });
            }
        } catch (e) { console.error("Download tracking failed:", e); }
        downloadFile(note.fileURL, note.title);
    };

    const handleReport = async (e) => {
        if (e) e.preventDefault();
        if (!currentUser) return openModal('login');
        if (hasReported || !reportReason.trim()) return;

        setSubmittingReport(true);
        try {
            // 1. Primary Action: Log the report in the reports collection
            await addDoc(collection(db, 'reports'), {
                noteId: note.id,
                noteTitle: note.title,
                reporterId: currentUser.uid,
                uploaderId: note.uploadedBy,
                reason: reportReason.trim(),
                timestamp: new Date().toISOString(),
                status: 'pending'
            });

            // 2. Optional: Increment uploader's report count and notify them (may fail due to permissions)
            try {
                await setDoc(doc(db, 'users', note.uploadedBy), {
                    reports: increment(1),
                    notifications: arrayUnion({
                        id: 'rep_' + Date.now() + Math.random().toString(36).substr(2, 5),
                        type: 'report',
                        title: 'Compliance Alert',
                        message: `Internal Audit: Your note "${note.title}" has been flagged for review. Multiple violations may result in account restriction.`,
                        time: new Date().toISOString(),
                        read: false
                    })
                }, { merge: true });
            } catch (permError) {
                console.warn("Could not update uploader profile (expected security restriction):", permError);
            }

            setHasReported(true);
            clearReportDraft();
            closeModals();
            setAlertConfig({ isOpen: true, title: 'Success', message: 'Community report submitted. Thank you for keeping us safe!', type: 'success' });
        } catch (err) {
            console.error("Critical failure during reporting:", err);
            setAlertConfig({ isOpen: true, title: 'Error', message: 'Failed to submit report. Please try again.', type: 'error' });
        } finally {
            setSubmittingReport(false);
        }
    };

    const handleRate = async (score) => {
        if (!currentUser) return openModal('login');
        if (note.uploadedBy === currentUser.uid) {
            setAlertConfig({ isOpen: true, title: 'Action Denied', message: 'You cannot rate your own note.', type: 'warning' });
            return;
        }

        // Optimistic update
        const newRatings = { ...(note.ratings || {}), [currentUser.uid]: score };
        setNote(p => ({ ...p, ratings: newRatings }));
        setHoverScore(0); // Clear hover on rate

        try {
            // Use setDoc with merge: true for better compatibility with varied security rules
            await setDoc(doc(db, 'notes', note.id), {
                ratings: {
                    [currentUser.uid]: score
                }
            }, { merge: true });
        } catch (e) {
            console.error("Rating failed:", e);
            // Rollback on failure
            setNote(p => ({ ...p, ratings: note?.ratings || {} }));

            const isPermissionError = e.code === 'permission-denied' || e.message?.includes('permission');
            setAlertConfig({
                isOpen: true,
                title: isPermissionError ? 'Access Restricted' : 'Connection Issue',
                message: isPermissionError
                    ? 'Your account does not have permission to rate this specific note.'
                    : 'We couldn\'t save your rating. Please check your internet connection and try again.',
                type: 'error'
            });
        }
    };

    const handleShare = () => {
        if (navigator.share) navigator.share({ title: note.title, url: window.location.href });
        else {
            navigator.clipboard.writeText(window.location.href);
            setAlertConfig({ isOpen: true, title: 'Copied!', message: 'Note link copied to clipboard.', type: 'success' });
        }
    };

    const startChat = () => {
        if (!currentUser) return openModal('login');
        if (note.uploadedBy === currentUser.uid) {
            return setAlertConfig({ isOpen: true, title: 'Action Denied', message: 'You cannot chat with yourself.', type: 'warning' });
        }

        // Consistent room ID: uid1_uid2 where uid1 < uid2
        const roomId = [currentUser.uid, note.uploadedBy].sort().join('_');
        navigate(`/chat/${roomId}?target=${note.uploadedBy}&name=${encodeURIComponent(note.userName || 'Student')}&noteId=${note.id}&noteTitle=${encodeURIComponent(note.title)}`);
    };

    const ratings = note?.ratings || {};
    const ratingValues = Object.values(ratings);
    const avgRating = ratingValues.length ? (ratingValues.reduce((a, b) => a + b, 0) / ratingValues.length).toFixed(1) : 0;
    const userRating = currentUser ? ratings[currentUser.uid] || 0 : 0;

    // Common Header for both loading and loaded states
    const Header = (
        <div style={{
            position: 'relative',
            background: 'rgba(255, 255, 255, 0.9)',
            backdropFilter: 'blur(12px)',
            padding: '0.85rem 1rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.85rem',
            borderBottom: 'none',
            width: '100%'
        }}>
            <button onClick={() => navigate(-1)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-main)', display: 'flex', alignItems: 'center', padding: '0.25rem' }}>
                <ChevronLeft size={24} />
            </button>

            <div
                onClick={() => navigate('/search')}
                style={{
                    flex: 1,
                    background: 'var(--bg-main)',
                    borderRadius: '50px',
                    padding: '0.65rem 1.25rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.75rem',
                    cursor: 'pointer',
                    border: '1px solid rgba(0,0,0,0.08)',
                    boxShadow: 'var(--shadow-inset)'
                }}
            >
                <Search size={17} color="var(--text-muted)" />
                <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem', fontWeight: '600' }}>Search for notes...</span>
            </div>

            <div
                onClick={() => navigate('/credits')}
                style={{
                    width: '36px', height: '36px',
                    borderRadius: '50%', background: 'var(--bg-main)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    position: 'relative', cursor: 'pointer',
                    border: '1px solid rgba(0,0,0,0.04)',
                    boxShadow: 'var(--shadow-inset)'
                }}>
                <div style={{
                    background: '#10b981', color: 'white',
                    fontSize: '0.6rem', fontWeight: '900',
                    padding: '1px 5px', borderRadius: '50px',
                    position: 'absolute', top: '-4px', right: '-4px',
                    border: '2px solid white',
                    boxShadow: '0 2px 4px rgba(16,185,129,0.2)'
                }}>
                    {userProfile?.credits ?? 0}
                </div>
                <Zap size={16} fill="#f59e0b" color="#f59e0b" />
            </div>
        </div>
    );

    const seoImage = note?.fileURL
        ? note.fileURL.replace('.pdf', '.jpg').replace('/upload/', '/upload/w_1200,h_630,c_fill,pg_1,q_auto,f_jpg/')
        : undefined;

    if (loading) return (
        <div style={{ width: '100%', maxWidth: '100vw', overflowX: 'hidden', position: 'relative' }}>
            <SEO title={seoTitle} description={seoDesc} image={seoImage} />
            {Header}
            <main className="container note-details-container" style={{ paddingTop: '1.5rem', paddingBottom: '5rem' }}>
                <style>{`
                    .skeleton-preview-slider {
                        width: 100%;
                        aspect-ratio: 1/1.414;
                        max-width: 420px;
                        margin: 0 auto;
                        border-radius: 16px;
                        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.04);
                        border: 1px solid rgba(0,0,0,0.06);
                    }
                    .skeleton-title {
                        width: 90%;
                        height: 24px;
                        border-radius: 6px;
                    }
                    .skeleton-subtitle {
                        width: 60%;
                        height: 18px;
                        border-radius: 6px;
                    }
                    .skeleton-text-line {
                        width: 100%;
                        height: 12px;
                        border-radius: 4px;
                    }
                    .skeleton-btn {
                        width: 100%;
                        height: 42px;
                        border-radius: 50px;
                    }
                    .skeleton-action-btn {
                        height: 36px;
                        border-radius: 50px;
                    }
                    .skeleton-avatar {
                        width: 36px;
                        height: 36px;
                        border-radius: 50%;
                    }
                    .skeleton-uploader-btn {
                        width: 70px;
                        height: 32px;
                        border-radius: 50px;
                    }
                    .skeleton-stat-box {
                        width: 45px;
                        height: 18px;
                        border-radius: 4px;
                    }
                    .skeleton-stat-lbl {
                        width: 60px;
                        height: 10px;
                        border-radius: 3px;
                    }
                    .skeleton-badge {
                        width: 80px;
                        height: 18px;
                        border-radius: 50px;
                    }
                    .skeleton-related-card {
                        padding: 0.75rem;
                        display: flex;
                        gap: 1rem;
                        align-items: center;
                    }
                    .skeleton-related-thumb {
                        width: 60px;
                        height: 80px;
                        border-radius: 6px;
                        flex-shrink: 0;
                    }
                `}</style>
                <div className="detail-grid">
                    {/* LEFT: Preview Skeleton */}
                    <div style={{ padding: 'var(--preview-p)', width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                        <div className="skeleton-preview-slider shimmer" />
                    </div>

                    {/* RIGHT: Sidebar Skeleton */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                        {/* Card 1: Note Details */}
                        <div className="soft-card" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                            {/* Badges */}
                            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                                <div className="skeleton-badge shimmer" />
                                <div className="skeleton-badge shimmer" style={{ width: '50px' }} />
                            </div>

                            {/* Title */}
                            <div className="skeleton-title shimmer" />
                            <div className="skeleton-subtitle shimmer" />

                            {/* Description */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '0.25rem' }}>
                                <div className="skeleton-text-line shimmer" />
                                <div className="skeleton-text-line shimmer" style={{ width: '95%' }} />
                                <div className="skeleton-text-line shimmer" style={{ width: '80%' }} />
                            </div>

                            {/* Stats */}
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.75rem 0', borderTop: '1px solid rgba(0,0,0,0.05)', borderBottom: '1px solid rgba(0,0,0,0.05)', marginTop: '0.5rem' }}>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                    <div className="skeleton-stat-box shimmer" />
                                    <div className="skeleton-stat-lbl shimmer" />
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '6px' }}>
                                    <div className="skeleton-stat-box shimmer" style={{ width: '80px', height: '14px' }} />
                                    <div className="skeleton-stat-lbl shimmer" style={{ width: '70px' }} />
                                </div>
                            </div>

                            {/* Download Button */}
                            <div className="skeleton-btn shimmer" />

                            {/* Action Buttons */}
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem' }}>
                                <div className="skeleton-action-btn shimmer" />
                                <div className="skeleton-action-btn shimmer" />
                                <div className="skeleton-action-btn shimmer" />
                            </div>
                        </div>

                        {/* Card 2: Uploader Info */}
                        <div className="soft-card" style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                                <div className="skeleton-avatar shimmer" />
                                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                    <div className="skeleton-stat-lbl shimmer" style={{ width: '50px', height: '8px' }} />
                                    <div className="skeleton-stat-box shimmer" style={{ width: '100px', height: '14px' }} />
                                </div>
                                <div className="skeleton-uploader-btn shimmer" />
                            </div>

                            {/* Info Grid */}
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', padding: '0.75rem', background: 'rgba(0,0,0,0.02)', borderRadius: '14px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                    <div className="shimmer" style={{ width: '13px', height: '13px', borderRadius: '3px' }} />
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                        <div className="shimmer" style={{ width: '30px', height: '6px', borderRadius: '2px' }} />
                                        <div className="shimmer" style={{ width: '50px', height: '10px', borderRadius: '3px' }} />
                                    </div>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                    <div className="shimmer" style={{ width: '13px', height: '13px', borderRadius: '3px' }} />
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                        <div className="shimmer" style={{ width: '30px', height: '6px', borderRadius: '2px' }} />
                                        <div className="shimmer" style={{ width: '50px', height: '10px', borderRadius: '3px' }} />
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Related Notes Skeleton (Full Width) */}
                <div style={{ width: '100%', marginTop: '3rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                    <div className="shimmer" style={{ width: '90px', height: '14px', borderRadius: '4px', marginLeft: '0.5rem' }} />
                    <div className="related-notes-desktop-row">
                        {[1, 2, 3, 4].map(i => (
                            <div key={i} className="skeleton-related-card soft-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', padding: '0.75rem', alignItems: 'stretch' }}>
                                <div className="skeleton-related-thumb shimmer" style={{ width: '100%', height: '120px', borderRadius: '8px' }} />
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                    <div className="shimmer" style={{ width: '80%', height: '14px', borderRadius: '4px' }} />
                                    <div className="shimmer" style={{ width: '40%', height: '10px', borderRadius: '3px' }} />
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </main>
        </div>
    );

    if (!note) return (
        <div style={{ textAlign: 'center', padding: '3rem 1rem' }}>
            <SEO title={seoTitle} description={seoDesc} image={seoImage} />
              <h1 style={{ fontWeight: '900' }}>Note not found</h1>
            <button onClick={() => navigate('/')} className="btn-pill btn-dark" style={{ marginTop: '1rem' }}>Go Home</button>
        </div>
    );

    const previewUrl = note.fileURL
        .replace('.pdf', '.jpg')
        .replace('/upload/', `/upload/w_900,c_limit,pg_${page},q_auto,f_auto/`);

    const fullscreenUrl = note.fileURL
        .replace('.pdf', '.jpg')
        .replace('/upload/', `/upload/w_1800,c_limit,pg_${page},q_auto,f_auto/`);

    const meta = [
        { icon: User, label: 'By', value: note.userName || 'Student' },
        { icon: Calendar, label: 'Date', value: note.createdAt?.toDate().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' }) },
        { icon: Book, label: 'Subject', value: note.subject }
    ];

    return (
        <div style={{ width: '100%', maxWidth: '100vw', overflowX: 'hidden', position: 'relative' }}>
            <SEO title={seoTitle} description={seoDesc} image={seoImage} />
            {Header}
            <main className="container note-details-container" style={{ paddingTop: '1.5rem', paddingBottom: '5rem' }}>

                <style>{`
                :root {
                    --preview-h: 650px;
                    --preview-inner-h: 620px;
                    --preview-img-h: 820px;
                    --preview-p: 1.5rem;
                    --card-p: 1.25rem;
                }
                .note-details-container {
                    transition: padding 0.3s ease;
                }
                .preview-arrow { display: flex; align-items: center; justify-content: center; position: absolute; top: 50%; transform: translateY(-50%); z-index: 20; background: #000; border: none; border-radius: 50%; padding: 0.65rem; box-shadow: none; cursor: pointer; transition: all 0.2s; color: #fff; }
                .preview-arrow:hover { background: #333; transform: translateY(-50%) scale(1.05); }
                .fullscreen-overlay { position: fixed; inset: 0; z-index: 5000; background: rgba(0,0,0,0.95); display: flex; align-items: center; justify-content: center; backdrop-filter: blur(10px); }
                .fs-btn { position: absolute; z-index: 100; background: rgba(0, 0, 0, 0.5); color: #fff; border: 1px solid rgba(255, 255, 255, 0.2); border-radius: 50%; width: 44px; height: 44px; display: flex; align-items: center; justify-content: center; cursor: pointer; transition: all 0.2s; backdrop-filter: blur(15px); }
                .fs-btn:hover { background: rgba(0, 0, 0, 0.75); transform: scale(1.05); border-color: rgba(255, 255, 255, 0.4); }
                .fs-trigger { position: absolute; top: 1.5rem; right: 1.5rem; z-index: 30; background: var(--primary); border: none; border-radius: 50%; width: 38px; height: 38px; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 12px rgba(0,0,0,0.15); color: #fff; transition: all 0.2s; cursor: pointer; }
                .fs-trigger:hover { transform: scale(1.05); background: #000; }
                @media (max-width: 768px) { 
                    :root {
                        --preview-h: 480px;
                        --preview-inner-h: 450px;
                        --preview-img-h: 440px;
                        --preview-p: 0.75rem;
                        --card-p: 0.75rem;
                    }
                    .preview-arrow { display: none !important; } 
                    .fs-trigger { box-shadow: none !important; top: 1rem; right: 1rem; background: var(--primary); }
                }
                @media (max-width: 480px) {
                    :root {
                        --preview-p: 0.5rem;
                        --card-p: 0.5rem;
                    }
                    .note-details-container {
                        padding-left: 0.5rem !important;
                        padding-right: 0.5rem !important;
                    }
                }
                .related-notes-desktop-row {
                    display: grid;
                    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
                    gap: 1.5rem;
                }
                @media (max-width: 640px) {
                    .related-notes-desktop-row {
                        grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
                        gap: 0.75rem;
                    }
                }
            `}</style>

                <AnimatePresence>
                    {isFullscreen && (
                        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fullscreen-overlay"
                            onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
                            <button onClick={() => closeModals()} style={{ position: 'absolute', top: '2rem', right: '2rem' }} className="fs-btn">
                                <X size={24} />
                            </button>

                            {page > 1 && (
                                <button className="preview-arrow" onClick={() => { setDirection(-1); setPage(p => p - 1); setIsPageLoading(true); }} style={{ left: '2rem', position: 'fixed', background: 'rgba(0, 0, 0, 0.5)', color: '#fff', border: '1px solid rgba(255, 255, 255, 0.2)', backdropFilter: 'blur(15px)', boxShadow: 'none' }}>
                                    <ChevronLeft size={32} />
                                </button>
                            )}
                            {page < maxPage && !imgError && (
                                <button className="preview-arrow" onClick={() => { setDirection(1); setPage(p => p + 1); setIsPageLoading(true); }} style={{ right: '2rem', position: 'fixed', background: 'rgba(0, 0, 0, 0.5)', color: '#fff', border: '1px solid rgba(255, 255, 255, 0.2)', backdropFilter: 'blur(15px)', boxShadow: 'none' }}>
                                    <ChevronRight size={32} />
                                </button>
                            )}

                            {/* Stable Loader (Outside transition container) */}
                            <AnimatePresence>
                                {isPageLoading && (
                                    <motion.div
                                        initial={{ opacity: 0 }}
                                        animate={{ opacity: 1 }}
                                        exit={{ opacity: 0 }}
                                        style={{ position: 'absolute', zIndex: 60, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1.25rem' }}
                                    >
                                        <div className="loader-ring" style={{ width: '50px', height: '50px', borderRadius: '50%', border: '3px solid rgba(99, 102, 241, 0.1)', borderTopColor: 'var(--primary-accent)', animation: 'spin 1s linear infinite' }} />
                                        <span style={{ color: 'rgba(255,255,255,0.6)', fontSize: '0.75rem', fontWeight: '800', letterSpacing: '2px', textTransform: 'uppercase' }}>Synchronizing...</span>
                                    </motion.div>
                                )}
                            </AnimatePresence>

                            <AnimatePresence mode="wait">
                                <motion.div key={page}
                                    initial={{ opacity: 0, x: direction * 50 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    exit={{ opacity: 0, x: direction * -50 }}
                                    transition={{ duration: 0.3, ease: 'easeOut' }}
                                    style={{ width: '100%', height: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
                                    <img src={fullscreenUrl} alt={`${note?.title || 'Note'} - Page ${page} (Full Screen)`}
                                        onLoad={handleImageLoad}
                                        style={{
                                            maxWidth: '100%', maxHeight: '90vh', objectFit: 'contain',
                                            borderRadius: '0px', boxShadow: '0 30px 60px rgba(0,0,0,0.6)',
                                            opacity: isPageLoading ? 0 : 1, transition: 'opacity 0.4s ease'
                                        }} />
                                </motion.div>
                            </AnimatePresence>

                            {/* ESC Hint Top-Left */}
                            <div style={{ position: 'absolute', top: '2.25rem', left: '2.25rem', zIndex: 100, display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                <div style={{ background: 'rgba(255, 255, 255, 0.15)', border: '1px solid rgba(255, 255, 255, 0.25)', padding: '0.35rem 0.65rem', borderRadius: '8px', color: '#fff', fontSize: '0.65rem', fontWeight: '900', boxShadow: 'none', backdropFilter: 'blur(10px)' }}>ESC</div>
                                <span style={{ color: 'rgba(255,255,255,0.5)', fontSize: '0.6rem', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '1.2px' }}>
                                    Exit Preview
                                </span>
                            </div>

                            <div style={{ position: 'absolute', bottom: '2.5rem', left: '50%', transform: 'translateX(-50%)', zIndex: 100 }}>
                                <div style={{ color: '#fff', fontSize: '0.75rem', fontWeight: '900', background: 'rgba(0, 0, 0, 0.6)', padding: '0.45rem 1.25rem', borderRadius: '50px', border: '1px solid rgba(255, 255, 255, 0.2)', backdropFilter: 'blur(15px)', boxShadow: 'none', letterSpacing: '0.5px' }}>
                                    Page {page} of {maxPage}
                                </div>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>

                {/* ── Responsive Detail Layout ── */}
                <div className="detail-grid">
                    {/* LEFT: Preview + Info */}
                    <motion.section initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
                        {/* PDF Preview Slider */}
                        <div className="preview-touch-area"
                            onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}
                            style={{ position: 'relative', borderRadius: 'var(--radius-card)', padding: 'var(--preview-p)', width: '100%', minHeight: 'var(--preview-h)', overflow: 'hidden', touchAction: 'pan-y', marginBottom: '1.25rem', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>

                            <button className="fs-trigger" onClick={() => { openFullscreen(); setIsPageLoading(true); }} title="View Full Screen">
                                <Maximize size={18} />
                            </button>

                            {/* Prev Arrow Desktop */}
                            {page > 1 && (
                                <button className="preview-arrow" onClick={() => { setDirection(-1); setPage(p => p - 1); setIsPageLoading(true); }} style={{ left: '0.75rem' }}>
                                    <ChevronLeft size={20} />
                                </button>
                            )}

                            <div style={{ position: 'relative', width: '100%', flex: 1, display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: isLandscape ? '280px' : 'var(--preview-inner-h)', overflow: 'hidden', alignSelf: 'stretch' }}>
                                <AnimatePresence initial={false} custom={direction} mode="wait">
                                    <motion.div
                                        key={page}
                                        custom={direction}
                                        initial={{ opacity: 0, x: direction * 30 }}
                                        animate={{ opacity: 1, x: 0 }}
                                        exit={{ opacity: 0, x: direction * -30 }}
                                        transition={{
                                            x: { type: "spring", stiffness: 300, damping: 30 },
                                            opacity: { duration: 0.2 }
                                        }}
                                        style={{ width: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center' }}
                                    >
                                        <div style={{ position: 'relative', display: 'flex', justifyContent: 'center', alignItems: 'center', width: '100%', maxWidth: isLandscape ? '800px' : '420px' }}>
                                            {isPageLoading && <div style={{ width: '100%', display: 'flex', justifyContent: 'center' }}><PageSkeleton /></div>}
                                            <div className="paper-depth"
                                                onClick={() => { openFullscreen(); setIsPageLoading(true); }}
                                                style={{
                                                    position: 'relative',
                                                    display: (imgError || isPageLoading) ? 'none' : 'inline-block',
                                                    transform: 'none',
                                                    overflow: 'hidden',
                                                    margin: '0 auto',
                                                    width: isLandscape ? '100%' : 'auto',
                                                    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.08)',
                                                    border: '1px solid rgba(0,0,0,0.12)',
                                                    cursor: 'pointer'
                                                }}>
                                                <img src={previewUrl} alt={`${note?.title || 'Note'} - Page ${page}`}
                                                    onLoad={handleImageLoad}
                                                    onError={() => {
                                                        if (page > 1) {
                                                            setMaxPage(page - 1);
                                                            setPage(page - 1);
                                                        } else {
                                                            setImgError(true);
                                                        }
                                                    }}
                                                    style={{
                                                        maxWidth: '100%', height: 'auto', maxHeight: isLandscape ? '450px' : 'var(--preview-img-h)',
                                                        display: 'block', objectFit: 'contain',
                                                        pointerEvents: 'none',
                                                        opacity: isPageLoading ? 0 : 1, transition: 'opacity 0.3s ease'
                                                    }} />
                                            </div>
                                        </div>
                                    </motion.div>
                                </AnimatePresence>
                            </div>

                            {/* Next Arrow Desktop */}
                            {page < maxPage && !imgError && (
                                <button className="preview-arrow" onClick={() => { setDirection(1); setPage(p => p + 1); setIsPageLoading(true); }} style={{ right: '0.75rem' }}>
                                    <ChevronRight size={20} />
                                </button>
                            )}

                            {/* Navigation Dots / Indicator */}
                            {!imgError && maxPage > 1 && (
                                <div style={{ position: 'absolute', bottom: '0.2rem', left: '0', right: '0', display: 'flex', justifyContent: 'center', gap: '6px', zIndex: 20 }}>
                                    {isDiscoveringPages ? (
                                        <div style={{
                                            background: 'rgba(255,255,255,0.85)',
                                            backdropFilter: 'blur(8px)',
                                            padding: '0.2rem 0.75rem',
                                            borderRadius: '50px',
                                            fontSize: '0.6rem',
                                            fontWeight: '500',
                                            color: 'var(--text-main)',
                                            boxShadow: 'var(--shadow-light)',
                                            letterSpacing: '0.5px',
                                            textTransform: 'uppercase',
                                            border: '0.5px solid rgba(0, 0, 0, 0.12)',
                                            display: 'flex', alignItems: 'center', gap: '6px'
                                        }}>
                                            Page {page} <Loader2 size={10} style={{ animation: 'spin 1s linear infinite' }} />
                                        </div>
                                    ) : maxPage <= 12 ? (
                                        Array.from({ length: maxPage }).map((_, i) => (
                                            <div key={i} onClick={() => { setDirection(i + 1 > page ? 1 : -1); setPage(i + 1); setIsPageLoading(true); }}
                                                style={{
                                                    width: page === i + 1 ? '24px' : '8px',
                                                    height: '8px', borderRadius: '50px',
                                                    background: page === i + 1 ? 'var(--primary)' : 'rgba(0,0,0,0.15)',
                                                    cursor: 'pointer', transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)'
                                                }} />
                                        ))
                                    ) : (
                                        <div style={{
                                            background: 'rgba(255,255,255,0.85)',
                                            backdropFilter: 'blur(8px)',
                                            padding: '0.2rem 0.75rem',
                                            borderRadius: '50px',
                                            fontSize: '0.6rem',
                                            fontWeight: '500',
                                            color: 'var(--text-main)',
                                            boxShadow: 'var(--shadow-light)',
                                            border: '0.5px solid rgba(0, 0, 0, 0.12)',
                                            letterSpacing: '0.5px',
                                            textTransform: 'uppercase'
                                        }}>
                                            Page {page} of {maxPage}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                    </motion.section>

                    {/* RIGHT: Sidebar */}
                    <motion.aside
                        initial={{ opacity: 0, x: 20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.1 }}
                        style={{ position: 'sticky', top: '5.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}
                    >
                        {/* Card 1: Note Header & CTA */}
                        <div className="soft-card" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                            {/* Status Badges */}
                            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                                <span style={{ background: 'var(--primary)', color: '#fff', padding: '0.15rem 0.5rem', borderRadius: '50px', fontSize: '0.6rem', fontWeight: '800', letterSpacing: '0.5px', display: 'flex', alignItems: 'center' }}>
                                    {note.subject?.toUpperCase()}
                                </span>
                                {note.verified && (
                                    <VerifiedBadge showText={false} size={12} />
                                )}
                                {note.downloadCount > 9 && (
                                    <span style={{ background: 'rgba(245,158,11,0.1)', color: '#f59e0b', display: 'flex', alignItems: 'center', gap: '4px', padding: '0.2rem 0.6rem', borderRadius: '50px', fontSize: '0.65rem', fontWeight: '800', letterSpacing: '0.5px' }}>
                                        <Flame size={12} fill="currentColor" /> Top Rated
                                    </span>
                                )}
                            </div>

                            {/* Title */}
                            <h1 style={{ fontSize: '1rem', fontWeight: '300', lineHeight: 1.2, letterSpacing: '-0.3px', color: 'var(--text-main)', wordBreak: 'break-word', margin: 0 }}>
                                {note.title}
                            </h1>

                            {/* Description */}
                            <p style={{ fontSize: '0.75rem', lineHeight: 1.5, fontWeight: '500', color: 'var(--text-muted)', whiteSpace: 'pre-wrap', margin: '-0.25rem 0 0.25rem 0' }}>
                                {note.description || 'No description provided.'}
                            </p>

                            {/* Stats Bar */}
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.75rem 0', borderTop: '1px solid rgba(0,0,0,0.05)', borderBottom: '1px solid rgba(0,0,0,0.05)' }}>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                    <span style={{ fontSize: '1.25rem', fontWeight: '900', color: 'var(--text-main)', lineHeight: 1 }}>{note.downloadCount || 0}</span>
                                    <span style={{ fontSize: '0.6rem', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Downloads</span>
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
                                    <div style={{ display: 'flex', gap: '2px', cursor: 'pointer' }} onClick={() => {
                                        const ratingRow = document.getElementById('interactive-rating');
                                        if (ratingRow) ratingRow.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                    }}>
                                        {[1, 2, 3, 4, 5].map(star => (
                                            <Star key={star} size={15} fill={star <= (userRating || Math.floor(avgRating)) ? "#f59e0b" : "none"} color={star <= (userRating || Math.floor(avgRating)) ? "#f59e0b" : "var(--text-muted)"} strokeWidth={star <= (userRating || Math.floor(avgRating)) ? 0 : 2} />
                                        ))}
                                    </div>
                                    <span style={{ fontSize: '0.65rem', fontWeight: '800', color: 'var(--text-main)' }}>{avgRating} Avg Rating</span>
                                </div>
                            </div>

                            {/* Primary CTA */}
                            <button onClick={handleDownload} className="btn-pill btn-dark" style={{ width: '100%', justifyContent: 'center', padding: '0.7rem', fontSize: '0.85rem' }}>
                                <Download size={16} /> Download PDF
                            </button>

                            {/* Quick Action Row */}
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem' }}>
                                <button onClick={handleSave} className="btn-pill" style={{ padding: '0.6rem', background: isSaved ? 'var(--primary)' : 'var(--bg-main)', color: isSaved ? '#fff' : 'var(--text-main)', fontSize: '0.7rem' }}>
                                    <Bookmark size={16} fill={isSaved ? "currentColor" : "none"} /> {isSaved ? 'Saved' : 'Save'}
                                </button>
                                <button onClick={handleShare} className="btn-pill" style={{ padding: '0.6rem', background: 'var(--bg-main)', color: 'var(--text-main)', fontSize: '0.7rem' }}>
                                    <Share2 size={16} /> Share
                                </button>
                                <button onClick={() => {
                                    if (!currentUser) return openModal('login');
                                    if (note.uploadedBy === currentUser?.uid) {
                                        setAlertConfig({ isOpen: true, title: 'Action Denied', message: 'You cannot report your own uploaded note.', type: 'warning' });
                                    } else {
                                        openModal('report');
                                    }
                                }} className="btn-pill" disabled={hasReported} style={{ padding: '0.6rem', background: 'var(--bg-main)', color: hasReported ? '#dc2626' : 'var(--text-main)', fontSize: '0.7rem', opacity: hasReported ? 0.7 : (note.uploadedBy === currentUser?.uid ? 0.5 : 1) }}>
                                    <Flag size={16} fill={hasReported ? "currentColor" : "none"} /> Report
                                </button>
                            </div>
                        </div>

                        {/* Card 2: File Info & Community */}
                        <div className="soft-card" style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                            {/* Profile Header & Primary Action */}
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', paddingBottom: '0.25rem' }}>
                                <Avatar
                                    src={uploaderProfile?.photoURL || note.userPhoto}
                                    name={uploaderProfile?.displayName || note.userName || 'S'}
                                    size="36px"
                                />
                                <div style={{ flex: 1 }}>
                                    <span style={{ display: 'block', fontSize: '0.5rem', fontWeight: '800', textTransform: 'uppercase', color: 'var(--text-muted)', letterSpacing: '0.5px' }}>Uploader</span>
                                    <span style={{ fontWeight: '900', fontSize: '0.85rem', color: 'var(--text-main)' }}>{note.userName || 'Student'}</span>
                                </div>
                                <button onClick={startChat} className="btn-pill" style={{ padding: '0.5rem 0.8rem', background: 'white', color: 'var(--primary)', fontWeight: '900', fontSize: '0.7rem', border: '1px solid rgba(0,0,0,0.02)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                    <MessageSquare size={14} /> Chat
                                </button>
                            </div>

                            {/* Info Grid */}
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', padding: '0.75rem', background: 'rgba(0,0,0,0.02)', borderRadius: '14px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                    <Calendar size={13} color="var(--text-muted)" />
                                    <div>
                                        <span style={{ display: 'block', fontSize: '0.45rem', fontWeight: '800', textTransform: 'uppercase', color: 'var(--text-muted)' }}>Date</span>
                                        <span style={{ fontSize: '0.7rem', fontWeight: '800', color: 'var(--text-main)' }}>
                                            {note.createdAt?.seconds
                                                ? new Date(note.createdAt.seconds * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' })
                                                : (note.createdAt ? new Date(note.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' }) : 'N/A')}
                                        </span>
                                    </div>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                    <Book size={13} color="var(--text-muted)" />
                                    <div>
                                        <span style={{ display: 'block', fontSize: '0.45rem', fontWeight: '800', textTransform: 'uppercase', color: 'var(--text-muted)' }}>Subject</span>
                                        <span style={{ fontSize: '0.7rem', fontWeight: '800', color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '80px', display: 'block' }}>{note.subject}</span>
                                    </div>
                                </div>
                            </div>

                            <div id="interactive-rating" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.25rem 0.5rem' }}>
                                <span style={{ fontSize: '0.55rem', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Tap to Rate</span>
                                <div style={{ display: 'flex', gap: '4px' }}>
                                    {[1, 2, 3, 4, 5].map(star => (
                                        <button
                                            key={star}
                                            type="button"
                                            onClick={(e) => { e.preventDefault(); handleRate(star); }}
                                            onMouseEnter={() => window.innerWidth > 768 && setHoverScore(star)}
                                            onMouseLeave={() => window.innerWidth > 768 && setHoverScore(0)}
                                            style={{
                                                border: 'none',
                                                background: 'none',
                                                cursor: 'pointer',
                                                padding: '8px 4px', // Increased touch target
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                touchAction: 'manipulation'
                                            }}
                                        >
                                            <Star size={18} fill={star <= (hoverScore || userRating) ? "#f59e0b" : "none"} color={star <= (hoverScore || userRating) ? "#f59e0b" : "var(--text-muted)"} strokeWidth={star <= (hoverScore || userRating) ? 0 : 2} />
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>

                    </motion.aside>
                </div>

                {/* Related Notes (Full Width Row) */}
                {relatedNotes.length > 0 && (
                    <div style={{ marginTop: '3.5rem', width: '100%' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.25rem' }}>
                            <div style={{ width: '4px', height: '14px', background: 'var(--primary-accent)', borderRadius: '4px' }}></div>
                            <span style={{ fontSize: '0.65rem', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px', paddingLeft: '0.2rem' }}>Related Notes</span>
                        </div>
                        <div className="related-notes-desktop-row">
                            {relatedNotes.map(rn => (
                                <NoteCard key={rn.id} note={rn} compact={true} />
                            ))}
                        </div>
                    </div>
                )}

                {/* Report Modal */}
                {/* Report Modal - Using createPortal for correct mobile stacking context */}
                {typeof document !== 'undefined' && createPortal(
                    <AnimatePresence>
                        {showReportModal && (
                            <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                className="modal-overlay"
                                onClick={closeModals}
                            >
                                <motion.div
                                    initial={{ scale: 0.8, opacity: 0, y: 20 }}
                                    animate={{ scale: 1, opacity: 1, y: 0 }}
                                    exit={{ scale: 0.8, opacity: 0, y: 20 }}
                                    className="modal-content"
                                    onClick={e => e.stopPropagation()}
                                    style={{ textAlign: 'left', padding: '2rem', maxHeight: '90vh', overflowY: 'auto' }}
                                >
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '1rem', color: '#dc2626' }}>
                                        <Flag size={24} fill="#dc2626" />
                                        <h2 style={{ fontSize: '1.5rem', fontWeight: '900', margin: 0, color: 'var(--text-main)' }}>Report Note</h2>
                                    </div>
                                    <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginBottom: '1.25rem', fontWeight: '600' }}>
                                        Help us understand what's wrong with this note. Excessive spam reporting is taken seriously.
                                    </p>

                                    <form onSubmit={handleReport}>
                                        <textarea
                                            required
                                            placeholder="Briefly describe the issue (spam, wrong subject, incorrect content...)"
                                            value={reportReason}
                                            onChange={(e) => setReportReason(e.target.value)}
                                            style={{
                                                width: '100%',
                                                height: '100px',
                                                padding: '1rem',
                                                borderRadius: '16px',
                                                background: 'var(--bg-main)',
                                                border: '1px solid rgba(0,0,0,0.05)',
                                                boxShadow: 'var(--shadow-inset)',
                                                fontSize: '0.85rem',
                                                fontWeight: '600',
                                                outline: 'none',
                                                resize: 'none',
                                                marginBottom: '1.5rem'
                                            }}
                                        />
                                        <div style={{ display: 'flex', gap: '0.75rem' }}>
                                            <button
                                                type="button"
                                                onClick={closeModals}
                                                className="btn-pill"
                                                style={{ flex: 1, padding: '0.75rem', fontSize: '0.85rem' }}
                                            >
                                                Cancel
                                            </button>
                                            <button
                                                type="submit"
                                                disabled={submittingReport || !reportReason.trim()}
                                                className="btn-pill"
                                                style={{
                                                    flex: 2,
                                                    padding: '0.75rem',
                                                    background: '#dc2626',
                                                    color: 'white',
                                                    fontSize: '0.85rem',
                                                    opacity: (submittingReport || !reportReason.trim()) ? 0.6 : 1,
                                                    boxShadow: '4px 4px 12px rgba(220, 38, 38, 0.3)'
                                                }}
                                            >
                                                {submittingReport ? 'Reporting...' : 'Submit Report'}
                                            </button>
                                        </div>
                                    </form>
                                </motion.div>
                            </motion.div>
                        )}
                    </AnimatePresence>,
                    document.body
                )}

                {/* Login and Credits Modals */}
                <ConfirmModal
                    isOpen={showLoginModal}
                    title="Authentication Required"
                    message="👉 Login to download this file"
                    confirmText="Login Now"
                    cancelText="Cancel"
                    onConfirm={() => navigate('/login')}
                    onCancel={closeModals}
                    type="warning"
                />
                <ConfirmModal
                    isOpen={showCreditsModal}
                    title="Community Reciprocity"
                    message={`You're out of download credits! Share your knowledge to unlock premium access. Each upload grants +${config?.creditsPerUpload || 5} free downloads!`}
                    confirmText="Upload Notes"
                    cancelText="Not right now"
                    onConfirm={() => navigate('/upload')}
                    onCancel={closeModals}
                    type="warning"
                />
                <AlertModal
                    isOpen={alertConfig.isOpen}
                    title={alertConfig.title}
                    message={alertConfig.message}
                    type={alertConfig.type}
                    onConfirm={() => setAlertConfig({ ...alertConfig, isOpen: false })}
                />
            </main>
        </div>
    );
};

const NoteDetails = () => {
    const { id, slug } = useParams();
    return <NoteDetailsComponent key={id || slug} />;
};

export default NoteDetails;
