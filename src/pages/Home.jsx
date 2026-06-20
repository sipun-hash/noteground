import SEO from '../components/SEO';
import React, { useEffect, useState, useRef, useCallback } from 'react';
import { collection, query, orderBy, limit, onSnapshot, updateDoc, doc, increment, setDoc, arrayUnion, addDoc, serverTimestamp, where, getDocs, startAfter } from 'firebase/firestore';
import { db } from '../services/firebase';
import { Download, Clock, Search, CheckCircle2, Flame, Star, Sparkles, SlidersHorizontal, X, Briefcase, FileText, Scan, ArrowRight, Scissors, FileImage, ChevronLeft, ChevronRight, FileUser, Camera, Combine, ArrowUpDown, Image as ImageIcon, LayoutGrid, Unlock, Lock, Type, Award, Coins } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate, Link } from 'react-router-dom';
import { useConfig } from '../context/ConfigContext';
import { useAuth } from '../context/AuthContext';
import { UniqueLoader, ConfirmModal } from '../components/Feedback';
import FeatureSlider from '../components/FeatureSlider';
import VerifiedBadge from '../components/VerifiedBadge';
import { downloadFile } from '../services/download';
import NoteCard from '../components/NoteCard';
import ReferralBanner from '../components/ReferralBanner';
import RotatingPlaceholder from '../components/RotatingPlaceholder';
import { useNotesCache } from '../context/NotesContext';


