import SEO from '../components/SEO';
import React, { useEffect, useState, useRef } from 'react';

import { createPortal } from 'react-dom';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { doc, getDoc, updateDoc, increment, arrayUnion, arrayRemove, setDoc, addDoc, deleteDoc, collection, query, where, limit, getDocs, onSnapshot, orderBy } from 'firebase/firestore';
import { db } from '../services/firebase';
import { Download, ChevronLeft, ChevronRight, Calendar, User, Book, Share2, Bookmark, CheckCircle2, Flame, Flag, Star, Maximize, X, MessageSquare, Loader2, Search, Zap, Copy, Check, Image as ImageIcon, Link2, HardDrive, BookOpen, Trash2, ThumbsUp, Send, CornerDownRight, HelpCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { useConfig } from '../context/ConfigContext';
import { ConfirmModal, AlertModal } from '../components/Feedback';
import VerifiedBadge from '../components/VerifiedBadge';
import NoteCard from '../components/NoteCard';
import Avatar from '../components/Avatar';
import { usePersistentState } from '../hooks/usePersistentState';
import { downloadFile } from '../services/download';
import { useNotesCache } from '../context/NotesContext';
import { generateBrandedShareCardFile } from '../services/shareCardGenerator';
import { hasOfflineNote, saveOfflineNote, removeOfflineNote } from '../services/offlineLibrary';
import { buildPreDownloadSpecs } from '../utils/pdfMetadata';
import {
    QUESTION_TAGS,
    clampQuestionPage,
    buildPageQuestionPayload,
    buildReplyPayload,
    countQuestionsPerPage,
    filterAndSortQuestions,
    formatRelativeTimeShort
} from '../utils/pageQuestions';

const NoteDetailsComponent = () => {
    const { id, slug } = useParams();
    const navigate = useNavigate();
    const { currentUser, userProfile } = useAuth();
    const config = useConfig();
    const notesCache = useNotesCache();

    // Instant initial load from in-memory cache
    const cachedInitial = slug 
        ? notesCache.getCachedNoteBySlug(slug) 
        : id 
        ? notesCache.getCachedNote(id) 
        : null;

    const [note, setNote] = useState(cachedInitial);
    const [loading, setLoading] = useState(!cachedInitial);

    // Dynamic SEO – derived from the fetched note
    const seoTitle = note
        ? `${note.title?.slice(0, 45) || 'Note'} – Free PDF`
        : 'View Note – Noteground';
    const seoDesc = note
        ? `Download "${note.title}" ${note.subject ? `(${note.subject}) ` : ''}for free on Noteground. ${note.description ? note.description.slice(0, 80).trim() + '...' : 'Free academic PDF shared by the student community.'}`
        : 'View and download this free academic note PDF on Noteground. Shared by students, for students.';

    const [showLoginModal, setShowLoginModal] = useState(false);
    const [showCreditsModal, setShowCreditsModal] = useState(false);
    const [showShareModal, setShowShareModal] = useState(false);
    const [shareCardDataUrl, setShareCardDataUrl] = useState('');
    const [sharingBusy, setSharingBusy] = useState(false);
    const [copiedLink, setCopiedLink] = useState(false);
    const [copiedImage, setCopiedImage] = useState(false);
    const [isOfflinePinned, setIsOfflinePinned] = useState(false);
    const [offlineBusy, setOfflineBusy] = useState(false);

    // Public Page-Anchored Q&A State
    const [questions, setQuestions] = useState([]);
    const [questionFilter, setQuestionFilter] = useState('all'); // 'all' | 'current' | number
    const [questionPage, setQuestionPage] = useState(1);
    const [questionTag, setQuestionTag] = useState('Doubt');
    const [questionText, setQuestionText] = useState('');
    const [postingQuestion, setPostingQuestion] = useState(false);
    const [replyTargetId, setReplyTargetId] = useState(null);
    const [replyText, setReplyText] = useState('');
    const [postingReply, setPostingReply] = useState(false);
    const [isSaved, setIsSaved] = useState(false);
    const [hasReported, setHasReported] = useState(false);
    const [showReportModal, setShowReportModal] = useState(false);
    const [reportReason, setReportReason, clearReportDraft] = usePersistentState(`report_draft_${id || slug}`, '');
    const [submittingReport, setSubmittingReport] = useState(false);
    const [hoverScore, setHoverScore] = useState(0);
    const [alertConfig, setAlertConfig] = useState({ isOpen: false, title: '', message: '', type: 'success' });

    const [page, setPage] = useState(1);
    const [pageJumpInput, setPageJumpInput] = useState('1');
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
    const shareImageFileRef = useRef(null);
    const thumbStripRef = useRef(null);

    useEffect(() => {
        const raf = requestAnimationFrame(() => setPageJumpInput(String(page)));
        return () => cancelAnimationFrame(raf);
    }, [page]);

    useEffect(() => {
        const activeThumb = thumbStripRef.current?.querySelector(`[data-nd-thumb="${page}"]`);
        if (activeThumb) {
            activeThumb.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        }
    }, [page, maxPage]);

    const jumpToPreviewPage = (targetPage) => {
        const total = Math.max(1, maxPage || 1);
        const clamped = Math.max(1, Math.min(total, targetPage));
        setQuestionPage(clamped);
        if (clamped === page) return;
        setDirection(clamped > page ? 1 : -1);
        setPage(clamped);
        setIsPageLoading(true);
    };

    // Modals synced with URL
    useEffect(() => {
        const modal = searchParams.get('modal');
        const view = searchParams.get('view');

        setShowLoginModal(modal === 'login');
        setShowCreditsModal(modal === 'credits');
        setShowReportModal(modal === 'report');
        setShowShareModal(modal === 'share');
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
                const noteObj = { id: fetchedId, ...data };
                setNote(noteObj);
                notesCache.setCachedNote(fetchedId, noteObj);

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
        const isAlreadyDownloaded = userProfile?.downloadHistory?.includes(note.id);
        const cost = isAlreadyDownloaded ? 0 : (config?.downloadCost || 1);
        const credits = userProfile?.credits ?? 5;
        if (currentUser.email !== 'mrsipun476@gmail.com' && credits < cost) {
            openModal('credits');
            return;
        }

        try {
            await updateDoc(doc(db, 'notes', note.id), { downloadCount: increment(1) });
            const userUpdates = {
                downloadHistory: arrayUnion(note.id)
            };
            if (cost > 0) {
                userUpdates.credits = increment(-cost);
            }
            await setDoc(doc(db, 'users', currentUser.uid), userUpdates, { merge: true });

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

    // Check IndexedDB offline availability for this note
    useEffect(() => {
        if (!note?.id) return undefined;
        let cancelled = false;
        hasOfflineNote(note.id)
            .then((exists) => {
                if (!cancelled) setIsOfflinePinned(exists);
            })
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, [note?.id]);

    const handlePinOffline = async () => {
        if (!note?.id || !note?.fileURL) return;
        if (isOfflinePinned) {
            navigate(`/workspace/pdf-viewer?offlineId=${encodeURIComponent(note.id)}`);
            return;
        }
        if (!currentUser) {
            openModal('login');
            return;
        }

        const isAlreadyUnlocked =
            userProfile?.downloadHistory?.includes(note.id) ||
            note.uploadedBy === currentUser.uid ||
            currentUser.email === 'mrsipun476@gmail.com';
        const cost = isAlreadyUnlocked ? 0 : (config?.downloadCost || 1);
        const credits = userProfile?.credits ?? 5;
        if (!isAlreadyUnlocked && credits < cost) {
            openModal('credits');
            return;
        }

        setOfflineBusy(true);
        try {
            const pdfRes = await fetch(note.fileURL);
            if (!pdfRes.ok) throw new Error('Unable to download PDF for offline reading.');
            const pdfBlob = await pdfRes.blob();
            if (!pdfBlob || pdfBlob.size === 0) throw new Error('Empty PDF binary received.');

            // Record unlock / credit deduction only after PDF binary succeeds
            if (!isAlreadyUnlocked) {
                try {
                    await updateDoc(doc(db, 'notes', note.id), { downloadCount: increment(1) });
                    const userUpdates = { downloadHistory: arrayUnion(note.id) };
                    if (cost > 0) userUpdates.credits = increment(-cost);
                    await setDoc(doc(db, 'users', currentUser.uid), userUpdates, { merge: true });
                } catch (trackErr) {
                    console.warn('Offline unlock credit tracking warning:', trackErr);
                }
            }

            // Optional lightweight cover thumbnail stored locally as dataUrl for offline UI
            let thumbnailDataUrl = '';
            try {
                const thumbUrl = note.fileURL
                    .replace(/\.pdf($|\?)/i, '.jpg$1')
                    .replace('/upload/', '/upload/w_320,c_limit,pg_1,q_auto:low,f_jpg/');
                const tRes = await fetch(thumbUrl, { mode: 'cors' });
                if (tRes.ok) {
                    const tBlob = await tRes.blob();
                    thumbnailDataUrl = await new Promise((resolve) => {
                        const reader = new FileReader();
                        reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : '');
                        reader.onerror = () => resolve('');
                        reader.readAsDataURL(tBlob);
                    });
                }
            } catch {
                thumbnailDataUrl = '';
            }

            await saveOfflineNote({
                note: { ...note, pages: maxPage || note.pages || 1 },
                blob: pdfBlob,
                thumbnailDataUrl
            });

            setIsOfflinePinned(true);
            setAlertConfig({
                isOpen: true,
                title: 'Saved Offline!',
                message: `"${note.title}" is now saved in your Offline Library and can be opened anytime without internet.`,
                type: 'success'
            });
        } catch (err) {
            console.error('Offline save failed:', err);
            setAlertConfig({
                isOpen: true,
                title: 'Offline Save Failed',
                message: 'Could not download this PDF to device storage. Please check your connection and try again.',
                type: 'error'
            });
        } finally {
            setOfflineBusy(false);
        }
    };

    const handleRemoveOffline = async () => {
        if (!note?.id) return;
        await removeOfflineNote(note.id);
        setIsOfflinePinned(false);
    };

    // Real-time stream of public page-anchored Q&A threads
    useEffect(() => {
        if (!note?.id) return undefined;
        const qRef = query(
            collection(db, 'notes', note.id, 'questions'),
            orderBy('createdAtMs', 'desc'),
            limit(60)
        );
        const unsub = onSnapshot(
            qRef,
            (snap) => {
                const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
                setQuestions(list);
            },
            (err) => {
                console.warn('Q&A listener warning:', err);
            }
        );
        return () => unsub();
    }, [note?.id]);

    const handlePostQuestion = async (e) => {
        if (e) e.preventDefault();
        if (!currentUser) return openModal('login');
        if (!note?.id) return;

        let payload;
        try {
            payload = buildPageQuestionPayload({
                pageNumber: questionPage,
                text: questionText,
                tag: questionTag,
                user: currentUser,
                maxPage: maxPage || note.pages || 1
            });
        } catch (valErr) {
            setAlertConfig({ isOpen: true, title: 'Check Question', message: valErr.message, type: 'warning' });
            return;
        }

        setPostingQuestion(true);
        try {
            await addDoc(collection(db, 'notes', note.id, 'questions'), payload);
            setQuestionText('');

            // Notify uploader gently when a student raises a new page doubt
            if (note.uploadedBy && note.uploadedBy !== currentUser.uid) {
                try {
                    await setDoc(doc(db, 'users', note.uploadedBy), {
                        notifications: arrayUnion({
                            id: 'qa_' + Date.now() + Math.random().toString(36).slice(2, 6),
                            type: 'message',
                            title: `Question on Page ${payload.pageNumber}`,
                            message: `${payload.authorName} asked on "${note.title}" (Page ${payload.pageNumber}): "${payload.text.slice(0, 75)}"`,
                            time: new Date().toISOString(),
                            read: false
                        })
                    }, { merge: true });
                } catch {
                    // Notification non-critical
                }
            }
        } catch (err) {
            console.error('Failed to post page question:', err);
            setAlertConfig({ isOpen: true, title: 'Unable to Post', message: 'Could not save your question. Please try again.', type: 'error' });
        } finally {
            setPostingQuestion(false);
        }
    };

    const handleToggleUpvoteQuestion = async (qItem) => {
        if (!currentUser) return openModal('login');
        if (!note?.id || !qItem?.id) return;
        const hasUpvoted = Array.isArray(qItem.upvotedBy) && qItem.upvotedBy.includes(currentUser.uid);
        try {
            await updateDoc(doc(db, 'notes', note.id, 'questions', qItem.id), {
                upvotedBy: hasUpvoted ? arrayRemove(currentUser.uid) : arrayUnion(currentUser.uid)
            });
        } catch (err) {
            console.warn('Upvote toggle failed:', err);
        }
    };

    const handlePostReply = async (e, qItem) => {
        if (e) e.preventDefault();
        if (!currentUser) return openModal('login');
        if (!note?.id || !qItem?.id) return;

        let replyObj;
        try {
            replyObj = buildReplyPayload({
                text: replyText,
                user: currentUser,
                noteUploaderId: note.uploadedBy
            });
        } catch (valErr) {
            setAlertConfig({ isOpen: true, title: 'Check Reply', message: valErr.message, type: 'warning' });
            return;
        }

        setPostingReply(true);
        try {
            await updateDoc(doc(db, 'notes', note.id, 'questions', qItem.id), {
                replies: arrayUnion(replyObj)
            });
            setReplyText('');
            setReplyTargetId(null);
        } catch (err) {
            console.error('Reply failed:', err);
            setAlertConfig({ isOpen: true, title: 'Reply Failed', message: 'Could not post reply right now.', type: 'error' });
        } finally {
            setPostingReply(false);
        }
    };

    const handleToggleResolvedQuestion = async (qItem) => {
        if (!currentUser || !note?.id || !qItem?.id) return;
        try {
            await updateDoc(doc(db, 'notes', note.id, 'questions', qItem.id), {
                resolved: !qItem.resolved,
                resolvedBy: !qItem.resolved ? currentUser.uid : null,
                resolvedAt: !qItem.resolved ? Date.now() : null
            });
        } catch (err) {
            console.warn('Resolve toggle failed:', err);
        }
    };

    const handleDeleteQuestion = async (qItem) => {
        if (!currentUser || !note?.id || !qItem?.id) return;
        try {
            await deleteDoc(doc(db, 'notes', note.id, 'questions', qItem.id));
        } catch (err) {
            console.warn('Delete question failed:', err);
        }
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

    const shareImageUrl = note?.fileURL
        ? note.fileURL
            .replace(/\.pdf($|\?)/i, '.jpg$1')
            .replace('/upload/', '/upload/w_1200,c_limit,pg_1,q_auto:good,f_jpg/')
        : '';

    const shareUrlClean = `${window.location.origin}${window.location.pathname}`;

    // Pre-generate the crisp 1080x1350 branded share card in memory so navigator.share({ files }) stays inside user gesture
    useEffect(() => {
        if (!note || !shareImageUrl) {
            shareImageFileRef.current = null;
            return undefined;
        }
        let cancelled = false;

        generateBrandedShareCardFile({
            note: { ...note, pages: maxPage || note.pages || 1 },
            page: 1,
            previewUrl: shareImageUrl,
            shareUrl: shareUrlClean
        })
            .then(({ file, dataUrl }) => {
                if (!cancelled) {
                    shareImageFileRef.current = file;
                    setShareCardDataUrl(dataUrl);
                }
            })
            .catch(() => {
                if (!cancelled) {
                    shareImageFileRef.current = null;
                }
            });

        return () => {
            cancelled = true;
        };
    }, [note, maxPage, shareImageUrl, shareUrlClean]);

    const getSharePayload = () => {
        const cleanUrl = shareUrlClean;
        const shareTitle = note?.title || 'Academic Note PDF';
        const shareCaption = `${shareTitle}${note?.subject ? ` · ${note.subject}` : ''}\nDownload free PDF on Noteground:\n${cleanUrl}`;
        return { cleanUrl, shareTitle, shareCaption };
    };

    const ensureShareCardReady = async () => {
        if (shareImageFileRef.current && shareCardDataUrl) {
            return { file: shareImageFileRef.current, dataUrl: shareCardDataUrl };
        }
        if (!note) return { file: null, dataUrl: '' };
        const result = await generateBrandedShareCardFile({
            note: { ...note, pages: maxPage || note.pages || 1 },
            page: 1,
            previewUrl: shareImageUrl,
            shareUrl: shareUrlClean
        });
        shareImageFileRef.current = result.file;
        setShareCardDataUrl(result.dataUrl);
        return result;
    };

    const handleShare = async () => {
        if (!note) return;
        const { cleanUrl, shareTitle, shareCaption } = getSharePayload();
        setCopiedLink(false);
        setCopiedImage(false);

        if (navigator.share) {
            try {
                let imageFile = shareImageFileRef.current;

                if (!imageFile) {
                    setSharingBusy(true);
                    try {
                        const generated = await ensureShareCardReady();
                        imageFile = generated.file;
                    } catch {
                        imageFile = null;
                    } finally {
                        setSharingBusy(false);
                    }
                }

                if (imageFile && navigator.canShare?.({ files: [imageFile] })) {
                    await navigator.share({
                        title: shareTitle,
                        text: shareCaption,
                        url: cleanUrl,
                        files: [imageFile]
                    });
                    return;
                }

                await navigator.share({
                    title: shareTitle,
                    text: shareCaption,
                    url: cleanUrl
                });
                return;
            } catch (err) {
                if (err?.name === 'AbortError') return;
                // Fall through to desktop share modal
            }
        }

        if (!shareCardDataUrl) {
            setSharingBusy(true);
            try {
                await ensureShareCardReady();
            } catch {
                // Modal renders cleanly even without image
            } finally {
                setSharingBusy(false);
            }
        }
        openModal('share');
    };

    const handleCopyShareLink = async () => {
        const { cleanUrl } = getSharePayload();
        try {
            await navigator.clipboard.writeText(cleanUrl);
            setCopiedLink(true);
            setTimeout(() => setCopiedLink(false), 2000);
        } catch {
            // Fallback ignored
        }
    };

    const handleCopyPreviewImage = async () => {
        const src = shareCardDataUrl || shareImageUrl;
        if (!src) return;
        try {
            const img = new Image();
            if (!src.startsWith('data:')) img.crossOrigin = 'anonymous';
            await new Promise((resolve, reject) => {
                img.onload = resolve;
                img.onerror = reject;
                img.src = src;
            });
            const canvas = document.createElement('canvas');
            canvas.width = img.naturalWidth;
            canvas.height = img.naturalHeight;
            canvas.getContext('2d').drawImage(img, 0, 0);
            const pngBlob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
            if (pngBlob && navigator.clipboard?.write && window.ClipboardItem) {
                await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': pngBlob })]);
                setCopiedImage(true);
                setTimeout(() => setCopiedImage(false), 2200);
                return;
            }
            throw new Error('Clipboard image not supported');
        } catch {
            setAlertConfig({
                isOpen: true,
                title: 'Copy Unavailable',
                message: 'Your browser restricts copying images directly. Use "Save Card" instead.',
                type: 'warning'
            });
        }
    };

    const handleSavePreviewImage = async () => {
        try {
            const { file } = await ensureShareCardReady();
            if (file) {
                const url = URL.createObjectURL(file);
                const link = document.createElement('a');
                link.href = url;
                link.download = file.name;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                setTimeout(() => URL.revokeObjectURL(url), 1200);
                return;
            }
        } catch {
            if (shareImageUrl) window.open(shareImageUrl, '_blank');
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
        ? note.fileURL.replace(/\.pdf($|\?)/i, '.jpg$1').replace('/upload/', '/upload/w_1200,h_630,c_fill,g_north,pg_1,q_auto,f_jpg/')
        : undefined;

    if (loading) return (
        <div style={{ width: '100%', maxWidth: '100vw', overflowX: 'hidden', position: 'relative' }}>
            <SEO title={seoTitle} description={seoDesc} image={seoImage} noindex={false} />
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
            <SEO title="Note Not Found" description="Explore free academic notes on Noteground." noindex={true} />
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

    const formattedDate = note.createdAt?.toDate 
        ? note.createdAt.toDate().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' })
        : (note.createdAt ? new Date(note.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' }) : 'Recently');

    const meta = [
        { icon: User, label: 'By', value: note.userName || 'Student' },
        { icon: Calendar, label: 'Date', value: formattedDate },
        { icon: Book, label: 'Subject', value: note.subject }
    ];

    const pageQuestionCounts = countQuestionsPerPage(questions);
    const filteredQuestions = filterAndSortQuestions(questions, questionFilter, page);
    const pagesWithQuestions = Object.keys(pageQuestionCounts).map(Number).sort((a, b) => a - b);

    return (
        <div style={{ width: '100%', maxWidth: '100vw', overflowX: 'hidden', position: 'relative' }}>
            <SEO
                title={seoTitle}
                description={seoDesc}
                image={seoImage}
                canonicalPath={note?.slug ? `/notes/${note.slug}` : undefined}
                noindex={!note || note.archived === true}
                structuredData={note ? {
                    '@context': 'https://schema.org',
                    '@type': 'LearningResource',
                    name: note.title,
                    description: seoDesc,
                    url: `https://noteground.in${note.slug ? `/notes/${note.slug}` : `/note/${note.id}`}`,
                    image: seoImage,
                    learningResourceType: 'Notes',
                    encodingFormat: 'application/pdf',
                    isAccessibleForFree: true,
                    ...(note.subject ? { about: note.subject } : {}),
                    author: { '@type': 'Person', name: note.userName || 'Student' },
                    publisher: { '@type': 'Organization', name: 'Noteground', url: 'https://noteground.in' }
                } : null}
            />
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

                /* ── Quick Thumbnail Strip & Page Jumper ── */
                .nd-scrubber-card {
                    background: #ffffff;
                    border: 1px solid rgba(0, 0, 0, 0.08);
                    border-radius: 16px;
                    padding: 0.65rem 0.8rem 0.75rem;
                    margin-bottom: 1.25rem;
                    box-shadow: var(--shadow-light);
                    display: flex;
                    flex-direction: column;
                    gap: 0.6rem;
                }
                .nd-scrubber-bar {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.5rem;
                    flex-wrap: wrap;
                }
                .nd-jump-group {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.35rem;
                    font-size: 0.72rem;
                    font-weight: 700;
                    color: var(--text-main);
                }
                .nd-jump-input {
                    width: 40px;
                    height: 26px;
                    border-radius: 7px;
                    border: 1px solid rgba(0, 0, 0, 0.14);
                    background: var(--bg-main);
                    text-align: center;
                    font-size: 0.74rem;
                    font-weight: 800;
                    color: var(--text-main);
                    padding: 0 4px;
                }
                .nd-quick-pills {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.3rem;
                }
                .nd-quick-pill {
                    background: var(--bg-main);
                    border: 1px solid rgba(0, 0, 0, 0.08);
                    border-radius: 999px;
                    padding: 0.22rem 0.6rem;
                    font-size: 0.66rem;
                    font-weight: 800;
                    color: var(--text-main);
                    cursor: pointer;
                    transition: all 0.15s ease;
                }
                .nd-quick-pill.is-active,
                .nd-quick-pill:hover {
                    background: var(--primary);
                    color: #ffffff;
                    border-color: var(--primary);
                }
                .nd-step-btn {
                    width: 26px;
                    height: 26px;
                    border-radius: 50%;
                    border: 1px solid rgba(0, 0, 0, 0.1);
                    background: var(--bg-main);
                    color: var(--text-main);
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                }
                .nd-step-btn:disabled {
                    opacity: 0.35;
                    cursor: not-allowed;
                }
                .nd-thumb-scroll {
                    display: flex;
                    align-items: center;
                    gap: 0.5rem;
                    overflow-x: auto;
                    padding: 0.15rem 0.1rem 0.35rem;
                    scroll-snap-type: x proximity;
                    scrollbar-width: thin;
                }
                .nd-thumb-item {
                    position: relative;
                    flex: 0 0 auto;
                    width: 52px;
                    height: 70px;
                    border-radius: 8px;
                    overflow: hidden;
                    border: 2px solid transparent;
                    background: #f8fafc;
                    padding: 0;
                    cursor: pointer;
                    scroll-snap-align: center;
                    box-shadow: 0 2px 6px rgba(15, 23, 42, 0.08);
                    transition: transform 0.15s ease, border-color 0.15s ease;
                }
                .nd-thumb-item:hover {
                    transform: translateY(-2px);
                    border-color: rgba(79, 70, 229, 0.45);
                }
                .nd-thumb-item.is-active {
                    border-color: var(--primary);
                    box-shadow: 0 4px 12px rgba(15, 23, 42, 0.18);
                }
                .nd-thumb-img {
                    width: 100%;
                    height: 100%;
                    object-fit: cover;
                    display: block;
                }
                .nd-thumb-num {
                    position: absolute;
                    bottom: 3px;
                    right: 3px;
                    padding: 1px 5px;
                    border-radius: 999px;
                    background: rgba(15, 23, 42, 0.72);
                    color: #ffffff;
                    font-size: 0.58rem;
                    font-weight: 800;
                    line-height: 1.2;
                }
                .nd-thumb-item.is-active .nd-thumb-num {
                    background: var(--primary);
                }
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
                .nd-detail-grid {
                    display: grid;
                    grid-template-columns: minmax(0, 1fr) 400px;
                    gap: 1.5rem 2rem;
                    align-items: start;
                }
                .nd-preview-col {
                    grid-column: 1;
                    grid-row: 1;
                    min-width: 0;
                }
                .nd-info-col {
                    grid-column: 2;
                    grid-row: 1 / span 2;
                    position: sticky;
                    top: 5.5rem;
                    display: flex;
                    flex-direction: column;
                    gap: 0.85rem;
                    min-width: 0;
                }
                .nd-qa-col {
                    grid-column: 1;
                    grid-row: 2;
                    min-width: 0;
                }
                @media (max-width: 900px) {
                    .nd-detail-grid {
                        grid-template-columns: 1fr;
                        gap: 0.9rem;
                    }
                    .nd-preview-col {
                        grid-column: 1;
                        grid-row: auto;
                        order: 1;
                    }
                    .nd-info-col {
                        grid-column: 1;
                        grid-row: auto;
                        position: static !important;
                        order: 2;
                        gap: 0.75rem;
                    }
                    .nd-qa-col {
                        grid-column: 1;
                        grid-row: auto;
                        order: 3;
                    }
                }
                .related-notes-desktop-row {
                    display: grid;
                    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
                    gap: 1.5rem;
                }
                @media (max-width: 640px) {
                    .nd-detail-grid {
                    display: grid;
                    grid-template-columns: minmax(0, 1fr) 400px;
                    gap: 1.5rem 2rem;
                    align-items: start;
                }
                .nd-preview-col {
                    grid-column: 1;
                    grid-row: 1;
                    min-width: 0;
                }
                .nd-info-col {
                    grid-column: 2;
                    grid-row: 1 / span 2;
                    position: sticky;
                    top: 5.5rem;
                    display: flex;
                    flex-direction: column;
                    gap: 0.85rem;
                    min-width: 0;
                }
                .nd-qa-col {
                    grid-column: 1;
                    grid-row: 2;
                    min-width: 0;
                }
                @media (max-width: 900px) {
                    .nd-detail-grid {
                        grid-template-columns: 1fr;
                        gap: 0.9rem;
                    }
                    .nd-preview-col {
                        grid-column: 1;
                        grid-row: auto;
                        order: 1;
                    }
                    .nd-info-col {
                        grid-column: 1;
                        grid-row: auto;
                        position: static !important;
                        order: 2;
                        gap: 0.75rem;
                    }
                    .nd-qa-col {
                        grid-column: 1;
                        grid-row: auto;
                        order: 3;
                    }
                }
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
                                    <img src={fullscreenUrl} alt={`${note?.title || 'Note'} - Page ${page} (Full Screen)`} loading="lazy"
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
                <div className="nd-detail-grid">
                    {/* 1. Preview Slider + Thumbnail Scrubber */}
                    <motion.section className="nd-preview-col" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
                        {/* PDF Preview Slider */}
                        <div className="preview-touch-area"
                            onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}
                            style={{ position: 'relative', borderRadius: 'var(--radius-card)', padding: 'var(--preview-p)', width: '100%', minHeight: 'var(--preview-h)', overflow: 'hidden', touchAction: 'pan-y', marginBottom: (!imgError && maxPage > 1) ? '0.65rem' : '1.25rem', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>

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
                                                <img src={previewUrl} alt={`${note?.title || 'Note'} - Page ${page}`} loading="lazy"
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

                            {/* Page Status Overlay Pill when discovering */}
                            {!imgError && maxPage > 1 && isDiscoveringPages && (
                                <div style={{ position: 'absolute', bottom: '0.35rem', left: '0', right: '0', display: 'flex', justifyContent: 'center', zIndex: 20 }}>
                                    <div style={{
                                        background: 'rgba(255,255,255,0.88)',
                                        backdropFilter: 'blur(8px)',
                                        padding: '0.2rem 0.75rem',
                                        borderRadius: '50px',
                                        fontSize: '0.6rem',
                                        fontWeight: '700',
                                        color: 'var(--text-main)',
                                        boxShadow: 'var(--shadow-light)',
                                        letterSpacing: '0.5px',
                                        textTransform: 'uppercase',
                                        border: '0.5px solid rgba(0, 0, 0, 0.12)',
                                        display: 'flex', alignItems: 'center', gap: '6px'
                                    }}>
                                        Page {page} <Loader2 size={10} style={{ animation: 'spin 1s linear infinite' }} />
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Quick Thumbnail Strip & Direct Page Jumper */}
                        {!imgError && maxPage > 1 && (
                            <div className="nd-scrubber-card">
                                <div className="nd-scrubber-bar">
                                    <form
                                        className="nd-jump-group"
                                        onSubmit={(e) => {
                                            e.preventDefault();
                                            const parsed = parseInt(pageJumpInput, 10);
                                            if (!Number.isNaN(parsed)) jumpToPreviewPage(parsed);
                                        }}
                                    >
                                        <span>Page</span>
                                        <input
                                            type="text"
                                            inputMode="numeric"
                                            className="nd-jump-input"
                                            value={pageJumpInput}
                                            onChange={(e) => setPageJumpInput(e.target.value)}
                                            onBlur={() => {
                                                const parsed = parseInt(pageJumpInput, 10);
                                                if (!Number.isNaN(parsed)) jumpToPreviewPage(parsed);
                                                else setPageJumpInput(String(page));
                                            }}
                                            aria-label="Jump to preview page"
                                        />
                                        <span>/ {maxPage}</span>
                                    </form>

                                    <div className="nd-quick-pills">
                                        {maxPage >= 4 && (
                                            <>
                                                <button
                                                    type="button"
                                                    className={`nd-quick-pill ${page === 1 ? 'is-active' : ''}`}
                                                    onClick={() => jumpToPreviewPage(1)}
                                                >
                                                    Start
                                                </button>
                                                <button
                                                    type="button"
                                                    className={`nd-quick-pill ${page === Math.ceil(maxPage / 2) ? 'is-active' : ''}`}
                                                    onClick={() => jumpToPreviewPage(Math.ceil(maxPage / 2))}
                                                >
                                                    Mid ({Math.ceil(maxPage / 2)})
                                                </button>
                                                <button
                                                    type="button"
                                                    className={`nd-quick-pill ${page === maxPage ? 'is-active' : ''}`}
                                                    onClick={() => jumpToPreviewPage(maxPage)}
                                                >
                                                    End
                                                </button>
                                            </>
                                        )}

                                        <button
                                            type="button"
                                            className="nd-step-btn"
                                            disabled={page <= 1}
                                            onClick={() => jumpToPreviewPage(page - 1)}
                                            aria-label="Previous preview page"
                                        >
                                            <ChevronLeft size={14} />
                                        </button>
                                        <button
                                            type="button"
                                            className="nd-step-btn"
                                            disabled={page >= maxPage}
                                            onClick={() => jumpToPreviewPage(page + 1)}
                                            aria-label="Next preview page"
                                        >
                                            <ChevronRight size={14} />
                                        </button>
                                    </div>
                                </div>

                                <div ref={thumbStripRef} className="nd-thumb-scroll" aria-label="Page thumbnails">
                                    {Array.from({ length: maxPage }, (_, i) => i + 1).map((pNum) => {
                                        const thumbSrc = note.fileURL
                                            .replace(/\.pdf($|\?)/i, '.jpg$1')
                                            .replace('/upload/', `/upload/w_140,c_limit,pg_${pNum},q_auto:low,f_auto/`);
                                        const active = pNum === page;
                                        const qCount = pageQuestionCounts[pNum] || 0;
                                        return (
                                            <button
                                                key={pNum}
                                                type="button"
                                                data-nd-thumb={pNum}
                                                onClick={() => jumpToPreviewPage(pNum)}
                                                className={`nd-thumb-item ${active ? 'is-active' : ''}`}
                                                aria-label={`Preview page ${pNum}${qCount ? `, ${qCount} Q&A threads` : ''}`}
                                                aria-current={active ? 'page' : undefined}
                                            >
                                                <img
                                                    src={thumbSrc}
                                                    alt={`Page ${pNum}`}
                                                    loading="lazy"
                                                    className="nd-thumb-img"
                                                />
                                                {qCount > 0 && (
                                                    <span
                                                        title={`${qCount} Q&A on Page ${pNum}`}
                                                        style={{
                                                            position: 'absolute',
                                                            top: '3px',
                                                            left: '3px',
                                                            padding: '1px 5px',
                                                            borderRadius: '999px',
                                                            background: '#f59e0b',
                                                            color: '#ffffff',
                                                            fontSize: '0.55rem',
                                                            fontWeight: 900,
                                                            lineHeight: 1.2
                                                        }}
                                                    >
                                                        Q{qCount}
                                                    </span>
                                                )}
                                                <span className="nd-thumb-num">{pNum}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </motion.section>

                    {/* 2. Note Details & Quick Actions (Appears immediately after Preview on mobile; Sticky right on desktop) */}
                    <motion.aside
                        className="nd-info-col"
                        initial={{ opacity: 0, y: 14 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.05 }}
                    >
                        {/* Card 1: Note Header & CTA */}
                        <div className="soft-card" style={{ padding: '1.05rem 1.15rem', display: 'flex', flexDirection: 'column', gap: '0.72rem' }}>
                            {/* Status Badges */}
                            <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', alignItems: 'center' }}>
                                <span style={{ background: 'var(--primary)', color: '#fff', padding: '0.14rem 0.5rem', borderRadius: '50px', fontSize: '0.58rem', fontWeight: '800', letterSpacing: '0.4px', display: 'inline-flex', alignItems: 'center' }}>
                                    {note.subject?.toUpperCase()}
                                </span>
                                {note.verified && <VerifiedBadge showText={false} size={12} />}
                                {note.downloadCount > 9 && (
                                    <span style={{ background: 'rgba(245,158,11,0.1)', color: '#d97706', display: 'inline-flex', alignItems: 'center', gap: '3px', padding: '0.14rem 0.5rem', borderRadius: '50px', fontSize: '0.6rem', fontWeight: '800' }}>
                                        <Flame size={11} fill="currentColor" /> Top
                                    </span>
                                )}
                            </div>

                            {/* Title & Description */}
                            <div>
                                <h1 style={{ fontSize: '1.02rem', fontWeight: '700', lineHeight: 1.25, letterSpacing: '-0.25px', color: 'var(--text-main)', wordBreak: 'break-word', margin: 0 }}>
                                    {note.title}
                                </h1>
                                {note.description && (
                                    <p style={{ fontSize: '0.74rem', lineHeight: 1.45, fontWeight: '500', color: 'var(--text-muted)', whiteSpace: 'pre-wrap', margin: '0.28rem 0 0' }}>
                                        {note.description}
                                    </p>
                                )}
                            </div>

                            {/* Compact Stats & Clarity Specs */}
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap', padding: '0.5rem 0', borderTop: '1px solid rgba(0,0,0,0.05)', borderBottom: '1px solid rgba(0,0,0,0.05)' }}>
                                <span style={{ fontSize: '0.76rem', fontWeight: '800', color: 'var(--text-main)' }}>
                                    {note.downloadCount || 0} <span style={{ fontWeight: 600, color: 'var(--text-muted)', fontSize: '0.7rem' }}>downloads</span>
                                </span>

                                <button
                                    type="button"
                                    onClick={() => {
                                        const ratingRow = document.getElementById('interactive-rating');
                                        if (ratingRow) ratingRow.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                    }}
                                    style={{ border: 'none', background: 'none', padding: 0, display: 'inline-flex', alignItems: 'center', gap: '0.32rem', cursor: 'pointer' }}
                                >
                                    <span style={{ display: 'inline-flex', gap: '1.5px' }}>
                                        {[1, 2, 3, 4, 5].map(star => (
                                            <Star key={star} size={13} fill={star <= (userRating || Math.floor(avgRating)) ? "#f59e0b" : "none"} color={star <= (userRating || Math.floor(avgRating)) ? "#f59e0b" : "var(--text-muted)"} strokeWidth={star <= (userRating || Math.floor(avgRating)) ? 0 : 2} />
                                        ))}
                                    </span>
                                    <span style={{ fontSize: '0.72rem', fontWeight: '800', color: 'var(--text-main)' }}>{avgRating}</span>
                                </button>
                            </div>

                            {/* Topics & Specs */}
                            {(() => {
                                const specs = buildPreDownloadSpecs({ ...note, pages: maxPage || note.pages });
                                const topics = (note.headings?.length ? note.headings : note.keywords || []).slice(0, 4);
                                if (!specs.pills.length && !topics.length) return null;
                                return (
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.32rem', alignItems: 'center' }} aria-label="PDF Specifications and Topics">
                                        {specs.pills.map((pill, idx) => {
                                            const isClarity = pill === specs.clarityLabel;
                                            const bg = isClarity
                                                ? (specs.clarityMode === 'searchable' ? '#ecfdf5' : specs.clarityMode === 'scanned' ? '#fef3c7' : '#eef2ff')
                                                : 'var(--bg-main)';
                                            const clr = isClarity
                                                ? (specs.clarityMode === 'searchable' ? '#047857' : specs.clarityMode === 'scanned' ? '#b45309' : '#4338ca')
                                                : 'var(--text-main)';
                                            return (
                                                <span
                                                    key={`spec-${idx}`}
                                                    style={{
                                                        background: bg,
                                                        color: clr,
                                                        border: '1px solid rgba(0, 0, 0, 0.06)',
                                                        padding: '0.14rem 0.48rem',
                                                        borderRadius: '999px',
                                                        fontSize: '0.62rem',
                                                        fontWeight: 700
                                                    }}
                                                >
                                                    {pill}
                                                </span>
                                            );
                                        })}
                                        {topics.map((topic, idx) => (
                                            <button
                                                key={`topic-${idx}`}
                                                type="button"
                                                onClick={() => navigate(`/search?q=${encodeURIComponent(topic)}`)}
                                                style={{
                                                    border: '1px solid rgba(79, 70, 229, 0.16)',
                                                    background: '#eef2ff',
                                                    color: '#4338ca',
                                                    fontSize: '0.62rem',
                                                    fontWeight: 700,
                                                    padding: '0.14rem 0.48rem',
                                                    borderRadius: '999px',
                                                    cursor: 'pointer',
                                                    maxWidth: '150px',
                                                    whiteSpace: 'nowrap',
                                                    overflow: 'hidden',
                                                    textOverflow: 'ellipsis'
                                                }}
                                            >
                                                {topic}
                                            </button>
                                        ))}
                                    </div>
                                );
                            })()}

                            {/* Compact Primary Actions Row: Download + Offline side-by-side */}
                            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                                <button onClick={handleDownload} className="btn-pill btn-dark" style={{ flex: 1.15, justifyContent: 'center', padding: '0.62rem 0.75rem', fontSize: '0.8rem' }}>
                                    <Download size={15} /> Download
                                </button>

                                <button
                                    type="button"
                                    onClick={handlePinOffline}
                                    disabled={offlineBusy}
                                    className="btn-pill"
                                    style={{
                                        flex: 1,
                                        justifyContent: 'center',
                                        padding: '0.62rem 0.75rem',
                                        fontSize: '0.76rem',
                                        background: isOfflinePinned ? 'rgba(16, 185, 129, 0.12)' : 'rgba(79, 70, 229, 0.08)',
                                        color: isOfflinePinned ? '#047857' : '#4338ca',
                                        border: `1px solid ${isOfflinePinned ? 'rgba(16, 185, 129, 0.35)' : 'rgba(79, 70, 229, 0.22)'}`
                                    }}
                                >
                                    {offlineBusy ? (
                                        <>
                                            <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} />
                                            <span>Saving...</span>
                                        </>
                                    ) : isOfflinePinned ? (
                                        <>
                                            <BookOpen size={14} />
                                            <span>Read Offline</span>
                                        </>
                                    ) : (
                                        <>
                                            <HardDrive size={14} />
                                            <span>Offline</span>
                                        </>
                                    )}
                                </button>

                                {isOfflinePinned && (
                                    <button
                                        type="button"
                                        onClick={handleRemoveOffline}
                                        className="btn-pill"
                                        title="Remove offline copy"
                                        aria-label="Remove offline copy"
                                        style={{
                                            padding: '0.62rem',
                                            background: 'var(--bg-main)',
                                            color: '#dc2626'
                                        }}
                                    >
                                        <Trash2 size={14} />
                                    </button>
                                )}
                            </div>

                            {/* Quick Action Row */}
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem' }}>
                                <button onClick={handleSave} className="btn-pill" style={{ padding: '0.5rem', background: isSaved ? 'var(--primary)' : 'var(--bg-main)', color: isSaved ? '#fff' : 'var(--text-main)', fontSize: '0.7rem' }}>
                                    <Bookmark size={14} fill={isSaved ? "currentColor" : "none"} /> {isSaved ? 'Saved' : 'Save'}
                                </button>
                                <button onClick={handleShare} disabled={sharingBusy} className="btn-pill" style={{ padding: '0.5rem', background: 'var(--bg-main)', color: 'var(--text-main)', fontSize: '0.7rem' }}>
                                    <Share2 size={14} /> {sharingBusy ? '...' : 'Share'}
                                </button>
                                <button onClick={() => {
                                    if (!currentUser) return openModal('login');
                                    if (note.uploadedBy === currentUser?.uid) {
                                        setAlertConfig({ isOpen: true, title: 'Action Denied', message: 'You cannot report your own uploaded note.', type: 'warning' });
                                    } else {
                                        openModal('report');
                                    }
                                }} className="btn-pill" disabled={hasReported} style={{ padding: '0.5rem', background: 'var(--bg-main)', color: hasReported ? '#dc2626' : 'var(--text-main)', fontSize: '0.7rem', opacity: hasReported ? 0.7 : (note.uploadedBy === currentUser?.uid ? 0.5 : 1) }}>
                                    <Flag size={14} fill={hasReported ? "currentColor" : "none"} /> Report
                                </button>
                            </div>
                        </div>

                        {/* Card 2: Uploader & Rate (Compact) */}
                        <div className="soft-card" style={{ padding: '0.85rem 1.05rem', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem' }}>
                                <Avatar
                                    src={uploaderProfile?.photoURL || note.userPhoto}
                                    name={uploaderProfile?.displayName || note.userName || 'S'}
                                    size="34px"
                                />
                                <div style={{ flex: 1, minWidth: 0 }}>
                                    <span style={{ display: 'block', fontWeight: '800', fontSize: '0.82rem', color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{note.userName || 'Student'}</span>
                                    <span style={{ display: 'block', fontSize: '0.65rem', fontWeight: '600', color: 'var(--text-muted)' }}>
                                        {note.createdAt?.seconds
                                            ? new Date(note.createdAt.seconds * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' })
                                            : (note.createdAt ? new Date(note.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' }) : '')}
                                        {note.subject ? ` · ${note.subject}` : ''}
                                    </span>
                                </div>
                                <button onClick={startChat} className="btn-pill" style={{ padding: '0.42rem 0.75rem', background: 'white', color: 'var(--primary)', fontWeight: '800', fontSize: '0.7rem', border: '1px solid rgba(0,0,0,0.06)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                                    <MessageSquare size={13} /> Chat
                                </button>
                            </div>

                            <div id="interactive-rating" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: '0.35rem', borderTop: '1px solid rgba(0,0,0,0.05)' }}>
                                <span style={{ fontSize: '0.65rem', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Rate</span>
                                <div style={{ display: 'flex', gap: '3px' }}>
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
                                                padding: '4px 3px',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                touchAction: 'manipulation'
                                            }}
                                        >
                                            <Star size={16} fill={star <= (hoverScore || userRating) ? "#f59e0b" : "none"} color={star <= (hoverScore || userRating) ? "#f59e0b" : "var(--text-muted)"} strokeWidth={star <= (hoverScore || userRating) ? 0 : 2} />
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </motion.aside>

                    {/* 3. Compact Page Q&A Section (Below Note Details on mobile, under Preview on desktop) */}
                    <section className="soft-card nd-qa-col" style={{ padding: '0.9rem 1rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }} aria-label="Page Q&A">
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                <HelpCircle size={15} color="var(--primary)" />
                                <h2 style={{ margin: 0, fontSize: '0.86rem', fontWeight: 800, color: 'var(--text-main)' }}>
                                    Q&amp;A ({questions.length})
                                </h2>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', flexWrap: 'wrap' }}>
                                <button
                                    type="button"
                                    className={`nd-quick-pill ${questionFilter === 'all' ? 'is-active' : ''}`}
                                    onClick={() => setQuestionFilter('all')}
                                >
                                    All{questions.length > 0 ? ` (${questions.length})` : ''}
                                </button>
                                <button
                                    type="button"
                                    className={`nd-quick-pill ${questionFilter === 'current' ? 'is-active' : ''}`}
                                    onClick={() => setQuestionFilter('current')}
                                >
                                    P.{page}{pageQuestionCounts[page] ? ` (${pageQuestionCounts[page]})` : ''}
                                </button>
                                {pagesWithQuestions.filter((pNum) => pNum !== page).slice(0, 3).map((pNum) => (
                                    <button
                                        key={pNum}
                                        type="button"
                                        className={`nd-quick-pill ${questionFilter === pNum ? 'is-active' : ''}`}
                                        onClick={() => {
                                            setQuestionFilter(pNum);
                                            jumpToPreviewPage(pNum);
                                        }}
                                        title={`Jump to Page ${pNum}`}
                                    >
                                        P.{pNum} ({pageQuestionCounts[pNum]})
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Compact Ask Form */}
                        <form
                            onSubmit={handlePostQuestion}
                            style={{
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '0.42rem',
                                padding: '0.55rem 0.65rem',
                                borderRadius: '12px',
                                background: 'var(--bg-main)',
                                border: '1px solid rgba(0, 0, 0, 0.05)'
                            }}
                        >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                                <label style={{ fontSize: '0.66rem', fontWeight: 700, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                                    P.
                                    <input
                                        type="number"
                                        min={1}
                                        max={Math.max(1, maxPage)}
                                        value={questionPage}
                                        onChange={(e) => setQuestionPage(clampQuestionPage(e.target.value, maxPage))}
                                        style={{
                                            width: '40px',
                                            height: '22px',
                                            borderRadius: '6px',
                                            border: '1px solid rgba(0,0,0,0.1)',
                                            background: '#ffffff',
                                            textAlign: 'center',
                                            fontSize: '0.7rem',
                                            fontWeight: 700
                                        }}
                                        aria-label="Page number"
                                    />
                                </label>
                                {questionPage !== page && (
                                    <button
                                        type="button"
                                        onClick={() => setQuestionPage(page)}
                                        style={{ border: 'none', background: 'none', color: 'var(--primary)', fontSize: '0.64rem', fontWeight: 700, cursor: 'pointer', padding: 0 }}
                                    >
                                        Current (P.{page})
                                    </button>
                                )}
                                <div style={{ marginLeft: 'auto', display: 'inline-flex', gap: '0.22rem' }}>
                                    {QUESTION_TAGS.map((t) => (
                                        <button
                                            key={t}
                                            type="button"
                                            onClick={() => setQuestionTag(t)}
                                            style={{
                                                border: '1px solid rgba(0,0,0,0.08)',
                                                borderRadius: '999px',
                                                padding: '2px 7px',
                                                fontSize: '0.6rem',
                                                fontWeight: 700,
                                                cursor: 'pointer',
                                                background: questionTag === t ? '#1e293b' : '#ffffff',
                                                color: questionTag === t ? '#ffffff' : 'var(--text-muted)'
                                            }}
                                        >
                                            {t}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div style={{ display: 'flex', gap: '0.45rem' }}>
                                <input
                                    type="text"
                                    value={questionText}
                                    onChange={(e) => setQuestionText(e.target.value)}
                                    placeholder={`Ask about page ${questionPage}...`}
                                    maxLength={500}
                                    style={{
                                        flex: 1,
                                        minWidth: 0,
                                        height: '34px',
                                        borderRadius: '9px',
                                        border: '1px solid rgba(0,0,0,0.09)',
                                        background: '#ffffff',
                                        padding: '0 0.68rem',
                                        fontSize: '0.76rem',
                                        color: 'var(--text-main)'
                                    }}
                                />
                                <button
                                    type="submit"
                                    disabled={postingQuestion || questionText.trim().length < 3}
                                    className="btn-pill btn-dark"
                                    style={{
                                        padding: '0 0.85rem',
                                        height: '34px',
                                        fontSize: '0.72rem',
                                        opacity: (postingQuestion || questionText.trim().length < 3) ? 0.55 : 1
                                    }}
                                >
                                    <Send size={12} />
                                    <span>{postingQuestion ? '...' : 'Ask'}</span>
                                </button>
                            </div>
                        </form>

                        {/* Questions List */}
                        {filteredQuestions.length === 0 ? (
                            <p style={{ margin: 0, fontSize: '0.72rem', color: 'var(--text-muted)', textAlign: 'center', padding: '0.25rem 0' }}>
                                {questionFilter === 'all'
                                    ? 'No questions yet.'
                                    : `No questions on P.${questionFilter === 'current' ? page : questionFilter}.`}
                            </p>
                        ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                                {filteredQuestions.map((qItem) => {
                                    const upvoteCount = Array.isArray(qItem.upvotedBy) ? qItem.upvotedBy.length : 0;
                                    const hasUpvoted = currentUser && Array.isArray(qItem.upvotedBy) && qItem.upvotedBy.includes(currentUser.uid);
                                    const canModerate = Boolean(
                                        currentUser && (
                                            currentUser.uid === qItem.authorId ||
                                            currentUser.uid === note.uploadedBy ||
                                            currentUser.email === 'mrsipun476@gmail.com'
                                        )
                                    );
                                    const tagColors = qItem.tag === 'Typo'
                                        ? { bg: '#fef2f2', fg: '#dc2626' }
                                        : qItem.tag === 'Formula'
                                        ? { bg: '#eef2ff', fg: '#4338ca' }
                                        : { bg: '#f1f5f9', fg: '#334155' };

                                    return (
                                        <div
                                            key={qItem.id}
                                            style={{
                                                padding: '0.62rem 0.75rem',
                                                borderRadius: '11px',
                                                background: '#ffffff',
                                                border: qItem.resolved ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid rgba(0, 0, 0, 0.08)',
                                                display: 'flex',
                                                flexDirection: 'column',
                                                gap: '0.38rem'
                                            }}
                                        >
                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.45rem', flexWrap: 'wrap' }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                                                    <button
                                                        type="button"
                                                        onClick={() => jumpToPreviewPage(qItem.pageNumber)}
                                                        style={{
                                                            border: 'none',
                                                            background: '#1e293b',
                                                            color: '#ffffff',
                                                            borderRadius: '5px',
                                                            padding: '1px 6px',
                                                            fontSize: '0.6rem',
                                                            fontWeight: 800,
                                                            cursor: 'pointer'
                                                        }}
                                                        title={`View Page ${qItem.pageNumber}`}
                                                    >
                                                        P.{qItem.pageNumber}
                                                    </button>
                                                    <span style={{ background: tagColors.bg, color: tagColors.fg, borderRadius: '999px', padding: '1px 6px', fontSize: '0.58rem', fontWeight: 800 }}>
                                                        {qItem.tag || 'Doubt'}
                                                    </span>
                                                    {qItem.resolved && (
                                                        <span style={{ background: '#ecfdf5', color: '#047857', borderRadius: '999px', padding: '1px 6px', fontSize: '0.58rem', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
                                                            <CheckCircle2 size={10} /> Solved
                                                        </span>
                                                    )}
                                                    <span style={{ fontSize: '0.66rem', fontWeight: 700, color: 'var(--text-main)' }}>
                                                        {qItem.authorName || 'Student'}
                                                    </span>
                                                    <span style={{ fontSize: '0.6rem', color: 'var(--text-muted)' }}>
                                                        · {formatRelativeTimeShort(qItem.createdAtMs)}
                                                    </span>
                                                </div>

                                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleToggleUpvoteQuestion(qItem)}
                                                        style={{
                                                            border: '1px solid rgba(0,0,0,0.08)',
                                                            borderRadius: '999px',
                                                            padding: '2px 7px',
                                                            fontSize: '0.62rem',
                                                            fontWeight: 700,
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            gap: '3px',
                                                            cursor: 'pointer',
                                                            background: hasUpvoted ? '#eef2ff' : 'var(--bg-main)',
                                                            color: hasUpvoted ? '#4338ca' : 'var(--text-muted)'
                                                        }}
                                                    >
                                                        <ThumbsUp size={10} /> {upvoteCount}
                                                    </button>

                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            if (!currentUser) return openModal('login');
                                                            setReplyTargetId(replyTargetId === qItem.id ? null : qItem.id);
                                                            setReplyText('');
                                                        }}
                                                        style={{
                                                            border: 'none',
                                                            background: 'none',
                                                            color: 'var(--primary)',
                                                            fontSize: '0.64rem',
                                                            fontWeight: 800,
                                                            cursor: 'pointer',
                                                            padding: '2px 4px'
                                                        }}
                                                    >
                                                        Reply
                                                    </button>

                                                        {canModerate && (
                                                            <>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleToggleResolvedQuestion(qItem)}
                                                                    style={{ border: 'none', background: 'none', color: '#047857', fontSize: '0.64rem', fontWeight: 800, cursor: 'pointer', padding: '2px 4px' }}
                                                                >
                                                                    {qItem.resolved ? 'Reopen' : 'Resolve'}
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleDeleteQuestion(qItem)}
                                                                    style={{ border: 'none', background: 'none', color: '#dc2626', fontSize: '0.64rem', cursor: 'pointer', padding: '2px', display: 'inline-flex' }}
                                                                    aria-label="Delete question"
                                                                >
                                                                    <Trash2 size={12} />
                                                                </button>
                                                            </>
                                                        )}
                                                    </div>
                                                </div>

                                                <p style={{ margin: 0, fontSize: '0.78rem', lineHeight: 1.45, color: 'var(--text-main)' }}>
                                                    {qItem.text}
                                                </p>

                                                {/* Replies Thread */}
                                                {Array.isArray(qItem.replies) && qItem.replies.length > 0 && (
                                                    <div style={{ marginTop: '0.2rem', paddingLeft: '0.75rem', borderLeft: '2px solid rgba(79, 70, 229, 0.2)', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                                                        {qItem.replies.map((rep, rIdx) => (
                                                            <div key={rep.id || rIdx} style={{ fontSize: '0.74rem', lineHeight: 1.4, background: 'var(--bg-main)', padding: '0.45rem 0.65rem', borderRadius: '8px' }}>
                                                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', marginBottom: '2px', flexWrap: 'wrap' }}>
                                                                    <CornerDownRight size={11} color="var(--text-muted)" />
                                                                    <strong style={{ fontSize: '0.68rem', color: 'var(--text-main)' }}>{rep.authorName || 'Student'}</strong>
                                                                    {rep.isUploader && (
                                                                        <span style={{ background: '#4f46e5', color: '#ffffff', fontSize: '0.54rem', fontWeight: 800, padding: '1px 5px', borderRadius: '999px' }}>
                                                                            UPLOADER
                                                                        </span>
                                                                    )}
                                                                    <span style={{ fontSize: '0.6rem', color: 'var(--text-muted)' }}>
                                                                        {formatRelativeTimeShort(rep.createdAtMs)}
                                                                    </span>
                                                                </div>
                                                                <span style={{ color: 'var(--text-main)' }}>{rep.text}</span>
                                                            </div>
                                                        ))}
                                                    </div>
                                                )}

                                                {/* Inline Reply Form */}
                                                {replyTargetId === qItem.id && (
                                                    <form onSubmit={(e) => handlePostReply(e, qItem)} style={{ display: 'flex', gap: '0.45rem', marginTop: '0.2rem' }}>
                                                        <input
                                                            type="text"
                                                            value={replyText}
                                                            onChange={(e) => setReplyText(e.target.value)}
                                                            placeholder="Write a helpful clarification..."
                                                            maxLength={400}
                                                            autoFocus
                                                            style={{
                                                                flex: 1,
                                                                height: '32px',
                                                                borderRadius: '8px',
                                                                border: '1px solid rgba(0,0,0,0.12)',
                                                                padding: '0 0.65rem',
                                                                fontSize: '0.74rem'
                                                            }}
                                                        />
                                                        <button
                                                            type="submit"
                                                            disabled={postingReply || !replyText.trim()}
                                                            className="btn-pill btn-dark"
                                                            style={{ padding: '0 0.75rem', height: '32px', fontSize: '0.7rem' }}
                                                        >
                                                            {postingReply ? '...' : 'Reply'}
                                                        </button>
                                                    </form>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                    </section>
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

                {/* Share Preview Card Modal (Desktop / Fallback) */}
                {createPortal(
                    <AnimatePresence>
                        {showShareModal && (
                            <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                style={{
                                    position: 'fixed', inset: 0,
                                    background: 'rgba(15, 23, 42, 0.52)',
                                    backdropFilter: 'blur(6px)',
                                    zIndex: 10000,
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    padding: '1rem'
                                }}
                                onClick={closeModals}
                            >
                                <motion.div
                                    initial={{ opacity: 0, scale: 0.94, y: 12 }}
                                    animate={{ opacity: 1, scale: 1, y: 0 }}
                                    exit={{ opacity: 0, scale: 0.94, y: 12 }}
                                    onClick={(e) => e.stopPropagation()}
                                    className="soft-card"
                                    style={{
                                        width: '100%', maxWidth: '420px',
                                        padding: '1.25rem',
                                        background: '#ffffff',
                                        display: 'flex', flexDirection: 'column', gap: '0.9rem'
                                    }}
                                >
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                        <span style={{ fontWeight: 800, fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                                            <Share2 size={17} color="var(--primary)" /> Share Note with Preview
                                        </span>
                                        <button type="button" onClick={closeModals} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b', display: 'flex' }}>
                                            <X size={18} />
                                        </button>
                                    </div>

                                    {/* Generated 1080x1350 Branded Share Card Preview */}
                                    <div style={{
                                        border: '1px solid #e2e8f0',
                                        borderRadius: '14px',
                                        overflow: 'hidden',
                                        background: '#f8fafc',
                                        boxShadow: '0 6px 18px rgba(15, 23, 42, 0.08)',
                                        display: 'flex',
                                        justifyContent: 'center',
                                        alignItems: 'center'
                                    }}>
                                        {(shareCardDataUrl || shareImageUrl) ? (
                                            <img
                                                src={shareCardDataUrl || shareImageUrl}
                                                alt={`${note.title} share card`}
                                                style={{ width: '100%', maxHeight: '360px', objectFit: 'contain', display: 'block' }}
                                            />
                                        ) : (
                                            <div style={{ padding: '1.25rem', textAlign: 'center', fontSize: '0.82rem', color: '#64748b' }}>
                                                Generating branded share card...
                                            </div>
                                        )}
                                    </div>

                                    {/* Quick Image + Link Actions */}
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
                                        <button
                                            type="button"
                                            onClick={handleCopyPreviewImage}
                                            className="btn-pill"
                                            style={{ justifyContent: 'center', padding: '0.62rem', fontSize: '0.75rem', background: 'var(--bg-main)' }}
                                        >
                                            {copiedImage ? <Check size={14} color="#10b981" /> : <ImageIcon size={14} />}
                                            <span>{copiedImage ? 'Card Copied' : 'Copy Card'}</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={handleSavePreviewImage}
                                            className="btn-pill"
                                            style={{ justifyContent: 'center', padding: '0.62rem', fontSize: '0.75rem', background: 'var(--bg-main)' }}
                                        >
                                            <Download size={14} />
                                            <span>Save Card</span>
                                        </button>
                                    </div>

                                    <div style={{ display: 'flex', gap: '0.6rem' }}>
                                        <button
                                            type="button"
                                            onClick={handleCopyShareLink}
                                            className="btn-pill btn-dark"
                                            style={{ flex: 1, justifyContent: 'center', padding: '0.68rem', fontSize: '0.78rem' }}
                                        >
                                            {copiedLink ? <Check size={15} /> : <Link2 size={15} />}
                                            <span>{copiedLink ? 'Link Copied!' : 'Copy Share Link'}</span>
                                        </button>
                                        <a
                                            href={`https://wa.me/?text=${encodeURIComponent(getSharePayload().shareCaption)}`}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="btn-pill"
                                            style={{
                                                padding: '0.68rem 1rem',
                                                fontSize: '0.78rem',
                                                background: '#16a34a',
                                                color: '#ffffff',
                                                textDecoration: 'none'
                                            }}
                                        >
                                            WhatsApp
                                        </a>
                                    </div>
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
