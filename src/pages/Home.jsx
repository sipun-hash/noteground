import SEO from '../components/SEO';
import { SITE_SCHEMAS } from '../utils/seoSchemas';
import React, { useEffect, useState, useRef, useCallback } from 'react';
import { collection, query, orderBy, limit, onSnapshot, updateDoc, doc, increment, setDoc, arrayUnion, addDoc, serverTimestamp, where, getDocs, startAfter } from 'firebase/firestore';
import { db } from '../services/firebase';
import { Download, Clock, Search, CheckCircle2, Flame, Star, Sparkles, SlidersHorizontal, X, Briefcase, FileText, ArrowRight, ChevronLeft, ChevronRight, Award, Coins, Upload } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Link, useNavigate } from 'react-router-dom';
import { createFastTouchNavProps } from '../utils/mobileNav';
import { useConfig } from '../context/ConfigContext';
import { useAuth } from '../context/AuthContext';
import { ConfirmModal } from '../components/Feedback';
import { NoteCardSkeleton, HomeFeedSkeletonHeader } from '../components/Skeleton';
import FeatureSlider from '../components/FeatureSlider';
import VerifiedBadge from '../components/VerifiedBadge';
import { downloadFile } from '../services/download';
import NoteCard from '../components/NoteCard';
import CantFindNoteCard from '../components/CantFindNoteCard';
import SuggestUploadNoteCard from '../components/SuggestUploadNoteCard';
import MostUsedToolsCard from '../components/MostUsedToolsCard';
import { MOST_USED_TOOLS } from '../utils/mostUsedTools';
import ReferralBanner from '../components/ReferralBanner';
import RotatingPlaceholder from '../components/RotatingPlaceholder';
import { useNotesCache } from '../context/NotesContext';
import { useDebounce } from '../hooks/useDebounce';
import { throttle } from '../utils/throttle';

const WorkspacePromo = () => {
    const navigate = useNavigate();

    return (
        <section className="workspace-promo-container" aria-label="Most Used PDF Tools">
            <div className="workspace-promo-header">
                <div className="workspace-promo-title-wrap">
                    <Sparkles
                        size={15}
                        strokeWidth={2.3}
                        className="workspace-promo-title-icon"
                        aria-hidden="true"
                    />
                    <h2 className="workspace-promo-title">Most Used PDF Tools</h2>
                </div>

                <Link
                    to="/workspace"
                    {...createFastTouchNavProps(navigate, '/workspace')}
                    className="workspace-promo-all-btn"
                >
                    <span>All 15 Tools</span>
                    <ArrowRight size={12} strokeWidth={2.5} />
                </Link>
            </div>

            <div className="workspace-promo-grid">
                {MOST_USED_TOOLS.map((tool) => {
                    const targetPath = `/workspace/${tool.id}`;
                    const Icon = tool.icon;

                    return (
                        <Link
                            key={tool.id}
                            to={targetPath}
                            {...createFastTouchNavProps(navigate, targetPath)}
                            className="workspace-promo-card"
                            style={{ '--tool-accent': tool.color }}
                        >
                            <Icon
                                size={16}
                                strokeWidth={2.2}
                                className="workspace-promo-card-icon"
                                style={{ color: tool.color }}
                                aria-hidden="true"
                            />
                            <span className="workspace-promo-card-title">{tool.title}</span>
                            <ArrowRight
                                size={13}
                                strokeWidth={2.2}
                                className="workspace-promo-card-arrow"
                                aria-hidden="true"
                            />
                        </Link>
                    );
                })}
            </div>
        </section>
    );
};