const WorkspacePromo = () => {
    const navigate = useNavigate();
    const scrollRef = useRef(null);

    const promoTools = [
        {
            id: 'resume',
            title: 'Resume Builder',
            icon: FileUser,
            color: '#6366f1',
            bg: 'rgba(99, 102, 241, 0.1)',
            tag: 'Career',
            url: 'https://i-love-resume.netlify.app/'
        },
        {
            id: 'passphoto',
            title: 'Passphoto Gen',
            icon: Camera,
            color: '#10b981',
            bg: 'rgba(16, 185, 129, 0.1)',
            tag: 'Utility',
            url: 'https://passport-photo-maker.noteground.in/'
        },
        {
            id: 'pdf-merge',
            title: 'Merge PDF',
            icon: Combine,
            color: '#ef4444',
            bg: 'rgba(239, 68, 68, 0.1)',
            tag: 'Document'
        },
        {
            id: 'pdf-split',
            title: 'Split PDF',
            icon: Scissors,
            color: '#f97316',
            bg: 'rgba(249, 116, 22, 0.1)',
            tag: 'Document'
        },
        {
            id: 'pdf-rearrange',
            title: 'Rearrange PDF',
            icon: ArrowUpDown,
            color: '#ec4899',
            bg: 'rgba(236, 72, 154, 0.1)',
            tag: 'Document'
        },
        {
            id: 'pdf-to-img',
            title: 'PDF to Image',
            icon: ImageIcon,
            color: '#8b5cf6',
            bg: 'rgba(139, 92, 246, 0.1)',
            tag: 'Free'
        },
        {
            id: 'img-to-pdf',
            title: 'Image to PDF',
            icon: FileImage,
            color: '#10b981',
            bg: 'rgba(16, 185, 129, 0.1)',
            tag: 'Document'
        },
        {
            id: 'scanner',
            title: 'Quick Scanner',
            icon: Scan,
            color: '#06b6d4',
            bg: 'rgba(6, 182, 212, 0.1)',
            tag: 'New'
        },
        {
            id: 'micro-pdf',
            title: 'Micro PDF Xerox',
            icon: LayoutGrid,
            color: '#f43f5e',
            bg: 'rgba(244, 63, 94, 0.1)',
            tag: 'Document'
        },
        {
            id: 'img-compressor',
            title: 'Image Size Optimizer',
            icon: ImageIcon,
            color: '#f43f5e',
            bg: 'rgba(244, 63, 94, 0.1)',
            tag: 'Utility'
        },
        {
            id: 'pdf-compressor',
            title: 'PDF Size Optimizer',
            icon: FileText,
            color: '#ef4444',
            bg: 'rgba(239, 68, 68, 0.1)',
            tag: 'Popular'
        },

        {
            id: 'pdf-unlock',
            title: 'Unlock PDF',
            icon: Unlock,
            color: '#f43f5e',
            bg: 'rgba(244, 63, 94, 0.1)',
            tag: 'Document'
        },
        {
            id: 'pdf-protect',
            title: 'Protect PDF',
            icon: Lock,
            color: '#6366f1',
            bg: 'rgba(99, 102, 241, 0.1)',
            tag: 'Document'
        },
        {
            id: 'pdf-watermark',
            title: 'PDF Watermark',
            icon: Type,
            color: '#8b5cf6',
            bg: 'rgba(139, 92, 246, 0.1)',
            tag: 'Document'
        }
    ];

    const scroll = (direction) => {
        if (scrollRef.current) {
            const { scrollLeft, clientWidth } = scrollRef.current;
            const scrollAmount = clientWidth * 0.7;
            scrollRef.current.scrollTo({
                left: direction === 'left' ? scrollLeft - scrollAmount : scrollLeft + scrollAmount,
                behavior: 'smooth'
            });
        }
    };

    return (
        <section className="workspace-promo-container">
            {/* Background glowing decorations */}
            <div style={{
                position: 'absolute',
                top: '-50px',
                right: '-50px',
                width: '180px',
                height: '180px',
                borderRadius: '50%',
                background: 'radial-gradient(circle, rgba(99, 102, 241, 0.12) 0%, transparent 70%)',
                pointerEvents: 'none',
                zIndex: 0
            }} />
            <div style={{
                position: 'absolute',
                bottom: '-30px',
                left: '-30px',
                width: '150px',
                height: '150px',
                borderRadius: '50%',
                background: 'radial-gradient(circle, rgba(6, 182, 212, 0.12) 0%, transparent 70%)',
                pointerEvents: 'none',
                zIndex: 0
            }} />

            <div style={{ position: 'relative', zIndex: 1 }}>
                {/* Compact Header Row */}
                <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '1rem',
                    marginBottom: '1rem'
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <Sparkles size={16} style={{ color: '#6366f1' }} fill="rgba(99, 102, 241, 0.2)" />
                        <h3 style={{
                            fontSize: '1.05rem',
                            fontWeight: '900',
                            letterSpacing: '-0.3px',
                            color: 'var(--text-main)',
                            margin: 0
                        }}>
                            Workspace Tools
                        </h3>
                        </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        {/* Scroll Chevrons */}
                        <div style={{ display: 'flex', gap: '0.35rem' }} className="hide-on-mobile">
                            <button 
                                onClick={() => scroll('left')}
                                style={{
                                    width: '28px',
                                    height: '28px',
                                    borderRadius: '50%',
                                    background: 'white',
                                    border: '1px solid rgba(0,0,0,0.06)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    color: 'var(--text-main)',
                                    boxShadow: '0 1px 4px rgba(0,0,0,0.04)',
                                    transition: 'all 0.2s',
                                    cursor: 'pointer',
                                    padding: 0
                                }}
                                onMouseOver={(e) => e.currentTarget.style.background = '#f8fafc'}
                                onMouseOut={(e) => e.currentTarget.style.background = 'white'}
                            >
                                <ChevronLeft size={13} />
                            </button>
                            <button 
                                onClick={() => scroll('right')}
                                style={{
                                    width: '28px',
                                    height: '28px',
                                    borderRadius: '50%',
                                    background: 'white',
                                    border: '1px solid rgba(0,0,0,0.06)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    color: 'var(--text-main)',
                                    boxShadow: '0 1px 4px rgba(0,0,0,0.04)',
                                    transition: 'all 0.2s',
                                    cursor: 'pointer',
                                    padding: 0
                                }}
                                onMouseOver={(e) => e.currentTarget.style.background = '#f8fafc'}
                                onMouseOut={(e) => e.currentTarget.style.background = 'white'}
                            >
                                <ChevronRight size={13} />
                            </button>
                    </div>

                        <button 
                            onClick={() => navigate('/workspace')}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.4rem',
                                background: 'var(--primary)',
                                color: 'white',
                                padding: '0.45rem 1rem',
                                borderRadius: '50px',
                                fontWeight: '800',
                                fontSize: '0.75rem',
                                boxShadow: '0 4px 12px rgba(99, 102, 241, 0.15)',
                                transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                                cursor: 'pointer',
                                border: 'none',
                            }}
                            onMouseOver={(e) => {
                                e.currentTarget.style.transform = 'translateY(-1px)';
                                e.currentTarget.style.boxShadow = '0 6px 16px rgba(99, 102, 241, 0.25)';
                            }}
                            onMouseOut={(e) => {
                                e.currentTarget.style.transform = 'translateY(0)';
                                e.currentTarget.style.boxShadow = '0 4px 12px rgba(99, 102, 241, 0.15)';
                            }}
                        >
                            Open Workspace <ArrowRight size={12} />
                        </button>
                    </div>
                </div>

                {/* Recessed Slider Wrapper */}
                <div className="recessed-container workspace-promo-recessed">
                    {/* Slider Container */}
                <div
                    ref={scrollRef}
                    className="workspace-promo-grid"
                >
                    {promoTools.map((tool, idx) => {
                        const isExternal = !!tool.url;

                        const cardInner = (
                            <>
                                {/* Tag badge */}
                                <span style={{
                                    position: 'absolute',
                                    top: '0.45rem',
                                    right: '0.45rem',
                                    fontSize: '0.5rem',
                                    fontWeight: '800',
                                    padding: '1px 5px',
                                    borderRadius: '50px',
                                    background: tool.bg,
                                    color: tool.color,
                                    textTransform: 'uppercase',
                                    letterSpacing: '0.3px'
                                }}>
                                    {tool.tag}
                                </span>

                                {/* Circular Icon */}
                                <div style={{
                                    width: '36px',
                                    height: '36px',
                                    borderRadius: '50%',
                                    background: tool.bg,
                                    color: tool.color,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    boxShadow: `0 6px 16px -4px ${tool.color}`,
                                    marginTop: '0.25rem'
                                }}>
                                    <tool.icon size={16} />
                                </div>

                                <h4 style={{
                                    fontSize: '0.78rem',
                                    fontWeight: '800',
                                    color: 'var(--text-main)',
                                    margin: '0.25rem 0 0',
                                    lineHeight: '1.2',
                                    textAlign: 'center'
                                }}>
                                    {tool.title}
                                </h4>
                            </>
                        );

                        const sharedProps = {
                            whileHover: { y: -2, scale: 1.02 },
                            transition: { duration: 0.2, ease: 'easeOut' },
                            className: 'workspace-promo-card',
                            style: { borderTop: `3px solid ${tool.color}` }
                        };

                        // External tools: real <a> with target=_blank
                        if (isExternal) {
                            return (
                                <motion.a
                                    key={idx}
                                    href={tool.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    {...sharedProps}
                                    style={{ ...sharedProps.style, textDecoration: 'none', color: 'inherit' }}
                                >
                                    {cardInner}
                                </motion.a>
                            );
                        }

                        // Internal tools: <a href> for crawlability + SPA navigate() to avoid full reload
                        return (
                            <motion.a
                                key={idx}
                                href={`/workspace/${tool.id}`}
                                onClick={(e) => { e.preventDefault(); navigate(`/workspace/${tool.id}`); }}
                                {...sharedProps}
                                style={{ ...sharedProps.style, textDecoration: 'none', color: 'inherit' }}
                            >
                                {cardInner}
                            </motion.a>
                        );
                    })}
                </div>
                </div>
            </div>
        </section>
    );
};


