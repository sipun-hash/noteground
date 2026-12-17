import SEO from '../components/SEO';
import { SITE_SCHEMAS } from '../utils/seoSchemas';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { collection, query, orderBy, limit, onSnapshot, addDoc, serverTimestamp, getDocs, startAfter, where } from 'firebase/firestore';
import { db } from '../services/firebase';
import { Search as SearchIcon, ArrowLeft, Clock, X, TrendingUp, SlidersHorizontal, CheckCircle2, Coins, HelpCircle } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ConfirmModal } from '../components/Feedback';
import { NoteCardSkeleton } from '../components/Skeleton';
import NoteCard from '../components/NoteCard';
import CantFindNoteCard from '../components/CantFindNoteCard';
import SuggestUploadNoteCard from '../components/SuggestUploadNoteCard';
import RotatingPlaceholder from '../components/RotatingPlaceholder';
import { useDebounce } from '../hooks/useDebounce';
import { cacheService } from '../services/cacheService';
import { useNotesCache } from '../context/NotesContext';
import { matchesSearchQuery } from '../utils/pdfMetadata';


const DEFAULT_SUBJECTS = ['data structures', 'engineering math', 'physics', 'web development', 'machine learning', 'database', 'operating systems', 'networks', 'programming'];

const SearchPage = () => {
    
    const navigate = useNavigate();
    const { currentUser } = useAuth();
    const notesCache = useNotesCache();
    const [displayedNotes, setDisplayedNotes] = useState([]);
    const [lastDoc, setLastDoc] = useState(null);
    const [hasMore, setHasMore] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [suggestions, setSuggestions] = useState([]);
    const [suggestionPool, setSuggestionPool] = useState([]);
    const [searchParams, setSearchParams] = useSearchParams();
    const initialSearch = searchParams.get('q') || '';
    const [search, setSearch] = useState(initialSearch);
    const [filterOption, setFilterOption] = useState('newest');
    const [showFilter, setShowFilter] = useState(false);

    // Debounced values for performance
    const debouncedSearchUrl = useDebounce(search, 400);
    const debouncedSearchLog = useDebounce(search, 1400);
    const debouncedSearchSuggestions = useDebounce(search, 200);

    const [searchItems, setSearchItems] = useState([
        "Engineering Math",
        "Data Structures",
        "Physics Notes",
        "Lab Reports",
        "Reviewed Notes",
        "Subject or Title"
    ]);

    // Professional: Fetch top downloaded notes for rotating placeholder
    useEffect(() => {
        const q = query(collection(db, 'notes'), orderBy('downloadCount', 'desc'), limit(10));
        const unsub = onSnapshot(q, snap => {
            const top = snap.docs
                .map(d => d.data().title || d.data().subject)
                .filter(Boolean);
            if (top.length > 0) {
                setSearchItems(prev => {
                    const combined = [...new Set([...top, ...prev])];
                    return combined.slice(0, 10);
                });
            }
        }, err => console.warn("Failed to fetch search placeholder items:", err));
        return unsub;
    }, []);

    const [submittedSearch, setSubmittedSearch] = useState(initialSearch);
    const [recentSearches, setRecentSearches] = useState(() => {
        try {
            const saved = localStorage.getItem('recentSearches');
            return saved ? JSON.parse(saved) : [];
        } catch {
            return [];
        }
    });
    const [loading, setLoading] = useState(true);
    const [showClearConfirm, setShowClearConfirm] = useState(false);
    const [visibleCount, setVisibleCount] = useState(() => {
        const saved = sessionStorage.getItem('search_visibleCount');
        return saved ? parseInt(saved, 10) : 12;
    });
    const inputRef = useRef(null);
    const observer = useRef();

    useEffect(() => {
        sessionStorage.setItem('search_visibleCount', visibleCount.toString());
    }, [visibleCount]);

    const lastNoteElementRef = useCallback(node => {
        if (loading || loadingMore || !hasMore) return;
        if (observer.current) observer.current.disconnect();
        observer.current = new IntersectionObserver(entries => {
            if (entries[0].isIntersecting) {
                fetchSearchNotes(true);
            }
        });
        if (node) observer.current.observe(node);
    }, [loading, loadingMore, hasMore]);

    useEffect(() => {
        if (inputRef.current) {
            inputRef.current.focus();
        }
    }, []);

    // Sync URL with search query using debounce
    useEffect(() => {
        if (debouncedSearchUrl.trim()) {
            setSearchParams({ q: debouncedSearchUrl.trim() }, { replace: true });
        } else {
            setSearchParams({}, { replace: true });
        }
    }, [debouncedSearchUrl, setSearchParams]);

    // Log search telemetry with debounce
    useEffect(() => {
        if (!debouncedSearchLog.trim() || debouncedSearchLog.trim().length < 3) return;
        const logSearch = async () => {
            try {
                await addDoc(collection(db, 'searchLogs'), {
                    query: debouncedSearchLog.trim(),
                    timestamp: serverTimestamp(),
                    userEmail: currentUser?.email || 'Anonymous',
                    userId: currentUser?.uid || 'anonymous'
                });
            } catch (error) {
                console.error("Failed to log search", error);
            }
        };
        logSearch();
    }, [debouncedSearchLog, currentUser]);

    const fetchSearchNotes = async (isLoadMore = false) => {
        const term = search.trim();
        if (!term) {
            setDisplayedNotes([]);
            setLastDoc(null);
            setHasMore(false);
            setLoading(false);
            setLoadingMore(false);
            return;
        }

        const cacheKey = `search:${term.toLowerCase()}:${filterOption}`;

        if (isLoadMore) {
            setLoadingMore(true);
        } else {
            // Check cache for instant load
            const cached = cacheService.get(cacheKey);
            if (cached) {
                setDisplayedNotes(cached.notes);
                setLastDoc(cached.lastDoc);
                setHasMore(cached.hasMore);
                setLoading(false);
                return;
            }

            setLoading(true);
            setDisplayedNotes([]);
            setLastDoc(null);
            setHasMore(true);
        }

        try {
            const targetCount = !isLoadMore ? visibleCount : 12;
            let currentLastDoc = isLoadMore ? lastDoc : null;
            let currentHasMore = true;
            let accumulatedMatches = [];
            let iterations = 0;
            const batchSize = 30;
            const maxIterations = 3;

            while (accumulatedMatches.length < targetCount && currentHasMore && iterations < maxIterations) {
                iterations++;
                let q;

                if (filterOption === 'oldest') {
                    q = query(collection(db, 'notes'), orderBy('createdAt', 'asc'));
                } else if (filterOption === 'downloads') {
                    q = query(collection(db, 'notes'), orderBy('downloadCount', 'desc'));
                } else if (filterOption === 'rating') {
                    q = query(collection(db, 'notes'), orderBy('createdAt', 'desc'));
                } else if (filterOption === 'verified') {
                    q = query(collection(db, 'notes'), where('verified', '==', true));
                } else {
                    q = query(collection(db, 'notes'), orderBy('createdAt', 'desc'));
                }

                if (currentLastDoc) {
                    q = query(q, startAfter(currentLastDoc), limit(batchSize));
                } else {
                    q = query(q, limit(batchSize));
                }

                const snap = await getDocs(q);
                if (snap.empty) {
                    currentHasMore = false;
                    break;
                }

                const docs = snap.docs
                    .map(d => ({ id: d.id, ...d.data() }))
                    .filter(n => n.archived !== true);

                const queryStr = term.toLowerCase();
                const matches = docs.filter(n => matchesSearchQuery(n, queryStr));

                accumulatedMatches = [...accumulatedMatches, ...matches];
                currentLastDoc = snap.docs[snap.docs.length - 1];

                if (snap.docs.length < batchSize) {
                    currentHasMore = false;
                }
            }

            if (filterOption === 'rating') {
                accumulatedMatches.sort((a, b) => {
                    const aRatings = a.ratings ? Object.values(a.ratings) : [];
                    const aAvg = aRatings.length ? aRatings.reduce((sum, r) => sum + r, 0) / aRatings.length : 0;
                    const bRatings = b.ratings ? Object.values(b.ratings) : [];
                    const bAvg = bRatings.length ? bRatings.reduce((sum, r) => sum + r, 0) / bRatings.length : 0;
                    return bAvg - aAvg;
                });
            } else if (filterOption === 'verified') {
                accumulatedMatches.sort((a, b) => {
                    const tA = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
                    const tB = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
                    return tB - tA;
                });
            }

            setDisplayedNotes(prev => isLoadMore ? [...prev, ...accumulatedMatches] : accumulatedMatches);
            setLastDoc(currentLastDoc);
            setHasMore(currentHasMore);
            if (isLoadMore && accumulatedMatches.length > 0) {
                setVisibleCount(prev => prev + 12);
            }

            // Cache the initial search result
            if (!isLoadMore) {
                cacheService.set(cacheKey, {
                    notes: accumulatedMatches,
                    lastDoc: currentLastDoc,
                    hasMore: currentHasMore
                }, 3 * 60 * 1000);
            }

            // Index loaded notes into single-note cache for instant detail viewing
            if (notesCache?.setCachedNote) {
                accumulatedMatches.forEach(note => {
                    if (note?.id) notesCache.setCachedNote(note.id, note);
                });
            }
        } catch (err) {
            console.error("Search fetch failed:", err);
        } finally {
            setLoading(false);
            setLoadingMore(false);
        }
    };

    const isMounted = useRef(false);

    useEffect(() => {
        if (!isMounted.current) {
            isMounted.current = true;
            if (submittedSearch.trim()) {
                fetchSearchNotes(false);
            } else {
                setLoading(false);
            }
        } else {
            setVisibleCount(12);
            if (submittedSearch.trim()) {
                fetchSearchNotes(false);
            } else {
                setDisplayedNotes([]);
                setLastDoc(null);
                setHasMore(false);
            }
        }
    }, [submittedSearch, filterOption]);

    useEffect(() => {
        const fetchSuggestionPool = async () => {
            try {
                const q = query(
                    collection(db, 'notes'),
                    orderBy('createdAt', 'desc'),
                    limit(300)
                );
                const snap = await getDocs(q);
                const pool = snap.docs
                    .map(d => {
                        const data = d.data();
                        return {
                            id: d.id,
                            title: data.title || '',
                            subject: data.subject || '',
                            description: data.description || '',
                            headings: data.headings || [],
                            keywords: data.keywords || [],
                            searchIndexText: data.searchIndexText || '',
                            slug: data.slug || '',
                            archived: data.archived || false
                        };
                    })
                    .filter(n => n.archived !== true);
                setSuggestionPool(pool);
            } catch (err) {
                console.warn("Failed to fetch suggestions pool:", err);
            }
        };
        fetchSuggestionPool();
    }, []);

    useEffect(() => {
        if (!debouncedSearchSuggestions.trim() || debouncedSearchSuggestions.trim() === submittedSearch) {
            setSuggestions([]);
            return;
        }

        const queryStr = debouncedSearchSuggestions.trim().toLowerCase();
        const filteredSuggestions = suggestionPool.filter(n => matchesSearchQuery(n, queryStr));
        setSuggestions(filteredSuggestions.slice(0, 10));
    }, [debouncedSearchSuggestions, submittedSearch, suggestionPool]);

    const displaySubjects = DEFAULT_SUBJECTS;

    const saveRecentSearch = (term) => {
        if (!term.trim()) return;
        setRecentSearches(prev => {
            const updated = [term.trim(), ...prev.filter(t => t.toLowerCase() !== term.trim().toLowerCase())].slice(0, 5);
            localStorage.setItem('recentSearches', JSON.stringify(updated));
            return updated;
        });
    };

    const clearRecentSearches = () => {
        setRecentSearches([]);
        localStorage.removeItem('recentSearches');
    };

    const removeSingleSearch = (termToRem) => {
        setRecentSearches(prev => {
            const updated = prev.filter(t => t !== termToRem);
            localStorage.setItem('recentSearches', JSON.stringify(updated));
            return updated;
        });
    };

    const handleSearchSubmit = (e) => {
        if (e.key === 'Enter') {
            setSubmittedSearch(search.trim());
            saveRecentSearch(search.trim());
            if (inputRef.current) inputRef.current.blur();
        }
    };

    return (
        <div style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'white',
            zIndex: 9999,
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            fontFamily: "var(--font-main)"
        }}>
            <SEO
                title={submittedSearch.trim() ? `Search: ${submittedSearch.trim()}` : 'Search Notes – Find Academic PDFs'}
                description="Search thousands of free academic notes on Noteground by subject, title, or topic. Sort by newest, downloads, ratings, or moderator-reviewed uploads."
                canonicalPath="/search"
                noindex={Boolean(submittedSearch.trim() || searchParams.get('q')?.trim())}
                structuredData={[
                    ...SITE_SCHEMAS,
                    {
                        '@type': 'SearchResultsPage',
                        name: 'Search Notes – Find Academic PDFs | Noteground',
                        url: 'https://noteground.in/search'
                    }
                ]}
            />
            <style>{`
                .recent-container { display: flex; flex-direction: column; }
                .show-on-mobile { display: none !important; }
                @media (max-width: 768px) {
                    .show-on-mobile { display: flex !important; }
                    .hide-on-mobile { display: none !important; }
                }
                @media (min-width: 1024px) {
                    .recent-container { 
                        flex-direction: row !important; 
                        flex-wrap: wrap; 
                        gap: 0.8rem; 
                        padding: 0 1rem !important;
                    }
                    .recent-item {
                        padding: 0.5rem 1.1rem !important;
                        background: #fff !important;
                        border: 1px solid rgba(153, 166, 252, 0.25) !important;
                        border-radius: 50px !important;
                        width: auto !important;
                        box-shadow: 0 4px 12px rgba(0,0,0,0.03);
                        transition: all 0.2s;
                    }
                    .recent-item:hover {
                        border-color: var(--primary);
                        transform: translateY(-2px);
                    }
                    .recent-item .clock-icon { display: none !important; }
                    .recent-item .delete-btn { margin-left: 8px !important; opacity: 0.4; }
                    .recent-item .delete-btn:hover { opacity: 1; }
                    .recent-item-text { font-size: 0.75rem !important; color: var(--primary) !important; font-weight: 600 !important; }
                }
                .filter-chip {
                    white-space: nowrap;
                    padding: 0.4rem 0.9rem;
                    border-radius: 50px;
                    font-size: 0.75rem;
                    font-weight: 600;
                    cursor: pointer;
                    transition: all 0.2s;
                    display: inline-flex;
                    align-items: center;
                }
                .status-action-container {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    margin-bottom: 1.25rem;
                    padding: 0 0.2rem;
                }
                .status-action-right {
                    display: flex;
                    align-items: center;
                    gap: 1rem;
                }
            `}</style>
            <h1 style={{ position: 'absolute', width: 1, height: 1, padding: 0, margin: -1, overflow: 'hidden', clip: 'rect(0, 0, 0, 0)', whiteSpace: 'nowrap', border: 0 }}>Search Notes</h1>
            {/* Top Bar - Cool Theme */}
            <div style={{
                background: 'linear-gradient(to right, #e0e7ff, #eef2ff)',
                position: 'sticky',
                top: 0,
                zIndex: 20,
                borderBottom: '1px solid rgba(67, 89, 233, 0.15)',
                boxShadow: '0 4px 20px rgba(67, 89, 233, 0.08)'
            }}>
                <div style={{ display: 'flex', alignItems: 'center', padding: '0.75rem 1rem', gap: '0.75rem' }}>
                <motion.button
                    whileTap={{ scale: 0.9 }}
                    onClick={() => navigate(-1)}
                    style={{
                        background: 'transparent',
                        border: 'none',
                        color: 'var(--text-main)',
                        cursor: 'pointer',
                        padding: '4px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderRadius: '50%'
                    }}
                >
                    <ArrowLeft size={20} strokeWidth={2.5} />
                </motion.button>
                <div style={{ position: 'relative', flex: 1, display: 'flex', alignItems: 'center' }}>
                    <SearchIcon
                        size={18}
                        color="var(--text-muted)"
                        style={{
                        position: 'absolute',
                        left: '1rem',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        pointerEvents: 'none',
                            zIndex: 5,
                            opacity: 0.7
                        }}
                        />
                    {!search && <RotatingPlaceholder items={searchItems} active={!search} left="2.5rem" />}
                    <input
                        ref={inputRef}
                        type="text"
                        value={search}
                        onChange={e => {
                            setSearch(e.target.value);
                            setSubmittedSearch('');
                            setVisibleCount(12);
                        }}
                        onKeyDown={handleSearchSubmit}
                        className="soft-input"
                        style={{
                            paddingTop: '0.5rem',
                            paddingBottom: '0.5rem',
                            paddingLeft: '2.5rem',
                            paddingRight: search ? '3.5rem' : '1.5rem',
                            fontSize: '0.85rem',
                            width: '100%',
                            display: 'block',
                            background: '#fff',
                            border: '1px solid rgba(67, 89, 233, 0.3)',
                            borderRadius: '50px',
                            boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.02)'
                        }}
                    />
                    {search && (
                        <motion.button
                            initial={{ opacity: 0, scale: 0.8 }}
                            animate={{ opacity: 1, scale: 1 }}
                            whileTap={{ scale: 0.9 }}
                            exit={{ opacity: 0, scale: 0.8 }}
                            onClick={() => { setSearch(''); setSubmittedSearch(''); setVisibleCount(12); if (inputRef.current) inputRef.current.focus(); }}
                            style={{
                                position: 'absolute',
                                right: '0.8rem',
                                top: '15%',
                                transform: 'translateY(-50%)',
                                background: 'transparent',
                                border: 'none',
                                color: 'var(--text-muted)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                cursor: 'pointer',
                                padding: '4px',
                                borderRadius: '50%',
                                zIndex: 5,
                                height: '24px',
                                width: '24px'
                            }}
                        >
                            <X size={16} strokeWidth={2.5} />
                        </motion.button>
                    )}
                </div>
                </div>
            </div>

            <div style={{ paddingTop: '1rem' }}>
                {/* Discover More Section - Stays padded */}
                {!search.trim() && (
                    <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.3 }}
                        style={{ padding: '0 1rem 1.5rem' }}
                    >
                        <h3 style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '1rem' }}>
                            Discover More
                        </h3>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.8rem' }}>
                            {displaySubjects.map(sub => (
                                <button
                                    key={sub}
                                    onClick={() => {
                                        setSearch(sub);
                                        setSubmittedSearch(sub);
                                        saveRecentSearch(sub);
                                        setVisibleCount(12);
                                    }}
                                    style={{
                                        color: 'rgba(67, 89, 233, 1)',
                                        padding: '0.5rem 1rem',
                                        fontSize: '0.75rem',
                                        background: 'var(--white)',
                                        border: '1px solid rgba(153, 166, 252, 0.35)',
                                        borderRadius: '18px',
                                        fontWeight: '500',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '0.4rem',
                                        cursor: 'pointer'
                                    }}
                                >
                                    <TrendingUp size={14} />
                                    {sub}
                                </button>
                            ))}
                        </div>
                    </motion.div>
                )}

                {/* Search History Section - Full width rows */}
                {!search.trim() && recentSearches.length > 0 && (
                    <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.3, delay: 0.1 }}
                        style={{ paddingBottom: '2rem' }}
                    >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', padding: '0 1rem' }}>
                            <h3 style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                                Recent Searches
                            </h3>
                            <button
                                onClick={() => setShowClearConfirm(true)}
                                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '0.7rem', fontWeight: '600', cursor: 'pointer', padding: '0.5rem' }}
                            >
                                CLEAR
                            </button>
                        </div>

                        <div className="recent-container">
                            {recentSearches.map((term, index) => (
                                <div
                                    key={index}
                                    className="recent-item"
                                    style={{
                                        padding: '1rem',
                                        borderBottom: index < recentSearches.length - 1 ? '1px solid rgba(0,0,0,0.05)' : 'none',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                    }}
                                >
                                    <div
                                        onClick={() => {
                                            setSearch(term);
                                            setSubmittedSearch(term);
                                            saveRecentSearch(term);
                                            setVisibleCount(12);
                                        }}
                                        style={{ display: 'flex', alignItems: 'center', gap: '1rem', flex: 1, cursor: 'pointer' }}
                                    >
                                        <Clock size={16} className="clock-icon" color="var(--text-muted)" />
                                        <span className="recent-item-text" style={{ fontSize: '0.8rem', color: 'var(--text-main)', fontWeight: '500' }}>{term}</span>
                                    </div>
                                    <button
                                        className="delete-btn"
                                        onClick={(e) => { e.stopPropagation(); removeSingleSearch(term); }}
                                        style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '0.2rem', display: 'flex' }}
                                    >
                                        <X size={14} />
                                    </button>
                                </div>
                            ))}
                        </div>
                    </motion.div>
                )}
            </div>

            {/* Typing Suggestions */}
            {search.trim() && search.trim() !== submittedSearch && (
                <div style={{ flex: 1 }}>
                    {suggestions.length > 0 ? (
                        <div style={{ display: 'flex', flexDirection: 'column', border: 'none' }}>
                            {suggestions.slice(0, 15).map((note, index) => (
                                <Link
                                    key={note.id}
                                    to={note.slug ? `/notes/${note.slug}` : `/note/${note.id}`}
                                    style={{
                                        padding: '1rem',
                                        borderBottom: index < Math.min(suggestions.length, 15) - 1 ? '1px solid rgba(0,0,0,0.05)' : 'none',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        cursor: 'pointer',
                                        textDecoration: 'none',
                                        color: 'inherit'
                                    }}
                                >
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                                        <SearchIcon size={16} color="var(--text-muted)" />
                                        <span style={{ fontSize: '0.8rem', color: 'var(--text-main)', fontWeight: '600' }}>{note.title}</span>
                                    </div>
                                    {note.subject && (
                                        <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginLeft: '2rem', marginTop: '0.2rem', fontWeight: '500' }}>
                                            in <span style={{ color: 'var(--primary-accent)' }}>{note.subject}</span>
                                        </span>
                                    )}
                                </Link>
                            ))}
                        </div>
                    ) : (
                        <motion.div 
                            initial={{ opacity: 0, scale: 0.95 }} 
                            animate={{ opacity: 1, scale: 1 }} 
                            whileHover={{ 
                                y: -3, 
                                boxShadow: 'inset 5px 5px 12px rgba(124, 58, 237, 0.2), inset -5px -5px 12px rgba(255, 255, 255, 0.95), 0 10px 25px rgba(124, 58, 237, 0.08)',
                                borderColor: 'rgba(124, 58, 237, 0.35)'
                            }}
                            onClick={() => navigate('/bounties', { state: { prefilledTitle: search } })}
                            style={{ 
                                padding: '0.65rem',
                                maxWidth: '440px',
                                margin: '1.5rem auto',
                                background: '#f3e8ff', 
                                border: '1.5px solid rgba(124, 58, 237, 0.18)',
                                borderRadius: '24px',
                                boxShadow: 'inset 5px 5px 12px rgba(124, 58, 237, 0.15), inset -5px -5px 12px rgba(255, 255, 255, 0.9)',
                                cursor: 'pointer',
                                transition: 'border-color 0.25s ease, box-shadow 0.25s ease'
                            }}
                        >
                            <div style={{
                                background: '#ffffff',
                                border: '1px solid rgba(124, 58, 237, 0.1)',
                                borderRadius: '18px',
                                padding: '2rem 1.25rem',
                                boxShadow: '0 8px 20px rgba(124, 58, 237, 0.06), 0 2px 4px rgba(0, 0, 0, 0.02)',
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                position: 'relative'
                            }}>
                                {/* Micro badge */}
                                <div style={{
                                    background: 'linear-gradient(135deg, #a855f7 0%, #7c3aed 100%)',
                                    color: '#ffffff',
                                    fontSize: '0.55rem',
                                    fontWeight: '900',
                                    padding: '2px 8px',
                                    borderRadius: '50px',
                                    textTransform: 'uppercase',
                                    letterSpacing: '0.8px',
                                    marginBottom: '1rem',
                                    boxShadow: '0 2px 6px rgba(124, 58, 237, 0.15)'
                                }}>
                                    Note Bounty
                                </div>

                                <div style={{ 
                                    width: '48px', 
                                    height: '48px', 
                                    borderRadius: '12px', 
                                    display: 'flex', 
                                    alignItems: 'center', 
                                    justifyContent: 'center', 
                                    margin: '0 auto 0.85rem', 
                                    background: 'var(--bg-main)',
                                    boxShadow: 'var(--shadow-inset)',
                                    border: '1px solid rgba(0,0,0,0.02)',
                                    color: '#7c3aed'
                                }}>
                                    <Coins size={22} />
                                </div>

                                <h3 style={{ fontWeight: '900', fontSize: '0.95rem', color: 'var(--text-main)', margin: '0 0 0.4rem 0', letterSpacing: '-0.2px' }}>
                                    Can't find "{search}"?
                                </h3>
                                
                                <p style={{ color: 'var(--text-muted)', fontSize: '0.74rem', fontWeight: '600', lineHeight: '1.45', margin: '0 0 1.25rem 0', maxWidth: '300px' }}>
                                    Request this note from your classmates on the Bounties Board, and reward them with credits!
                                </p>

                                <div
                                    style={{
                                        background: 'linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%)',
                                        border: 'none',
                                        borderRadius: '50px',
                                        color: '#ffffff',
                                        padding: '0.65rem 1.5rem',
                                        fontWeight: '850',
                                        fontSize: '0.78rem',
                                        transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
                                        boxShadow: '0 4px 12px rgba(124, 58, 237, 0.25)',
                                        textAlign: 'center'
                                    }}
                                >
                                    Request Note (+ Stake Bounty)
                                </div>
                            </div>
                        </motion.div>
                    )}
                </div>
            )}

            {/* Final Search Results (Cards) */}
            {search.trim() && search.trim() === submittedSearch && (
                <div style={{ padding: '0.5rem 1rem 1rem', flex: 1 }}>
                    {/* Status & Statistics Bar */}
                    {!loading && displayedNotes.length > 0 && (
                        <div className="status-action-container">
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                    <div style={{ width: '4px', height: '14px', background: 'var(--primary)', borderRadius: '4px' }}></div>
                                    <h2 style={{ fontSize: '0.9rem', fontWeight: '800', color: 'var(--text-main)', margin: 0, lineHeight: 1.2, letterSpacing: '-0.2px' }}>
                                        {displayedNotes.length} {displayedNotes.length === 1 ? 'Result' : 'Results'}
                                    </h2>
                                </div>
                                <p style={{ fontSize: '0.7rem', color: 'var(--text-muted)', margin: 0, fontWeight: '500', paddingLeft: '0.6rem' }}>
                                    for <span style={{ color: 'var(--text-main)', fontWeight: '700' }}>"{submittedSearch}"</span>
                                </p>
                            </div>
                            
                            <div className="status-action-right">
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
                                            onClick={() => { setFilterOption(opt.id); }}
                                            className="filter-chip"
                                            style={{
                                                border: filterOption === opt.id ? '1px solid var(--primary)' : '1px solid rgba(0,0,0,0.1)',
                                                background: filterOption === opt.id ? 'rgba(67, 89, 233, 0.05)' : '#fff',
                                                color: filterOption === opt.id ? 'var(--primary)' : 'var(--text-main)',
                                            }}
                                        >
                                            {opt.id === 'verified' && <CheckCircle2 size={12} style={{ marginRight: '4px', alignSelf: 'center' }} />}
                                            {opt.label}
                                        </button>
                                    ))}
                                </div>
     
                                <div style={{ display: 'flex', alignItems: 'center', background: 'var(--white)', border: '1px solid rgba(0,0,0,0.06)', borderRadius: '50px', padding: '0.1rem 0.2rem', boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
                                    <button 
                                        onClick={() => { setSearch(''); setSubmittedSearch(''); setVisibleCount(12); if (inputRef.current) inputRef.current.focus(); }}
                                        style={{ background: 'transparent', border: 'none', color: '#6b7280', fontSize: '0.75rem', fontWeight: '700', cursor: 'pointer', letterSpacing: '0.3px', padding: '0.4rem 0.6rem' }}
                                    >
                                        Clear All
                                    </button>
                                    
                                    <div className="show-on-mobile" style={{ display: 'none', alignItems: 'center' }}>
                                        <div style={{ width: '1px', height: '14px', background: 'rgba(0,0,0,0.1)', margin: '0 0.1rem' }}></div>
                                        <button onClick={() => setShowFilter(true)} style={{ 
                                            background: 'transparent', border: 'none', 
                                            padding: '0.4rem 0.6rem',
                                            alignItems: 'center', justifyContent: 'center', gap: '0.3rem', 
                                            fontSize: '0.75rem', fontWeight: '700',
                                            color: 'var(--text-main)', display: 'flex'
                                        }}>
                                            <SlidersHorizontal size={14} strokeWidth={2.5} /> Filter
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                    <AnimatePresence>
                        {loading ? (
                            <div className="notes-grid" style={{ padding: 0 }}>
                                {[...Array(6)].map((_, i) => (
                                    <NoteCardSkeleton key={i} compact={true} />
                                ))}
                            </div>
                        ) : displayedNotes.length > 0 ? (
                            <motion.div
                                initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                                className="notes-grid" style={{ padding: 0 }}
                            >
                                {displayedNotes.map((note, index, arr) => {
                                    const isLast = index === displayedNotes.length - 1;
                                    const showBountyCard = index === 3 || (index > 3 && (index - 3) % 16 === 0);
                                    const showUploadCard = index === 7 || (index > 7 && (index - 7) % 16 === 0);

                                    return (
                                        <React.Fragment key={note.id}>
                                            {isLast ? (
                                                <div ref={lastNoteElementRef} style={{ minWidth: 0, width: '100%', display: 'flex' }}><NoteCard note={note} compact={true} /></div>
                                            ) : (
                                                <NoteCard note={note} compact={true} />
                                            )}
                                            {showBountyCard && (
                                                <CantFindNoteCard
                                                    key={`bounty-card-${note.id}`}
                                                    compact={true}
                                                    searchQuery={submittedSearch || search}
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
                                {displayedNotes.length > 0 && displayedNotes.length < 4 && (
                                    <CantFindNoteCard
                                        key="bounty-card-end"
                                        compact={true}
                                        searchQuery={submittedSearch || search}
                                    />
                                )}
                                {displayedNotes.length > 0 && displayedNotes.length < 8 && (
                                    <SuggestUploadNoteCard
                                        key="upload-card-end"
                                        compact={true}
                                    />
                                )}
                                {/* Visual indicator for loading more if needed */}
                                {loadingMore && (
                                    <div style={{ gridColumn: '1/-1', padding: '2rem 1rem 4rem', display: 'flex', justifyContent: 'center' }}>
                                        <div className="dot-pulse"></div>
                                    </div>
                                )}
                                {/* End of results indicator */}
                                {!hasMore && displayedNotes.length > 0 && (
                                    <div style={{ gridColumn: '1/-1', padding: '3rem 1rem 5rem', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                                        <div style={{ width: '40px', height: '4px', background: 'rgba(0,0,0,0.06)', borderRadius: '10px', marginBottom: '1rem' }}></div>
                                        <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', fontWeight: '600', letterSpacing: '0.5px' }}>You've reached the end</p>
                                    </div>
                                )}
                            </motion.div>
                        ) : (
                            <motion.div 
                                initial={{ opacity: 0, scale: 0.95 }} 
                                animate={{ opacity: 1, scale: 1 }} 
                                whileHover={{ 
                                    y: -3, 
                                    boxShadow: 'inset 5px 5px 12px rgba(124, 58, 237, 0.2), inset -5px -5px 12px rgba(255, 255, 255, 0.95), 0 12px 28px rgba(124, 58, 237, 0.08)',
                                    borderColor: 'rgba(124, 58, 237, 0.35)'
                                }}
                                onClick={() => navigate('/bounties', { state: { prefilledTitle: submittedSearch || search } })}
                                style={{ 
                                    padding: '0.75rem',
                                    maxWidth: '480px',
                                    margin: '2.5rem auto',
                                    background: '#f3e8ff', 
                                    border: '1.5px solid rgba(124, 58, 237, 0.18)',
                                    borderRadius: '24px',
                                    boxShadow: 'inset 5px 5px 12px rgba(124, 58, 237, 0.15), inset -5px -5px 12px rgba(255, 255, 255, 0.9)',
                                    cursor: 'pointer',
                                    transition: 'border-color 0.25s ease, box-shadow 0.25s ease'
                                }}
                            >
                                <div style={{
                                    background: '#ffffff',
                                    border: '1px solid rgba(124, 58, 237, 0.1)',
                                    borderRadius: '18px',
                                    padding: '2.5rem 1.75rem',
                                    boxShadow: '0 8px 20px rgba(124, 58, 237, 0.06), 0 2px 4px rgba(0, 0, 0, 0.02)',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    alignItems: 'center',
                                    position: 'relative'
                                }}>
                                    {/* Micro badge */}
                                    <div style={{
                                        background: 'linear-gradient(135deg, #a855f7 0%, #7c3aed 100%)',
                                        color: '#ffffff',
                                        fontSize: '0.6rem',
                                        fontWeight: '950',
                                        padding: '3px 10px',
                                        borderRadius: '50px',
                                        textTransform: 'uppercase',
                                        letterSpacing: '1px',
                                        marginBottom: '1.25rem',
                                        boxShadow: '0 2px 8px rgba(124, 58, 237, 0.2)'
                                    }}>
                                        Note Bounty
                                    </div>

                                    <div style={{ 
                                        width: '56px', 
                                        height: '56px', 
                                        borderRadius: '14px', 
                                        display: 'flex', 
                                        alignItems: 'center', 
                                        justifyContent: 'center', 
                                        margin: '0 auto 1.15rem', 
                                        background: 'var(--bg-main)',
                                        boxShadow: 'var(--shadow-inset)',
                                        border: '1px solid rgba(0,0,0,0.03)',
                                        color: '#7c3aed'
                                    }}>
                                        <Coins size={26} />
                                    </div>

                                    <h2 style={{ fontWeight: '900', fontSize: '1.05rem', color: 'var(--text-main)', margin: '0 0 0.5rem 0', letterSpacing: '-0.3px' }}>
                                        Can't find "{submittedSearch || search}"?
                                    </h2>
                                    
                                    <p style={{ color: 'var(--text-muted)', fontSize: '0.78rem', fontWeight: '600', lineHeight: '1.5', margin: '0 0 1.5rem 0', maxWidth: '320px' }}>
                                        Request this study note from your classmates on the Bounties Board, and reward them with credits!
                                    </p>

                                    <div
                                        style={{
                                            background: 'linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%)',
                                            border: 'none',
                                            borderRadius: '50px',
                                            color: '#ffffff',
                                            padding: '0.65rem 1.5rem',
                                            fontWeight: '850',
                                            fontSize: '0.78rem',
                                            transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
                                            boxShadow: '0 4px 12px rgba(124, 58, 237, 0.25)',
                                            textAlign: 'center'
                                        }}
                                    >
                                        Request Note (+ Stake Bounty)
                                    </div>
                                </div>
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>
            )}

            {/* Only show ReferralBanner removed as requested */}

            <ConfirmModal
                isOpen={showClearConfirm}
                title="Clear History?"
                message="Are you sure you want to delete all your recent searches?"
                confirmText="Clear All"
                onConfirm={() => {
                    clearRecentSearches();
                    setShowClearConfirm(false);
                }}
                onCancel={() => setShowClearConfirm(false)}
                type="warning"
            />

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
        </div>
    );
};

export default SearchPage;