/* ─── Home Page ─── */
const Home = () => {
    const navigate = useNavigate();
    const fastSearchNav = createFastTouchNavProps(navigate, '/search');
    const searchWrapRef = useRef(null);
    const [mobileSearchSticky, setMobileSearchSticky] = useState(false);
    const [stickySearchHeight, setStickySearchHeight] = useState(48);

    useEffect(() => {
        if (typeof window === 'undefined') return undefined;
        const scrollEl = document.getElementById('main-content');
        let rafId = null;

        const syncStickySearch = () => {
            rafId = null;
            const rootStyle = document.documentElement.style;
            if (window.innerWidth > 768) {
                rootStyle.removeProperty('--mobile-nav-push');
                rootStyle.removeProperty('--mobile-nav-opacity');
                setMobileSearchSticky((prev) => {
                    if (prev) document.documentElement.classList.remove('mobile-sticky-search-active');
                    return false;
                });
                return;
            }
            const wrap = searchWrapRef.current;
            if (!wrap) return;
            const navEl = document.querySelector('.nav-header');
            const headerHeight = navEl?.offsetHeight || 58;
            const containerTop = scrollEl?.getBoundingClientRect().top ?? 0;
            const rect = wrap.getBoundingClientRect();
            const pinTop = containerTop + 7;
            const touchY = containerTop + headerHeight + 6;
            const pushed = Math.min(headerHeight, Math.max(0, touchY - rect.top));
            const navOpacity = pushed <= 0 ? 1 : Math.max(0, 1 - (pushed / headerHeight) * 1.15);

            rootStyle.setProperty('--mobile-nav-push', `-${pushed.toFixed(1)}px`);
            rootStyle.setProperty('--mobile-nav-opacity', navOpacity.toFixed(3));

            const nextPinned = rect.top <= pinTop;
            if (nextPinned && rect.height > 0) {
                setStickySearchHeight((prevH) => (Math.abs(prevH - rect.height) > 2 ? Math.round(rect.height) : prevH));
            }
            setMobileSearchSticky((prev) => {
                if (prev === nextPinned) return prev;
                document.documentElement.classList.toggle('mobile-sticky-search-active', nextPinned);
                return nextPinned;
            });
        };

        const scheduleSync = () => {
            if (rafId !== null) return;
            rafId = window.requestAnimationFrame(syncStickySearch);
        };

        syncStickySearch();
        scrollEl?.addEventListener('scroll', scheduleSync, { passive: true });
        window.addEventListener('resize', scheduleSync, { passive: true });

        return () => {
            scrollEl?.removeEventListener('scroll', scheduleSync);
            window.removeEventListener('resize', scheduleSync);
            if (rafId !== null) window.cancelAnimationFrame(rafId);
            document.documentElement.classList.remove('mobile-sticky-search-active');
            document.documentElement.style.removeProperty('--mobile-nav-push');
            document.documentElement.style.removeProperty('--mobile-nav-opacity');
        };
    }, []);
    
    const config = useConfig();
    const { currentUser } = useAuth();
    const { heroTitle: rawHeroTitle, heroSubtitle: rawHeroSubtitle, showHomeSlider } = config;
    const heroTitle = (!rawHeroTitle || /smart way to share notes/i.test(rawHeroTitle))
        ? 'Find & Share Academic Notes.'
        : rawHeroTitle;
    const heroSubtitle = (!rawHeroSubtitle || /by students,\s*for students/i.test(rawHeroSubtitle))
        ? 'Search student-shared PDFs for lectures and exams, upload your notes to earn credits, or use browser PDF tools.'
        : rawHeroSubtitle;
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

    const [searchItems, setSearchItems] = useState([
        "Engineering Math",
        "Data Structures",
        "Physics Notes",
        "Lab Reports",
        "Reviewed Notes",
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
        sessionStorage.setItem('home_visibleCount', visibleCount.toString());
    }, [visibleCount]);

    const debouncedLogSearch = useDebounce(search, 1400);

    const throttledLoadMore = useCallback(
        throttle(() => {
            loadMoreNotes();
        }, 300),
        [lastDoc, loadingMore, hasMore, filterOption]
    );

    const lastNoteElementRef = useCallback(node => {
        if (loading || loadingMore || !hasMore) return;
        if (observer.current) observer.current.disconnect();
        observer.current = new IntersectionObserver(entries => {
            if (entries[0].isIntersecting) {
                throttledLoadMore();
            }
        });
        if (node) observer.current.observe(node);
    }, [loading, loadingMore, hasMore, throttledLoadMore]);

    useEffect(() => {
        if (!debouncedLogSearch.trim() || debouncedLogSearch.trim().length < 3) return;
        const logSearch = async () => {
            try {
                await addDoc(collection(db, 'searchLogs'), {
                    query: debouncedLogSearch.trim(),
                    timestamp: serverTimestamp(),
                    userEmail: currentUser?.email || 'Anonymous',
                    userId: currentUser?.uid || 'anonymous'
                });
            } catch (error) {
                console.error("Failed to log search", error);
            }
        };
        logSearch();
    }, [debouncedLogSearch, currentUser]);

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
        <SEO
            title="Free Academic Notes & Student PDF Workspace"
            description="Browse free academic notes shared by students. Download Maths, Physics, Chemistry & Engineering PDFs with clear review status and use free PDF tools on Noteground."
            canonicalPath="/"
            structuredData={[
                ...SITE_SCHEMAS,
                {
                    '@type': 'CollectionPage',
                    name: 'Noteground | Share & Explore Free Academic Notes',
                    description: 'Browse free academic notes shared by students. Download Maths, Physics, Chemistry & Engineering PDFs with clear review status and use free PDF tools on Noteground.',
                    url: 'https://noteground.in/'
                }
            ]}
        />
        <main className="container pop-in home-main">
            {/* ── Compact Hero ── */}
            <section className="hero-section">
                <div className="hero-container">
                    <div className="hero-content">
                        {/* Refined Community Badge */}
                        <motion.div
                            initial={{ opacity: 0, y: -10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.5, ease: "easeOut" }}
                            className="hero-badge"
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '8px',
                                background: 'linear-gradient(180deg, #ffffff 0%, #f8fafc 100%)',
                                padding: '5px 15px 5px 6px',
                                borderRadius: '999px',
                                boxShadow: '0 4px 14px -4px rgba(124, 58, 237, 0.14), inset 0 1px 0 #ffffff',
                                border: '1px solid rgba(124, 58, 237, 0.16)',
                                marginBottom: '0.9rem'
                            }}
                        >
                            <div style={{
                                width: '22px',
                                height: '22px',
                                borderRadius: '50%',
                                background: 'linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                color: '#fff',
                                boxShadow: '0 3px 8px rgba(124, 58, 237, 0.32), inset 0 1px 0 rgba(255,255,255,0.25)'
                            }}>
                                <Star size={11} fill="#fef08a" stroke="#fef08a" />
                            </div>
                            <span style={{
                                color: '#475569',
                                fontSize: '0.67rem',
                                fontWeight: '650',
                                letterSpacing: '0.9px',
                                textTransform: 'uppercase'
                            }}>
                                Noteground · Community Notes Hub
                            </span>
                            <span style={{
                                width: '6px',
                                height: '6px',
                                borderRadius: '50%',
                                background: '#10b981',
                                boxShadow: '0 0 0 3px rgba(16, 185, 129, 0.18)',
                                marginLeft: '1px'
                            }} />
                        </motion.div>

                        {/* Executive Hero Heading */}
                        <motion.h1
                            initial={{ opacity: 0, y: 16 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.7, ease: "easeOut" }}
                            className="hero-title"
                            style={{
                                fontWeight: '700',
                                letterSpacing: '-0.03em',
                                lineHeight: 1.09,
                                color: '#0f172a',
                                maxWidth: '650px',
                                padding: '0.15rem 0'
                            }}
                        >
                            {heroTitle?.split(' ').slice(0, -2).join(' ')} <br />
                            <span style={{
                                background: 'linear-gradient(135deg, #7c3aed 0%, #4f46e5 55%, #6366f1 100%)',
                                WebkitBackgroundClip: 'text',
                                WebkitTextFillColor: 'transparent',
                                paddingRight: '0.05em'
                            }}>
                                {heroTitle?.split(' ').slice(-2).join(' ')}
                            </span>
                        </motion.h1>

                        {/* Refined Subtitle */}
                        <motion.p
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            transition={{ duration: 0.8, delay: 0.1 }}
                            className="hero-subtitle"
                            style={{
                                color: '#64748b',
                                fontWeight: '450',
                                lineHeight: '1.6',
                                maxWidth: '500px'
                            }}
                        >
                            {heroSubtitle}
                        </motion.p>

                        {/* Interactive Search Bar (Primary Action: Find Notes) */}
                        <div
                            ref={searchWrapRef}
                            className="search-container"
                            style={mobileSearchSticky ? { minHeight: `${stickySearchHeight}px` } : undefined}
                        >
                            <div className={`home-search-dock ${mobileSearchSticky ? 'is-pinned' : ''}`}>
                                <Link
                                    to="/search"
                                    aria-label="Find academic notes"
                                    className="hero-search-pill"
                                    {...fastSearchNav}
                                >
                                    <Search
                                        size={17}
                                        color="#7c3aed"
                                        style={{
                                            position: 'absolute',
                                            left: '1.25rem',
                                            top: '50%',
                                            transform: 'translateY(-50%)',
                                            pointerEvents: 'none',
                                            zIndex: 4,
                                            opacity: 0.85
                                        }}
                                    />
                                    <RotatingPlaceholder items={searchItems} left="2.8rem" />
                                    <input
                                        type="text"
                                        readOnly
                                        className="soft-input hero-search-input"
                                        style={{
                                            paddingLeft: '2.8rem',
                                            paddingRight: '7.6rem',
                                            fontSize: '0.88rem',
                                            paddingTop: '0.82rem',
                                            paddingBottom: '0.82rem',
                                            cursor: 'pointer',
                                            flex: 1,
                                            background: 'transparent',
                                            boxShadow: 'none',
                                            border: 'none'
                                        }}
                                    />
                                    {/* Primary Search CTA Button */}
                                    <div
                                        className="search-cta-btn"
                                        style={{
                                            position: 'absolute',
                                            right: '6px',
                                            top: '50%',
                                            transform: 'translateY(-50%)',
                                            zIndex: 4,
                                            background: 'linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%)',
                                            color: '#ffffff',
                                            padding: '0.5rem 1.05rem',
                                            borderRadius: '999px',
                                            fontSize: '0.78rem',
                                            fontWeight: '600',
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '5px',
                                            boxShadow: '0 4px 14px rgba(124, 58, 237, 0.34), inset 0 1px 0 rgba(255, 255, 255, 0.24)',
                                            pointerEvents: 'none'
                                        }}
                                    >
                                        Find Notes <ArrowRight size={13} strokeWidth={2.4} />
                                    </div>
                                </Link>
                            </div>
                        </div>

                        {/* Secondary & Contribution Actions: Upload Notes + Use PDF Tools */}
                        <div className="hero-actions-row">
                            <Link
                                to={currentUser ? '/upload' : '/login'}
                                {...createFastTouchNavProps(navigate, currentUser ? '/upload' : '/login')}
                                className="hero-action-btn hero-action-upload"
                            >
                                <Upload size={14} strokeWidth={2.2} />
                                <span>Upload Notes</span>
                                <span className="hero-action-tag">+Credits</span>
                            </Link>
                            <Link
                                to="/workspace"
                                {...createFastTouchNavProps(navigate, '/workspace')}
                                className="hero-action-btn hero-action-tools"
                            >
                                <Briefcase size={14} strokeWidth={2.1} />
                                <span>Use PDF Tools</span>
                                <ArrowRight size={12} strokeWidth={2.2} style={{ opacity: 0.7 }} />
                            </Link>
                        </div>

                    </div>

                    <div className="hero-visual hide-on-mobile">
                        {showHomeSlider && <FeatureSlider />}

                        {/* Harmonious Bounty Request Banner (Desktop) */}
                        <Link
                            to="/bounties"
                            {...createFastTouchNavProps(navigate, '/bounties')}
                            className="hide-on-mobile hero-bounty-link"
                            style={{
                                marginTop: '0.85rem',
                                width: '100%',
                                maxWidth: '580px',
                                textDecoration: 'none',
                                color: 'inherit',
                                display: 'block'
                            }}
                        >
                        <motion.div 
                            className="hero-bounty-card"
                            whileHover={{ 
                                y: -2,
                                boxShadow: 'inset 0 4px 10px rgba(124, 58, 237, 0.08), inset 0 -4px 10px rgba(255, 255, 255, 0.9), 0 12px 26px -10px rgba(124, 58, 237, 0.24)',
                                borderColor: 'rgba(124, 58, 237, 0.3)'
                            }}
                            style={{
                                width: '100%',
                                background: 'linear-gradient(135deg, #f5f3ff 0%, #ede9fe 52%, #f3e8ff 100%)',
                                border: '1.5px solid rgba(124, 58, 237, 0.16)',
                                borderRadius: '20px',
                                padding: '0.8rem 1.15rem',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.9rem',
                                boxShadow: 'inset 0 4px 10px rgba(124, 58, 237, 0.07), inset 0 -4px 10px rgba(255, 255, 255, 0.85), 0 8px 20px -12px rgba(124, 58, 237, 0.16)',
                                position: 'relative',
                                overflow: 'hidden',
                                cursor: 'pointer',
                                transition: 'all 0.25s ease'
                            }}
                        >
                            {/* Raised White Icon Container */}
                            <div style={{
                                width: '40px',
                                height: '40px',
                                borderRadius: '13px',
                                background: '#ffffff',
                                boxShadow: '0 4px 12px -4px rgba(124, 58, 237, 0.22), inset 0 1px 0 #ffffff',
                                border: '1px solid rgba(124, 58, 237, 0.15)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0,
                                color: '#6d28d9'
                            }}>
                                <Coins size={18} strokeWidth={2.1} />
                            </div>

                            {/* Text Info */}
                            <div style={{ flex: 1, textAlign: 'left', minWidth: 0 }}>
                                <p style={{ 
                                    fontSize: '0.85rem', 
                                    fontWeight: '600', 
                                    color: '#1e1b4b', 
                                    margin: '0 0 0.15rem 0', 
                                    letterSpacing: '-0.01em' 
                                }}>
                                    Can't find a study note?
                                </p>
                                <p style={{ 
                                    fontSize: '0.73rem', 
                                    color: '#64748b', 
                                    fontWeight: '450', 
                                    margin: 0, 
                                    lineHeight: 1.4 
                                }}>
                                    Request files with credits, or earn rewards by uploading what classmates need.
                                </p>
                            </div>

                            {/* Raised Depth CTA Pill */}
                            <div 
                                style={{
                                    background: '#ffffff',
                                    border: '1px solid rgba(124, 58, 237, 0.2)',
                                    borderRadius: '999px',
                                    color: '#6d28d9',
                                    padding: '0.46rem 0.95rem',
                                    fontWeight: '600',
                                    fontSize: '0.73rem',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '0.32rem',
                                    whiteSpace: 'nowrap',
                                    boxShadow: '0 4px 12px -4px rgba(124, 58, 237, 0.18), inset 0 1px 0 #ffffff'
                                }}
                            >
                                Open Board <ArrowRight size={12} strokeWidth={2.3} />
                            </div>
                        </motion.div>
                        </Link>
                    </div>
                </div>

                <style>{`
                    .home-main {
                        padding-bottom: 0.75rem;
                    }
                    @media (max-width: 640px) {
                        .home-main {
                            padding-bottom: 4.5rem;
                        }
                    }
                    .hero-section {
                        position: relative;
                        padding: 2.35rem 0 2rem;
                        background: radial-gradient(circle at 82% 24%, rgba(124, 58, 237, 0.06) 0%, transparent 56%),
                                    radial-gradient(circle at 18% 78%, rgba(79, 70, 229, 0.045) 0%, transparent 50%);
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
                        max-width: 1240px;
                        margin: 0 auto;
                        width: 100%;
                    }
                    .hero-content {
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                        width: 100%;
                    }
                    .hero-badge {
                        margin-bottom: 0.9rem;
                    }
                    .hero-title {
                        font-size: clamp(2.45rem, 6vw, 3.65rem);
                        margin-bottom: 0.95rem;
                    }
                    .hero-subtitle {
                        font-size: 0.98rem;
                        margin-bottom: 1.4rem;
                    }
                    .hero-visual {
                        width: 100%;
                        max-width: 580px;
                        display: flex;
                        flex-direction: column;
                        align-items: stretch;
                    }

                    .search-container {
                        position: relative;
                        width: 100%;
                        max-width: 520px;
                        margin: 0.35rem auto 0;
                    }
                    .hero-search-pill {
                        display: flex;
                        position: relative;
                        align-items: center;
                        width: 100%;
                        border-radius: 999px;
                        background: #ffffff;
                        border: 1.5px solid rgba(124, 58, 237, 0.2);
                        box-shadow: 0 12px 28px -10px rgba(124, 58, 237, 0.18), inset 0 1px 0 #ffffff;
                        text-decoration: none;
                        color: inherit;
                        cursor: pointer;
                        transition: border-color 0.2s ease, box-shadow 0.2s ease, transform 0.2s ease;
                    }
                    .hero-search-pill:hover {
                        border-color: rgba(124, 58, 237, 0.38);
                        box-shadow: 0 14px 32px -8px rgba(124, 58, 237, 0.24), inset 0 1px 0 #ffffff;
                        transform: translateY(-1px);
                    }
                    .home-search-dock {
                        width: 100%;
                    }
                    @media (max-width: 768px) {
                        .home-search-dock.is-pinned {
                            position: fixed;
                            top: 0;
                            left: 0;
                            right: 0;
                            z-index: 1095;
                            padding: 0.42rem 0.85rem 0.55rem;
                            background: linear-gradient(180deg, rgba(248, 250, 252, 0.98) 0%, rgba(248, 250, 252, 0.92) 82%, rgba(248, 250, 252, 0) 100%);
                        }
                        .home-search-dock.is-pinned .hero-search-pill {
                            box-shadow: 0 8px 22px -8px rgba(124, 58, 237, 0.22), 0 2px 6px rgba(15, 23, 42, 0.05), inset 0 1px 0 #ffffff;
                        }
                    }
                    .hero-actions-row {
                        display: flex;
                        flex-wrap: wrap;
                        align-items: center;
                        justify-content: center;
                        gap: 0.7rem;
                        margin-top: 0.95rem;
                        width: 100%;
                        max-width: 520px;
                    }
                    .hero-action-btn {
                        display: inline-flex;
                        align-items: center;
                        justify-content: center;
                        gap: 0.45rem;
                        padding: 0.56rem 1.05rem;
                        border-radius: 999px;
                        font-size: 0.78rem;
                        font-weight: 600;
                        text-decoration: none;
                        transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
                    }
                    .hero-action-btn:hover {
                        transform: translateY(-1.5px);
                    }
                    .hero-action-upload {
                        background: linear-gradient(135deg, #f5f3ff 0%, #ede9fe 100%);
                        color: #4c1d95;
                        border: 1.5px solid rgba(124, 58, 237, 0.22);
                        box-shadow: 0 6px 16px -8px rgba(124, 58, 237, 0.24), inset 0 1px 0 #ffffff;
                    }
                    .hero-action-upload:hover {
                        border-color: rgba(124, 58, 237, 0.38);
                        box-shadow: 0 8px 18px -6px rgba(124, 58, 237, 0.3), inset 0 1px 0 #ffffff;
                    }
                    .hero-action-tag {
                        background: linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%);
                        color: #047857;
                        border: 1px solid rgba(16, 185, 129, 0.24);
                        font-size: 0.64rem;
                        font-weight: 650;
                        padding: 0.14rem 0.48rem;
                        border-radius: 999px;
                        letter-spacing: 0.01em;
                    }
                    .hero-action-tools {
                        background: linear-gradient(180deg, #ffffff 0%, #f8fafc 100%);
                        color: #334155;
                        border: 1px solid rgba(15, 23, 42, 0.11);
                        box-shadow: 0 4px 12px -6px rgba(15, 23, 42, 0.12), inset 0 1px 0 #ffffff;
                    }
                    .hero-action-tools:hover {
                        border-color: rgba(124, 58, 237, 0.24);
                        color: #5b21b6;
                    }

                    @media (min-width: 1024px) {
                        .hero-section {
                            padding: 3.1rem 0 2.75rem;
                        }
                        .hero-container {
                            display: grid;
                            grid-template-columns: minmax(0, 1.12fr) minmax(0, 0.88fr);
                            align-items: center;
                            text-align: left;
                            gap: 3.25rem;
                        }
                        .hero-content {
                            align-items: flex-start;
                            width: 100%;
                        }
                        .hero-visual {
                            width: 100%;
                            max-width: 580px;
                            margin-top: 0;
                            display: flex !important;
                            flex-direction: column;
                            align-items: stretch;
                        }
                        .hero-title {
                            text-align: left;
                            margin-bottom: 1.1rem;
                        }
                        .search-container {
                            margin: 0.85rem 0 0;
                            max-width: 520px;
                        }
                        .hero-actions-row {
                            justify-content: flex-start;
                            margin-left: 0;
                        }
                    }

                    @media (max-width: 768px) {
                        .hero-actions-row {
                            display: grid;
                            grid-template-columns: 1fr 1fr;
                            gap: 0.5rem;
                            margin-top: 0.65rem;
                        }
                        .hero-action-btn {
                            padding: 0.54rem 0.65rem;
                            font-size: 0.74rem;
                            width: 100%;
                            box-sizing: border-box;
                        }
                        .hero-action-tag {
                            display: none;
                        }
                        .hero-section {
                            padding: 0.85rem 0 0.4rem !important;
                        }
                        .hero-container {
                            gap: 0.6rem !important;
                        }
                        .hero-badge {
                            margin-bottom: 0.35rem !important;
                            padding: 3px 12px 3px 5px !important;
                            border-radius: 999px !important;
                        }
                        .hero-badge span {
                            font-size: 0.6rem !important;
                            letter-spacing: 0.7px !important;
                        }
                        .hero-badge div {
                            width: 19px !important;
                            height: 19px !important;
                        }
                        .hero-title {
                            font-size: 1.65rem !important;
                            margin-bottom: 0.25rem !important;
                            line-height: 1.15 !important;
                            letter-spacing: -0.03em !important;
                        }
                        .hero-subtitle {
                            font-size: 0.8rem !important;
                            margin-bottom: 0.75rem !important;
                            line-height: 1.42 !important;
                            max-width: 320px !important;
                        }
                        .search-container {
                            max-width: none !important;
                            margin: 0 !important;
                            width: 100% !important;
                            padding: 0 !important;
                        }
                        .hero-search-pill {
                            padding: 2px !important;
                        }
                        .hero-search-input {
                            padding-top: 0.62rem !important;
                            padding-bottom: 0.62rem !important;
                            padding-left: 2.5rem !important;
                            padding-right: 5.8rem !important;
                            font-size: 0.83rem !important;
                        }
                        .rotating-placeholder-container {
                            left: 2.5rem !important;
                            font-size: 0.79rem !important;
                            color: #94a3b8 !important;
                        }
                        .search-cta-btn {
                            padding: 0.4rem 0.88rem !important;
                            font-size: 0.72rem !important;
                            font-weight: 600 !important;
                            right: 5px !important;
                        }
                        .hero-visual {
                            display: none !important;
                        }
                    }
                    .workspace-promo-container {
                        position: relative;
                        background: linear-gradient(135deg, #f5f3ff 0%, #ede9fe 52%, #f3e8ff 100%);
                        border: 1.5px solid rgba(124, 58, 237, 0.18);
                        border-radius: 18px;
                        padding: 0.8rem 0.95rem;
                        margin: 0.75rem 0 1.35rem;
                        box-shadow: inset 0 5px 12px rgba(124, 58, 237, 0.1), inset 0 -5px 12px rgba(255, 255, 255, 0.85), 0 8px 20px -10px rgba(124, 58, 237, 0.16);
                    }
                    .workspace-promo-header {
                        display: flex;
                        justify-content: space-between;
                        align-items: center;
                        gap: 0.75rem;
                        margin-bottom: 0.65rem;
                    }
                    .workspace-promo-title-wrap {
                        display: flex;
                        align-items: center;
                        gap: 0.45rem;
                        min-width: 0;
                    }
                    .workspace-promo-title-icon {
                        color: #7c3aed;
                        flex-shrink: 0;
                    }
                    .workspace-promo-title {
                        font-size: 0.94rem;
                        font-weight: 800;
                        letter-spacing: -0.02em;
                        color: #1e1b4b;
                        margin: 0;
                        line-height: 1.2;
                    }
                    .workspace-promo-all-btn {
                        display: inline-flex;
                        align-items: center;
                        gap: 0.35rem;
                        background: linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%);
                        color: #ffffff;
                        padding: 0.36rem 0.8rem;
                        border-radius: 999px;
                        border: 1px solid rgba(255, 255, 255, 0.18);
                        font-weight: 700;
                        font-size: 0.72rem;
                        text-decoration: none;
                        white-space: nowrap;
                        flex-shrink: 0;
                        box-shadow: 0 4px 12px rgba(124, 58, 237, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.22);
                        transition: transform 0.18s ease, background 0.18s ease, box-shadow 0.18s ease;
                        touch-action: manipulation;
                    }
                    .workspace-promo-all-btn:hover {
                        background: linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%);
                        transform: translateY(-1px);
                        box-shadow: 0 6px 16px rgba(124, 58, 237, 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.28);
                    }
                    .workspace-promo-all-btn:active {
                        transform: translateY(0);
                        box-shadow: inset 1px 1px 4px rgba(0, 0, 0, 0.22);
                    }
                    .workspace-promo-grid {
                        display: grid;
                        grid-template-columns: repeat(3, minmax(0, 1fr));
                        gap: 0.55rem;
                        width: 100%;
                    }
                    .workspace-promo-card {
                        display: flex;
                        align-items: center;
                        gap: 0.55rem;
                        min-width: 0;
                        background: linear-gradient(180deg, #ffffff 0%, #faf8ff 100%);
                        border: 1px solid rgba(124, 58, 237, 0.12);
                        border-radius: 12px;
                        padding: 0.56rem 0.75rem;
                        text-decoration: none;
                        color: inherit;
                        box-shadow: 0 3px 8px rgba(124, 58, 237, 0.06), 0 1px 2px rgba(15, 23, 42, 0.04), inset 0 1px 0 rgba(255, 255, 255, 0.95);
                        transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
                        touch-action: manipulation;
                    }
                    .workspace-promo-card:hover {
                        transform: translateY(-2px);
                        border-color: rgba(124, 58, 237, 0.3);
                        box-shadow: 0 8px 16px -4px rgba(124, 58, 237, 0.16), 0 3px 6px rgba(15, 23, 42, 0.04), inset 0 1px 0 #ffffff;
                    }
                    .workspace-promo-card:active {
                        transform: translateY(0);
                        box-shadow: inset 1px 2px 4px rgba(124, 58, 237, 0.12);
                    }
                    .workspace-promo-card-icon {
                        flex-shrink: 0;
                    }
                    .workspace-promo-card-title {
                        flex: 1;
                        min-width: 0;
                        font-size: 0.8rem;
                        font-weight: 750;
                        color: #0f172a;
                        line-height: 1.2;
                        white-space: nowrap;
                        overflow: hidden;
                        text-overflow: ellipsis;
                    }
                    .workspace-promo-card-arrow {
                        color: #94a3b8;
                        flex-shrink: 0;
                        transition: transform 0.18s ease, color 0.18s ease;
                    }
                    .workspace-promo-card:hover .workspace-promo-card-arrow {
                        color: #7c3aed;
                        transform: translateX(2px);
                    }
                    @media (max-width: 900px) {
                        .workspace-promo-grid {
                            grid-template-columns: repeat(2, minmax(0, 1fr));
                        }
                    }
                    @media (max-width: 640px) {
                        .workspace-promo-container {
                            padding: 0.7rem 0.75rem;
                            margin: 0.7rem 0 1.15rem;
                            border-radius: 16px;
                        }
                        .workspace-promo-header {
                            margin-bottom: 0.55rem;
                        }
                        .workspace-promo-title {
                            font-size: 0.86rem;
                        }
                        .workspace-promo-all-btn {
                            padding: 0.32rem 0.68rem;
                            font-size: 0.68rem;
                        }
                        .workspace-promo-grid {
                            gap: 0.45rem;
                        }
                        .workspace-promo-card {
                            padding: 0.48rem 0.62rem;
                            gap: 0.45rem;
                            border-radius: 10px;
                        }
                        .workspace-promo-card-title {
                            font-size: 0.75rem;
                        }
                        .workspace-promo-card-arrow {
                            display: none;
                        }
                    }
                    .trending-tools-card-slot {
                        display: none;
                    }
                    @media (min-width: 1278px) {
                        .trending-tools-card-slot {
                            display: flex;
                            min-width: 0;
                            width: 100%;
                        }
                        .workspace-promo-desktop-slot-fallback {
                            display: none;
                        }
                    }
                `}</style>
            </section>

            {/* Recommended Section (or matching 4+1 Trending Skeleton Row while notes load so desktop tools never flash at top) */}
            <AnimatePresence>
                {recommendedNotes.length > 0 && !search ? (
                    <section className="recommended-section" style={{ marginTop: '0.85rem' }}>
                        <div className="section-header rec-section-header" style={{ 
                            display: 'flex', 
                            alignItems: 'center', 
                            marginBottom: '0.85rem',
                            padding: '0 0.15rem'
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                                <Flame size={17} fill="#f59e0b" color="#f59e0b" style={{ flexShrink: 0 }} aria-hidden="true" />
                                <h2 style={{ 
                                    fontSize: '1.02rem', 
                                    fontWeight: '700', 
                                    color: '#0f172a', 
                                    margin: 0, 
                                    letterSpacing: '-0.02em'
                                }}>
                                    Trending Notes
                                </h2>
                            </div>
                        </div>
                        <div className="notes-grid">
                            {recommendedNotes.map((note, idx) => (
                                <NoteCard key={`rec-${note.id}`} note={{ ...note, personalized: true }} compact={true} priority={idx < 4} />
                            ))}
                            <div className="trending-tools-card-slot">
                                <MostUsedToolsCard />
                            </div>
                        </div>
                        <div className="section-divider" />
                    </section>
                ) : loading && notes.length === 0 && !search ? (
                    <section className="recommended-section" style={{ marginTop: '0.85rem' }} aria-label="Loading trending notes">
                        <div className="section-header rec-section-header" style={{
                            display: 'flex',
                            alignItems: 'center',
                            marginBottom: '0.85rem',
                            padding: '0 0.15rem'
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                                <Flame size={17} fill="#f59e0b" color="#f59e0b" style={{ flexShrink: 0 }} aria-hidden="true" />
                                <h2 style={{
                                    fontSize: '1.02rem',
                                    fontWeight: '700',
                                    color: '#0f172a',
                                    margin: 0,
                                    letterSpacing: '-0.02em'
                                }}>
                                    Trending Notes
                                </h2>
                            </div>
                        </div>
                        <div className="notes-grid">
                            {[...Array(4)].map((_, i) => (
                                <NoteCardSkeleton key={`trend-sk-${i}`} compact={true} index={i} />
                            ))}
                            <div className="trending-tools-card-slot">
                                <MostUsedToolsCard />
                            </div>
                        </div>
                        <div className="section-divider" />
                    </section>
                ) : null}
            </AnimatePresence>



            {!search && (
                <div className={recommendedNotes.length > 0 || (loading && notes.length === 0) ? 'workspace-promo-desktop-slot-fallback' : undefined}>
                    <WorkspacePromo />
                </div>
            )}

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
                                { id: 'verified', label: 'Moderator Verified' },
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

            {loading && notes.length === 0 && !search && <HomeFeedSkeletonHeader />}

            <div className="notes-grid" key={filterOption}>
                    {loading && notes.length === 0 ? (
                        <>
                            {[...Array(10)].map((_, i) => (
                                <NoteCardSkeleton key={i} compact={true} index={i} />
                            ))}
                        </>
                    ) : filtered.length > 0 ? (
                        (() => {
                            const browseNotes = filtered.filter(n => !recommendedNotes.some(r => r.id === n.id) || !!search);
                            if (browseNotes.length === 0 && recommendedNotes.length > 0 && !search) return null;
                            if (browseNotes.length === 0) return (
                                <div style={{ gridColumn: '1/-1', textAlign: 'center', padding: '2.5rem 1rem', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                                    <h2 style={{ fontWeight: '700', fontSize: '1.1rem', margin: 0 }}>No notes found.</h2>
                                    <p style={{ color: 'var(--text-muted)', marginTop: '0.35rem', marginBottom: '1.25rem', fontSize: '0.82rem' }}>Try another keyword, request missing notes, or share your own PDF.</p>
                                    <div style={{ width: '100%', maxWidth: '520px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.85rem', textAlign: 'left' }}>
                                        <CantFindNoteCard compact={true} searchQuery={search} />
                                        <SuggestUploadNoteCard compact={true} />
                                    </div>
                                </div>
                            );

                            return (
                                <>
                                    {browseNotes.map((note, index, arr) => {
                                        const isLast = index === arr.length - 1;
                                        const showBountyCard = index === 3 || (index > 3 && (index - 3) % 16 === 0);
                                        const showUploadCard = index === 7 || (index > 7 && (index - 7) % 16 === 0);

                                        return (
                                            <React.Fragment key={note.id}>
                                                {isLast ? (
                                                    <div ref={lastNoteElementRef} style={{ minWidth: 0, width: '100%', display: 'flex' }}><NoteCard note={note} compact={true} priority={index < 4 && recommendedNotes.length === 0} /></div>
                                                ) : (
                                                    <NoteCard note={note} compact={true} priority={index < 4 && recommendedNotes.length === 0} />
                                                )}
                                                {showBountyCard && (
                                                    <CantFindNoteCard
                                                        key={`bounty-card-${note.id}`}
                                                        compact={true}
                                                        searchQuery={search}
                                                    />
                                                )}
                                                {showUploadCard && (
                                                    <SuggestUploadNoteCard
                                                        key={`upload-card-${note.id}`}
                                                        compact={true}
                                                    />
                                                )}
                                            </React.Fragment>
                                        );
                                    })}
                                    {browseNotes.length > 0 && browseNotes.length < 4 && (
                                        <CantFindNoteCard
                                            key="bounty-card-end"
                                            compact={true}
                                            searchQuery={search}
                                        />
                                    )}
                                    {browseNotes.length > 0 && browseNotes.length < 8 && (
                                        <SuggestUploadNoteCard
                                            key="upload-card-end"
                                            compact={true}
                                        />
                                    )}
                                    {loadingMore && (
                                        <div style={{ gridColumn: '1/-1', padding: '1.5rem', display: 'flex', justifyContent: 'center' }}>
                                            <div className="dot-pulse"></div>
                                        </div>
                                    )}
                                    {hasMore && !loadingMore && browseNotes.length > 0 && (
                                        <div style={{ gridColumn: '1/-1', padding: '1.25rem 1rem 0.5rem', display: 'flex', justifyContent: 'center' }}>
                                            <button
                                                type="button"
                                                onClick={() => loadMoreNotes()}
                                                className="btn-pill"
                                                style={{
                                                    background: '#ffffff',
                                                    color: 'var(--text-main)',
                                                    border: '1px solid rgba(15, 23, 42, 0.12)',
                                                    padding: '0.6rem 1.4rem',
                                                    fontSize: '0.8rem',
                                                    fontWeight: '700',
                                                    cursor: 'pointer',
                                                    boxShadow: '0 4px 12px rgba(15, 23, 42, 0.05)'
                                                }}
                                            >
                                                Load More Notes
                                            </button>
                                        </div>
                                    )}
                                    {!hasMore && browseNotes.length > 0 && (
                                        <div style={{ gridColumn: '1/-1', padding: '1.15rem 1rem 1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.85rem' }}>
                                            <span style={{ flex: 1, maxWidth: '80px', height: '1px', background: 'rgba(15, 23, 42, 0.08)' }} />
                                            <span style={{ color: '#94a3b8', fontSize: '0.75rem', fontWeight: '500', letterSpacing: '0.01em' }}>
                                                You've reached the end
                                            </span>
                                            <span style={{ flex: 1, maxWidth: '80px', height: '1px', background: 'rgba(15, 23, 42, 0.08)' }} />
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
            </div>

            <ReferralBanner />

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
                                { id: 'verified', label: 'Moderator Verified' },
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