/* ─── Home Page ─── */
const Home = () => {
    
    const navigate = useNavigate();
    const config = useConfig();
    const { currentUser } = useAuth();
    const { heroTitle, heroSubtitle, showHomeSlider } = config;
    const notesCache = useNotesCache();

    // ── Restore from cache or start fresh ──────────────────────────────────
    const cachedFeed = notesCache.getHomeFeed();
    const [notes, setNotes] = useState(cachedFeed.hydrated ? cachedFeed.notes : []);
    const [recommendedNotes, setRecommendedNotes] = useState(cachedFeed.hydrated ? cachedFeed.recommendedNotes : []);
    const [search, setSearch] = useState('');
    const [loading, setLoading] = useState(!cachedFeed.hydrated);
    const [loadingMore, setLoadingMore] = useState(false);
    const [lastDoc, setLastDoc] = useState(cachedFeed.hydrated ? cachedFeed.lastDoc : null);
    const [hasMore, setHasMore] = useState(cachedFeed.hydrated ? cachedFeed.hasMore : true);
    const [visibleCount, setVisibleCount] = useState(() => {
        if (cachedFeed.hydrated) return cachedFeed.visibleCount;
        const saved = sessionStorage.getItem('home_visibleCount');
        return saved ? parseInt(saved, 10) : 12;
    });
    const [filterOption, setFilterOption] = useState(cachedFeed.hydrated ? cachedFeed.filterOption : 'newest');
    const [showFilter, setShowFilter] = useState(false);
    const observer = useRef();
    const [recTextIdx, setRecTextIdx] = useState(0);

    const recTexts = [
        "Picked for you",
        "Trending Recommendations",
        "Personalized Selection",
        "Fresh for today"
    ];

    const [searchItems, setSearchItems] = useState([
        "Engineering Math",
        "Data Structures",
        "Physics Notes",
        "Lab Reports",
        "Verified Notes",
        "Subject or Title"
    ]);

    // Professional: Fetch top downloaded notes for the rotating placeholder
    useEffect(() => {
        const q = query(collection(db, 'notes'), orderBy('downloadCount', 'desc'), limit(10));
        const unsub = onSnapshot(q, snap => {
            const top = snap.docs
                .map(d => d.data().title || d.data().subject)
                .filter(Boolean);
            if (top.length > 0) {
                // Combine unique titles, prioritizing real data over fallbacks
                setSearchItems(prev => {
                    const combined = [...new Set([...top, ...prev])];
                    return combined.slice(0, 10);
                });
            }
        }, err => console.warn("Failed to fetch trending search items:", err));
        return unsub;
    }, []);

    useEffect(() => {
        const timer = setInterval(() => {
            setRecTextIdx(prev => (prev + 1) % recTexts.length);
        }, 3000);
        return () => clearInterval(timer);
    }, []);

    useEffect(() => {
        sessionStorage.setItem('home_visibleCount', visibleCount.toString());
    }, [visibleCount]);

    const lastNoteElementRef = useCallback(node => {
        if (loading || loadingMore || !hasMore) return;
        if (observer.current) observer.current.disconnect();
        observer.current = new IntersectionObserver(entries => {
            if (entries[0].isIntersecting) {
                loadMoreNotes();
            }
        });
        if (node) observer.current.observe(node);
    }, [loading, loadingMore, hasMore]);

    useEffect(() => {
        if (!search.trim() || search.trim().length < 3) return;
        const delayDebounceFn = setTimeout(async () => {
            try {
                await addDoc(collection(db, 'searchLogs'), {
                    query: search.trim(),
                    timestamp: serverTimestamp(),
                    userEmail: currentUser?.email || 'Anonymous',
                    userId: currentUser?.uid || 'anonymous'
                });
            } catch (error) {
                console.error("Failed to log search", error);
            }
        }, 1500);

        return () => clearTimeout(delayDebounceFn);
    }, [search, currentUser]);

    useEffect(() => {
        // Skip if coming back to the page with a warm cache
        if (notesCache.isHydrated() && notesCache.getHomeFeed().recommendedNotes?.length > 0) return;

        const fetchRecommendations = async () => {
            try {
                const savedSearches = localStorage.getItem('recentSearches');
                const recent = savedSearches ? JSON.parse(savedSearches) : [];
                
                const q = query(collection(db, 'notes'), orderBy('downloadCount', 'desc'), limit(24));
                const snap = await getDocs(q);
                const pool = snap.docs
                    .map(d => ({ id: d.id, ...d.data() }))
                    .filter(n => n.archived !== true);

                let recommendations = [];
                if (recent.length > 0) {
                    const topTerms = recent.slice(0, 3).map(t => t.toLowerCase());
                    recommendations = pool.filter(n => 
                        topTerms.some(term => 
                            n.title?.toLowerCase().includes(term) || 
                            n.subject?.toLowerCase().includes(term) ||
                            n.category?.toLowerCase().includes(term)
                        )
                    );
                }

                if (recommendations.length < 4) {
                    const existingIds = new Set(recommendations.map(r => r.id));
                    const fallback = pool
                        .filter(n => !existingIds.has(n.id))
                        .slice(0, 4 - recommendations.length);
                    recommendations = [...recommendations, ...fallback];
                }

                const finalRecs = recommendations.slice(0, 4).map(n => ({
                    ...n,
                    isPersonalized: recent.length > 0 && n.title?.toLowerCase().includes(recent[0].toLowerCase())
                }));
                setRecommendedNotes(finalRecs);
                notesCache.setHomeFeed({ recommendedNotes: finalRecs });
            } catch (err) {
                console.warn("Failed to fetch recommendations:", err);
            }
        };

        fetchRecommendations();
    }, []);

    const fetchInitialNotes = async (countToFetch = 12) => {
        setLoading(true);
        setHasMore(true);
        try {
            let q;
            if (filterOption === 'newest') {
                q = query(collection(db, 'notes'), orderBy('createdAt', 'desc'), limit(countToFetch));
            } else if (filterOption === 'oldest') {
                q = query(collection(db, 'notes'), orderBy('createdAt', 'asc'), limit(countToFetch));
            } else if (filterOption === 'downloads') {
                q = query(collection(db, 'notes'), orderBy('downloadCount', 'desc'), limit(countToFetch));
            } else if (filterOption === 'rating') {
                q = query(collection(db, 'notes'), orderBy('createdAt', 'desc'), limit(countToFetch));
            } else if (filterOption === 'verified') {
                q = query(collection(db, 'notes'), where('verified', '==', true), limit(countToFetch));
            } else {
                q = query(collection(db, 'notes'), orderBy('createdAt', 'desc'), limit(countToFetch));
            }

            const snap = await getDocs(q);
            if (snap.empty) {
                setNotes([]);
                setLastDoc(null);
                setHasMore(false);
                notesCache.setHomeFeed({ notes: [], lastDoc: null, hasMore: false, filterOption, visibleCount: countToFetch });
            } else {
                let fetchedNotes = snap.docs
                    .map(d => ({ id: d.id, ...d.data() }))
                    .filter(n => n.archived !== true);

                if (filterOption === 'verified') {
                    fetchedNotes.sort((a, b) => {
                        const tA = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
                        const tB = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
                        return tB - tA;
                    });
                } else if (filterOption === 'rating') {
                    fetchedNotes.sort((a, b) => {
                        const aRatings = a.ratings ? Object.values(a.ratings) : [];
                        const aAvg = aRatings.length ? aRatings.reduce((sum, r) => sum + r, 0) / aRatings.length : 0;
                        const bRatings = b.ratings ? Object.values(b.ratings) : [];
                        const bAvg = bRatings.length ? bRatings.reduce((sum, r) => sum + r, 0) / bRatings.length : 0;
                        return bAvg - aAvg;
                    });
                }

                const newLastDoc = snap.docs[snap.docs.length - 1];
                const newHasMore = snap.docs.length >= countToFetch;
                setNotes(fetchedNotes);
                setLastDoc(newLastDoc);
                if (!newHasMore) setHasMore(false);

                // ── Write back to cache ──────────────────────────────────
                notesCache.setHomeFeed({
                    notes: fetchedNotes,
                    lastDoc: newLastDoc,
                    hasMore: newHasMore,
                    filterOption,
                    visibleCount: countToFetch,
                });
            }
        } catch (error) {
            console.warn("Notes fetch failed:", error);
        } finally {
            setLoading(false);
        }
    };

    const loadMoreNotes = async () => {
        if (!lastDoc || loadingMore || !hasMore) return;
        setLoadingMore(true);
        try {
            let q;
            if (filterOption === 'newest') {
                q = query(collection(db, 'notes'), orderBy('createdAt', 'desc'), startAfter(lastDoc), limit(12));
            } else if (filterOption === 'oldest') {
                q = query(collection(db, 'notes'), orderBy('createdAt', 'asc'), startAfter(lastDoc), limit(12));
            } else if (filterOption === 'downloads') {
                q = query(collection(db, 'notes'), orderBy('downloadCount', 'desc'), startAfter(lastDoc), limit(12));
            } else if (filterOption === 'rating') {
                q = query(collection(db, 'notes'), orderBy('createdAt', 'desc'), startAfter(lastDoc), limit(12));
            } else if (filterOption === 'verified') {
                q = query(collection(db, 'notes'), where('verified', '==', true), startAfter(lastDoc), limit(12));
            } else {
                q = query(collection(db, 'notes'), orderBy('createdAt', 'desc'), startAfter(lastDoc), limit(12));
            }

            const snap = await getDocs(q);
            if (snap.empty) {
                setHasMore(false);
            } else {
                let fetchedNotes = snap.docs
                    .map(d => ({ id: d.id, ...d.data() }))
                    .filter(n => n.archived !== true);

                if (filterOption === 'verified') {
                    fetchedNotes.sort((a, b) => {
                        const tA = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
                        const tB = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
                        return tB - tA;
                    });
                }

                setNotes(prev => {
                    const combined = [...prev, ...fetchedNotes];
                    if (filterOption === 'rating') {
                        combined.sort((a, b) => {
                            const aRatings = a.ratings ? Object.values(a.ratings) : [];
                            const aAvg = aRatings.length ? aRatings.reduce((sum, r) => sum + r, 0) / aRatings.length : 0;
                            const bRatings = b.ratings ? Object.values(b.ratings) : [];
                            const bAvg = bRatings.length ? bRatings.reduce((sum, r) => sum + r, 0) / bRatings.length : 0;
                            return bAvg - aAvg;
                        });
                    }
                    return combined;
                });
                setLastDoc(snap.docs[snap.docs.length - 1]);
                setVisibleCount(prev => prev + 12);
                if (snap.docs.length < 12) {
                    setHasMore(false);
                }
            }
        } catch (error) {
            console.warn("Failed to load more notes:", error);
        } finally {
            setLoadingMore(false);
        }
    };

    const isMounted = useRef(false);

    useEffect(() => {
        if (!isMounted.current) {
            isMounted.current = true;
            // ── Cache hit: skip fetch entirely ────────────────────────────
            if (notesCache.isHydrated() && notesCache.getHomeFeed().filterOption === filterOption) {
                setLoading(false);
                return;
            }
            // ── Cache miss: fetch and populate ────────────────────────────
            const saved = sessionStorage.getItem('home_visibleCount');
            const count = saved ? parseInt(saved, 10) : 12;
            fetchInitialNotes(count);
        } else {
            // Filter changed — invalidate cache and re-fetch
            notesCache.invalidateHomeFeed();
            setVisibleCount(12);
            fetchInitialNotes(12);
        }
    }, [filterOption]);

    // Keep cache in sync whenever local note/pagination state changes
    useEffect(() => {
        if (notes.length > 0) {
            notesCache.setHomeFeed({ notes, lastDoc, hasMore, filterOption, visibleCount });
        }
    }, [notes, lastDoc, hasMore, visibleCount]);

    const filtered = notes.filter(n =>
        n.title?.toLowerCase().includes(search.toLowerCase()) ||
        n.subject?.toLowerCase().includes(search.toLowerCase())
    );

    return (
        <>
        <main className="container pop-in" style={{ paddingBottom: '5rem' }}>
            {/* ── Compact Hero ── */}
            <section className="hero-section">
                <div className="hero-container">
                    <div className="hero-content">
                        {/* Badge from Image */}
                        <motion.div
                            initial={{ opacity: 0, scale: 0.9 }}
                            animate={{ opacity: 1, scale: 1 }}
                            className="hero-badge"
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '10px',
                                background: '#ffffff',
                                padding: '4px 16px 4px 6px',
                                borderRadius: '100px',
                                boxShadow: '0 8px 32px rgba(0,0,0,0.04), var(--shadow-inset)',
                                border: '1px solid #ffffff',
                                backdropFilter: 'none',
                                WebkitBackdropFilter: 'none'
                            }}
                        >
                            <div style={{
                                width: '20px',
                                height: '20px',
                                borderRadius: '50%',
                                background: '#0f172a',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                color: '#fff',
                                boxShadow: '0 2px 8px rgba(15, 23, 42, 0.3)'
                            }}>
                                <Star size={10} fill="currentColor" />
                            </div>
                            <span style={{
                                color: '#475569',
                                fontSize: '0.65rem',
                                fontWeight: '900',
                                letterSpacing: '1.4px',
                                textTransform: 'uppercase'
                            }}>
                                Community Sharing Platform
                            </span>
                        </motion.div>

                        <motion.h1
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.8, ease: "easeOut" }}
                            className="hero-title"
                            style={{
                                fontWeight: '950',
                                letterSpacing: '-0.04em',
                                lineHeight: 1.02,
                                color: '#0f172a',
                                maxWidth: '1200px',
                                padding: '0.5rem 0',
                                filter: 'drop-shadow(0 4px 10px rgba(0,0,0,0.03))'
                            }}
                        >
                            {heroTitle?.split(' ').slice(0, -2).join(' ')} <br />
                            <span style={{
                                background: 'linear-gradient(135deg, #3b82f6 0%, #06b6d4 100%)',
                                WebkitBackgroundClip: 'text',
                                WebkitTextFillColor: 'transparent',
                                paddingRight: '0.05em'
                            }}>
                                {heroTitle?.split(' ').slice(-2).join(' ')}
                            </span>
                        </motion.h1>

                        <motion.p
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            className="hero-subtitle"
                            style={{
                                color: '#64748b',
                                fontWeight: '600',
                                lineHeight: '1.6',
                                maxWidth: '600px',
                                letterSpacing: '0.01em'
                            }}
                        >
                            {heroSubtitle}
                        </motion.p>

                        <div className="search-container">
                            <div className="premium-border-wrapper" style={{ display: 'flex', position: 'relative' }}>
                                <Search size={18} color="var(--text-muted)"
                                    style={{ position: 'absolute', left: '1.5rem', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', zIndex: 4 }} />
                                <RotatingPlaceholder items={searchItems} />
                                <input
                                    type="text"
                                    onClick={() => navigate('/search')}
                                    readOnly
                                    className="soft-input"
                                    style={{ paddingLeft: '2.75rem', paddingRight: '1rem', fontSize: '0.9rem', paddingTop: '0.75rem', paddingBottom: '0.75rem', cursor: 'pointer', flex: 1 }}
                                />
                            </div>
                        </div>

                        {/* Compact Bounty Request Banner */}
                        <motion.div 
                            className="hide-on-mobile"
                            onClick={() => navigate('/bounties')}
                            whileHover={{ 
                                y: -2,
                                boxShadow: '0 8px 20px rgba(124, 58, 237, 0.1), 0 2px 4px rgba(0, 0, 0, 0.02)',
                                borderColor: '#d8b4fe'
                            }}
                            style={{
                                marginTop: '1.25rem',
                                width: '100%',
                                maxWidth: '500px',
                                background: 'linear-gradient(135deg, #faf5ff 0%, #f3e8ff 100%)',
                                border: '1px solid #e9d5ff',
                                borderRadius: '16px',
                                padding: '0.85rem 1rem',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.75rem',
                                boxShadow: '0 4px 12px rgba(124, 58, 237, 0.05)',
                                position: 'relative',
                                overflow: 'hidden',
                                cursor: 'pointer',
                                transition: 'border-color 0.25s ease, box-shadow 0.25s ease'
                            }}
                        >
                            {/* Glowing light effect */}
                            <div style={{
                                position: 'absolute',
                                top: '-20px',
                                right: '-20px',
                                width: '80px',
                                height: '80px',
                                background: 'radial-gradient(circle, rgba(168, 85, 247, 0.15) 0%, transparent 70%)',
                                pointerEvents: 'none'
                            }} />

                            {/* 3D Inset Icon Container */}
                            <div style={{
                                width: '38px',
                                height: '38px',
                                borderRadius: '10px',
                                background: 'var(--bg-main)',
                                boxShadow: 'var(--shadow-inset)',
                                border: '1px solid rgba(0, 0, 0, 0.03)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0,
                                color: '#7c3aed',
                                position: 'relative'
                            }}>
                                <Coins size={18} style={{ margin: 'auto' }} />
                                {/* Pulsating live dot on the icon */}
                                <span style={{
                                    position: 'absolute',
                                    top: '2px',
                                    right: '2px',
                                    width: '6px',
                                    height: '6px',
                                    borderRadius: '50%',
                                    background: '#ef4444',
                                    boxShadow: '0 0 0 2px white, 0 0 8px #ef4444'
                                }} />
                        </div>

                            {/* Text Info */}
                            <div style={{ flex: 1, textAlign: 'left' }}>
                                <h4 style={{ fontSize: '0.82rem', fontWeight: '850', color: 'var(--text-main)', margin: '0 0 0.15rem 0', letterSpacing: '-0.2px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                                    Can't find a study note?
                                </h4>
                                <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: '600', margin: 0, lineHeight: 1.35 }}>
                                    Request files with credits, or earn rewards by uploading what classmates are searching for.
                                </p>
                            </div>

                            {/* Raised 3D Link Visual Chip */}
                            <div 
                                style={{
                                    background: '#ffffff',
                                    border: '1px solid rgba(124, 58, 237, 0.15)',
                                    borderRadius: '50px',
                                    color: '#7c3aed',
                                    padding: '0.5rem 0.9rem',
                                    fontWeight: '900',
                                    fontSize: '0.72rem',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '0.3rem',
                                    whiteSpace: 'nowrap',
                                    transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
                                    boxShadow: '0 3px 6px rgba(124, 58, 237, 0.08)'
                                }}
                            >
                                Open Board <ArrowRight size={11} strokeWidth={2.5} />
                            </div>
                        </motion.div>
                    </div>

                    <div className="hero-visual">
                        {showHomeSlider && <FeatureSlider />}
                    </div>
                </div>

                <style>{`
                    .hero-section {
                        padding: 2.5rem 0 2rem;
                    }
                    .show-on-mobile { display: none !important; }
                    @media (max-width: 768px) {
                        .show-on-mobile { display: flex !important; }
                        .hide-on-mobile { display: none !important; }
                    }
                    .hero-container {
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        text-align: center;
                        gap: 2rem;
                        max-width: 1200px;
                        margin: 0 auto;
                    }
                    .hero-content {
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        width: 100%;
                    }
                    .hero-badge {
                        margin-bottom: 1rem;
                    }
                    .hero-title {
                        font-size: clamp(2.5rem, 7vw, 3.8rem);
                        margin-bottom: 1.25rem;
                    }
                    .hero-subtitle {
                        font-size: 0.95rem;
                        margin-bottom: 2rem;
                    }
                    .hero-visual {
                        width: 100%;
                        max-width: 600px;
                    }

                    .search-container {
                        position: relative;
                        width: 100%;
                        max-width: 600px;
                        margin: 0.6rem auto 0;
                    }

                    @media (min-width: 1024px) {
                        .hero-section {
                            padding: 4rem 0 3rem;
                        }
                        .hero-container {
                            flex-direction: row;
                            align-items: center;
                            justify-content: space-between;
                            text-align: left;
                            gap: 4rem;
                        }
                        .hero-content {
                            align-items: flex-start;
                            flex: 1.2;
                        }
                        .hero-visual {
                            flex: 1;
                            margin-top: 0;
                        }
                        .hero-title {
                            text-align: left;
                            margin-bottom: 1.5rem;
                        }
                        .search-container {
                            margin: 1.5rem 0 0;
                            max-width: 500px;
                        }
                    }

                    @media (max-width: 768px) {
                        .hero-section {
                            padding: 1.25rem 0 0.5rem;
                        }
                        .hero-container {
                            gap: 1rem;
                        }
                        .hero-badge {
                            margin-bottom: 0.5rem;
                            padding: 3px 12px 3px 5px !important;
                        }
                        .hero-title {
                            font-size: clamp(1.75rem, 8vw, 2.2rem) !important;
                            margin-bottom: 0.5rem !important;
                            line-height: 1.1 !important;
                        }
                        .hero-subtitle {
                            font-size: 0.85rem !important;
                            margin-bottom: 1rem !important;
                            max-width: 320px !important;
                        }
                        .search-container {
                            max-width: none !important;
                            margin: 0 -12px 0 !important;
                            width: calc(100% + 24px) !important;
                            padding: 0 12px;
                        }
                        .soft-input {
                            padding-top: 0.65rem !important;
                            padding-bottom: 0.65rem !important;
                            font-size: 0.85rem !important;
                        }
                    }
                    .workspace-promo-container {
                        position: relative;
                        background: rgb(240, 255, 255);
                        border: 1px solid #ffffff;
                        border-radius: 24px;
                        padding: 1.25rem 1.25rem 1.25rem !important;
                        margin: 1rem 0 1.75rem !important;
                        box-shadow: var(--shadow-dark), var(--shadow-light);
                        overflow: hidden;
                    }
                    .workspace-promo-recessed {
                        background: var(--bg-main) !important;
                        box-shadow: var(--shadow-inset) !important;
                        border-radius: 18px !important;
                        padding: 0.75rem 0.75rem 0.25rem !important;
                        border: 1px solid rgba(0, 0, 0, 0.03) !important;
                        overflow: hidden !important;
                        width: 100% !important;
                        margin-top: 0.25rem !important;
                    }
                    .workspace-promo-grid {
                        display: flex !important;
                        flex-direction: row !important;
                        flex-wrap: nowrap !important;
                        gap: 1rem !important;
                        overflow-x: auto !important;
                        scroll-snap-type: x mandatory !important;
                        scrollbar-width: none !important;
                        -webkit-overflow-scrolling: touch !important;
                        padding: 0.35rem 0.15rem 0.75rem !important;
                        margin: 0 !important;
                        width: 100% !important;
                    }
                    .workspace-promo-grid::-webkit-scrollbar {
                        display: none !important;
                    }
                    .workspace-promo-card {
                        flex: 0 0 148px !important;
                        scroll-snap-align: start !important;
                        background: #ffffff !important;
                        border: 1px solid rgba(0, 0, 0, 0.04) !important;
                        border-radius: 16px !important;
                        padding: 1rem 0.75rem 0.85rem !important;
                        display: flex !important;
                        flex-direction: column !important;
                        align-items: center !important;
                        text-align: center !important;
                        gap: 0.5rem !important;
                        cursor: pointer !important;
                        position: relative !important;
                        transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1) !important;
                        box-shadow: 0 4px 10px rgba(0, 0, 0, 0.02), 0 1px 3px rgba(0, 0, 0, 0.01) !important;
                    }
                    .workspace-promo-card:hover {
                        box-shadow: 0 10px 20px rgba(163, 177, 198, 0.3), 0 4px 8px rgba(163, 177, 198, 0.2) !important;
                        transform: translateY(-2px) !important;
                    }
                    @media (max-width: 768px) {
                        .workspace-promo-container {
                            padding: 1rem 1rem 1rem !important;
                            margin: 1rem 0 1.5rem !important;
                            border-radius: 20px !important;
                        }
                        .workspace-promo-recessed {
                            border-radius: 14px !important;
                            padding: 0.5rem 0.5rem 0.15rem !important;
                        }
                    }
                `}</style>
            </section>

            {/* Recommended Section */}
            <AnimatePresence>
                {recommendedNotes.length > 0 && !search && (
                    <section className="recommended-section">
                        <div className="section-header">
                            <motion.div 
                                className="recommendation-badge" 
                                style={{ 
                                    background: 'var(--primary)',
                                    color: 'white',
                                    border: 'none',
                                    boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
                                    height: '24px',
                                    overflow: 'hidden',
                                    padding: '0 12px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    borderRadius: '50px',
                                    position: 'relative',
                                    width: '220px',
                                    gap: '8px'
                                }}
                            >
                                <Sparkles size={14} color="white" fill="white" strokeWidth={1.5} style={{ flexShrink: 0 }} />
                                <AnimatePresence mode="wait">
                                    <motion.div
                                        key={recTextIdx}
                                        initial={{ y: 15, opacity: 0, rotateX: -90 }}
                                        animate={{ y: 0, opacity: 1, rotateX: 0 }}
                                        exit={{ y: -15, opacity: 0, rotateX: 90 }}
                                        transition={{ 
                                            duration: 0.5, 
                                            ease: [0.23, 1, 0.32, 1] 
                                        }}
                                        style={{ 
                                            fontSize: '0.62rem', 
                                            fontWeight: '700', 
                                            textTransform: 'uppercase', 
                                            letterSpacing: '0.8px',
                                            whiteSpace: 'nowrap',
                                            backfaceVisibility: 'hidden',
                                            width: '100%',
                                            textAlign: 'center'
                                        }}
                                    >
                                        {recTexts[recTextIdx]}
                                    </motion.div>
                                </AnimatePresence>
                            </motion.div>
                        </div>
                        <div className="notes-grid">
                            {recommendedNotes.map(note => (
                                <NoteCard key={`rec-${note.id}`} note={{ ...note, personalized: true }} compact={true} />
                            ))}
                        </div>
                        <div className="section-divider" />
                    </section>
                )}
            </AnimatePresence>



            {!search && <WorkspacePromo />}

            {/* Main Grid Header */}
            {filtered.some(n => !recommendedNotes.some(r => r.id === n.id)) && !search && (
                <div className="section-header" style={{ marginBottom: '1.25rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                    <h2 className="section-title" style={{ margin: 0 }}>
                        {recommendedNotes.length > 0 ? "Browse All Notes" : "All Notes"}
                    </h2>
                    
                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                        {/* Desktop Filters */}
                        <div className="hide-on-mobile" style={{ 
                            display: 'flex', 
                            gap: '0.5rem', 
                            scrollbarWidth: 'none',
                            alignItems: 'center'
                        }}>
                            {[
                                { id: 'newest', label: 'Newest' },
                                { id: 'downloads', label: 'Most Downloaded' },
                                { id: 'rating', label: 'Highest Rated' },
                                { id: 'verified', label: 'Verified Only' },
                                { id: 'oldest', label: 'Oldest' },
                            ].map(opt => (
                                <button
                                    key={opt.id}
                                    onClick={() => { setFilterOption(opt.id); setVisibleCount(12); }}
                                    style={{
                                        border: filterOption === opt.id ? '1px solid var(--primary)' : '1px solid rgba(0,0,0,0.08)',
                                        background: filterOption === opt.id ? 'rgba(67, 89, 233, 0.05)' : '#fff',
                                        color: filterOption === opt.id ? 'var(--primary)' : 'var(--text-main)',
                                        whiteSpace: 'nowrap',
                                        padding: '0.4rem 0.9rem',
                                        borderRadius: '50px',
                                        fontSize: '0.75rem',
                                        fontWeight: '600',
                                        cursor: 'pointer',
                                        transition: 'all 0.2s',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        boxShadow: '0 2px 8px rgba(0,0,0,0.02)'
                                    }}
                                >
                                    {opt.id === 'verified' && <CheckCircle2 size={12} style={{ marginRight: '4px', alignSelf: 'center' }} />}
                                    {opt.label}
                                </button>
                            ))}
                        </div>

                        <button className="show-on-mobile" onClick={() => setShowFilter(true)} style={{ 
                            background: 'var(--white)', border: '1px solid rgba(0,0,0,0.08)', 
                            padding: '0.4rem 0.8rem', borderRadius: '50px', 
                            alignItems: 'center', justifyContent: 'center', gap: '0.4rem', 
                            fontSize: '0.75rem', fontWeight: '700', boxShadow: '0 2px 8px rgba(0,0,0,0.02)',
                            color: 'var(--text-main)'
                        }}>
                            <SlidersHorizontal size={14} /> Filter
                        </button>
                    </div>
                </div>
            )}

            <div className="notes-grid">
                <AnimatePresence>
                    {loading && notes.length === 0 ? (
                        <div style={{ gridColumn: '1/-1', padding: '5rem 0' }}>
                            <UniqueLoader label="Fetching notes..." />
                        </div>
                    ) : filtered.length > 0 ? (
                        (() => {
                            const browseNotes = filtered.filter(n => !recommendedNotes.some(r => r.id === n.id) || !!search);
                            if (browseNotes.length === 0 && recommendedNotes.length > 0 && !search) return null;
                            if (browseNotes.length === 0) return (
                                <div style={{ gridColumn: '1/-1', textAlign: 'center', padding: '3rem 1rem' }}>
            <SEO title="Free Academic Notes – Browse & Download" description="Explore thousands of free student-shared academic notes on Noteground. Download PDFs for Maths, Physics, Chemistry, Engineering and more — all verified and free." />
                                    <h2 style={{ fontWeight: '900', fontSize: '1.25rem' }}>No notes found.</h2>
                                    <p style={{ color: 'var(--text-muted)', marginTop: '0.4rem', fontSize: '0.875rem' }}>Try a different keyword.</p>
                                </div>
                            );

                            return (
                                <>
                                    {browseNotes.map((note, index, arr) => {
                                        if (index === arr.length - 1) {
                                            return <div ref={lastNoteElementRef} key={note.id}><NoteCard note={note} compact={true} /></div>
                                        }
                                        return <NoteCard key={note.id} note={note} compact={true} />
                                    })}
                                    {loadingMore && (
                                        <div style={{ gridColumn: '1/-1', padding: '1.5rem', display: 'flex', justifyContent: 'center' }}>
                                            <div className="dot-pulse"></div>
                                        </div>
                                    )}
                                    {!hasMore && browseNotes.length > 0 && (
                                        <div style={{ gridColumn: '1/-1', padding: '3rem 1rem 5rem', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                                            <div style={{ width: '40px', height: '4px', background: 'rgba(0,0,0,0.06)', borderRadius: '10px', marginBottom: '1rem' }}></div>
                                            <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', fontWeight: '600', letterSpacing: '0.5px' }}>You've reached the end</p>
                                        </div>
                                    )}
                                </>
                            );
                        })()
                    ) : (
                        <div style={{ gridColumn: '1/-1', textAlign: 'center', padding: '3rem 1rem' }}>
                            <h2 style={{ fontWeight: '900', fontSize: '1.25rem' }}>No notes found.</h2>
                            <p style={{ color: 'var(--text-muted)', marginTop: '0.4rem', fontSize: '0.875rem' }}>Try a different keyword.</p>
                        </div>
                    )}
                </AnimatePresence>
            </div>

            <ReferralBanner />

            {/* Bottom nav spacer */}
            <div className="mobile-spacer" style={{ height: '1rem' }}></div>

        </main>

            {/* Mobile Bottom Sheet Filter */}
            <AnimatePresence>
                {showFilter && (
                    <>
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setShowFilter(false)}
                            style={{
                                position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                                background: 'rgba(0,0,0,0.4)', zIndex: 9999
                            }}
                        />
                        <motion.div
                            initial={{ y: '100%' }}
                            animate={{ y: 0 }}
                            exit={{ y: '100%' }}
                            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                            style={{
                                position: 'fixed', bottom: 0, left: 0, right: 0,
                                background: '#fff', zIndex: 10000,
                                borderTopLeftRadius: '20px', borderTopRightRadius: '20px',
                                padding: '1.8rem 1.5rem',
                                paddingBottom: '3.5rem',
                                display: 'flex', flexDirection: 'column'
                            }}
                        >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                                <h3 style={{ fontSize: '0.9rem', fontWeight: '800', letterSpacing: '1px', color: '#222' }}>SORT & FILTER</h3>
                                <button onClick={() => setShowFilter(false)} style={{ background: 'none', border: 'none', color: '#555', cursor: 'pointer', padding: '4px' }}>
                                    <X size={22} strokeWidth={2} />
                                </button>
                            </div>
                            
                                {[
                                { id: 'newest', label: 'Newest Arrivals' },
                                { id: 'downloads', label: 'Most Downloaded' },
                                { id: 'rating', label: 'Highest Rated' },
                                { id: 'verified', label: 'Verified Only' },
                                { id: 'oldest', label: 'Oldest First' },
                            ].map((opt, idx, arr) => (
                                        <div
                                            key={opt.id}
                                    onClick={() => { setFilterOption(opt.id); setVisibleCount(12); setShowFilter(false); }}
                                            style={{
                                                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                                        padding: '1.25rem 0', borderBottom: idx === arr.length - 1 ? 'none' : '1px solid #f0f0f0',
                                        cursor: 'pointer'
                                            }}
                                        >
                                    <span style={{ fontSize: '0.95rem', fontWeight: filterOption === opt.id ? '700' : '400', color: filterOption === opt.id ? '#222' : '#555' }}>
                                                        {opt.label}
                                    </span>
                                            <div style={{
                                        width: '22px', height: '22px', borderRadius: '50%',
                                        border: filterOption === opt.id ? '6px solid #2d3748' : '2px solid #e2e8f0',
                                                background: '#fff',
                                                transition: 'all 0.2s',
                                                boxSizing: 'border-box'
                                            }} />
                                        </div>
                            ))}
                        </motion.div>
                    </>
                )}
            </AnimatePresence>
        </>
    );
};

export default Home;
