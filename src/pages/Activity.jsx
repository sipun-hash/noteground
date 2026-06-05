import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { db } from '../services/firebase';
import { collection, query, where, getDocs, onSnapshot } from 'firebase/firestore';
import { motion, AnimatePresence } from 'framer-motion';
import {
    TrendingUp, Eye, Download, Star,
    BarChart3, Users, Award, BookOpen, ExternalLink,
    ShieldCheck, Info, Sparkles, ChevronRight, ChevronLeft, Calendar as CalendarIcon,
    History, Zap, Flame, Rocket, Search, X, SlidersHorizontal, ArrowUpDown, ArrowLeft
} from 'lucide-react';
import { UniqueLoader } from '../components/Feedback';

const Activity = () => {
    const { currentUser, userProfile } = useAuth();
    const navigate = useNavigate();
    const [loading, setLoading] = useState(true);
    const [noteAnalytics, setNoteAnalytics] = useState([]);
    const [uploadDates, setUploadDates] = useState({});
    const [currentMonth, setCurrentMonth] = useState(new Date());
    const [searchQuery, setSearchQuery] = useState('');
    const [activeFilter, setActiveFilter] = useState('All');
    const [sortBy, setSortBy] = useState('downloads');
    const [showSortMenu, setShowSortMenu] = useState(false);
    const sortMenuRef = useRef(null);
    const [globalStats, setGlobalStats] = useState({
        totalViews: 0,
        totalDownloads: 0,
        avgRating: 0,
        impactScore: 0
    });
    const [selectedNotes, setSelectedNotes] = useState(null);

    useEffect(() => {
        const fetchNotePerformance = async () => {
            if (!currentUser) return;
            setLoading(true);
            try {
                const q = query(
                    collection(db, 'notes'),
                    where('uploadedBy', '==', currentUser.uid)
                );
                const snap = await getDocs(q);

                let totalV = 0;
                let totalD = 0;
                let totalR = 0;
                let ratedNotes = 0;
                const datesMap = {};

                const analytics = snap.docs.map(doc => {
                    const data = doc.data();
                    const views = data.viewCount || 0;
                    const downloads = data.downloadCount || 0;

                    if (data.createdAt) {
                        const dStr = data.createdAt.toDate().toDateString();
                        if (!datesMap[dStr]) datesMap[dStr] = [];
                        datesMap[dStr].push({ 
                            id: doc.id, 
                            title: data.title, 
                            subject: data.subject,
                            views: data.viewCount || 0,
                            downloads: data.downloadCount || 0
                        });
                    }

                    const ratings = data.ratings || {};
                    const ratingValues = Object.values(ratings);
                    const avg = ratingValues.length
                        ? (ratingValues.reduce((a, b) => a + b, 0) / ratingValues.length)
                        : 0;

                    totalV += views;
                    totalD += downloads;
                    if (avg > 0) {
                        totalR += avg;
                        ratedNotes++;
                    }

                    let level = 'Emerging';
                    let levelIcon = BookOpen;
                    let levelColor = 'var(--text-muted)';
                    if (downloads > 10) { level = 'Rising'; levelIcon = TrendingUp; levelColor = '#10b981'; }
                    if (downloads > 50) { level = 'Elite'; levelIcon = Award; levelColor = '#6366f1'; }
                    if (downloads > 100) { level = 'Iconic'; levelIcon = Flame; levelColor = '#f59e0b'; }

                    return {
                        id: doc.id,
                        title: data.title,
                        subject: data.subject,
                        views,
                        downloads,
                        avgRating: avg.toFixed(1),
                        ratingCount: ratingValues.length,
                        level, levelIcon, levelColor
                    };
                });

                analytics.sort((a, b) => (b.downloads + b.views) - (a.downloads + a.views));

                setNoteAnalytics(analytics);
                setUploadDates(datesMap);
                setGlobalStats({
                    totalViews: totalV,
                    totalDownloads: totalD,
                    avgRating: ratedNotes > 0 ? (totalR / ratedNotes).toFixed(1) : '0.0',
                    impactScore: totalD
                });

            } catch (error) {
                console.error("Error fetching performance data:", error);
            } finally {
                setLoading(false);
            }
        };

        fetchNotePerformance();
    }, [currentUser]);

    // Real-time listener — updates stats live as views/downloads happen
    useEffect(() => {
        if (!currentUser) return;
        const q = query(collection(db, 'notes'), where('uploadedBy', '==', currentUser.uid));
        const unsub = onSnapshot(q, (snap) => {
            let totalV = 0, totalD = 0, totalR = 0, ratedNotes = 0;
            const datesMap = {};
            const analytics = snap.docs.map(docSnap => {
                const data = docSnap.data();
                const views = data.viewCount || 0;
                const downloads = data.downloadCount || 0;
                if (data.createdAt) {
                    const dStr = data.createdAt.toDate().toDateString();
                    if (!datesMap[dStr]) datesMap[dStr] = [];
                    datesMap[dStr].push({ id: docSnap.id, title: data.title, subject: data.subject, views, downloads });
                }
                const ratings = data.ratings || {};
                const ratingValues = Object.values(ratings);
                const avg = ratingValues.length ? ratingValues.reduce((a, b) => a + b, 0) / ratingValues.length : 0;
                totalV += views; totalD += downloads;
                if (avg > 0) { totalR += avg; ratedNotes++; }
                let level = 'Emerging', levelIcon = BookOpen, levelColor = 'var(--text-muted)';
                if (downloads > 10)  { level = 'Rising';  levelIcon = TrendingUp; levelColor = '#10b981'; }
                if (downloads > 50)  { level = 'Elite';   levelIcon = Award;      levelColor = '#6366f1'; }
                if (downloads > 100) { level = 'Iconic';  levelIcon = Flame;      levelColor = '#f59e0b'; }
                return { id: docSnap.id, title: data.title, subject: data.subject, views, downloads, avgRating: avg.toFixed(1), ratingCount: ratingValues.length, level, levelIcon, levelColor };
            });
            analytics.sort((a, b) => (b.downloads + b.views) - (a.downloads + a.views));
            setNoteAnalytics(analytics);
            setUploadDates(datesMap);
            setGlobalStats({ totalViews: totalV, totalDownloads: totalD, avgRating: ratedNotes > 0 ? (totalR / ratedNotes).toFixed(1) : '0.0', impactScore: totalD });
        }, err => console.error('Realtime listener error:', err));
        return () => unsub();
    }, [currentUser]);

    // Close sort menu on outside click
    useEffect(() => {
        const handler = (e) => {
            if (sortMenuRef.current && !sortMenuRef.current.contains(e.target)) {
                setShowSortMenu(false);
            }
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    const daysInMonth = (year, month) => new Date(year, month + 1, 0).getDate();
    const startDayOfMonth = (year, month) => new Date(year, month, 1).getDay();

    const calendarGrid = useMemo(() => {
        const year = currentMonth.getFullYear();
        const month = currentMonth.getMonth();
        const days = daysInMonth(year, month);
        const start = startDayOfMonth(year, month);

        const grid = [];
        for (let i = 0; i < start; i++) grid.push(null);
        for (let i = 1; i <= days; i++) {
            grid.push(new Date(year, month, i));
        }
        return grid;
    }, [currentMonth]);

    const LEVEL_FILTERS = [
        { key: 'All',      label: 'All Notes',  desc: 'Show everything',          range: '',               Icon: BarChart3,  color: '#6b7280',  bg: '#f3f4f6' },
        { key: 'Emerging', label: 'Emerging',   desc: 'Just getting started',     range: '< 10 downloads', Icon: BookOpen,   color: '#6b7280',  bg: '#f3f4f6' },
        { key: 'Rising',   label: 'Rising',     desc: 'Gaining momentum',         range: '10+ downloads',  Icon: TrendingUp, color: '#10b981',  bg: '#d1fae5' },
        { key: 'Elite',    label: 'Elite',      desc: 'Top performing notes',     range: '50+ downloads',  Icon: Award,      color: '#6366f1',  bg: '#ede9fe' },
        { key: 'Iconic',   label: 'Iconic',     desc: 'Community favourites',     range: '100+ downloads', Icon: Flame,      color: '#f59e0b',  bg: '#fef3c7' },
    ];
    const SORT_OPTIONS = [
        { key: 'downloads', label: 'Downloads', Icon: Download },
        { key: 'views',     label: 'Views',     Icon: Eye      },
        { key: 'rating',    label: 'Rating',    Icon: Star     },
    ];

    const filteredNotes = useMemo(() => {
        let result = [...noteAnalytics];
        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase();
            result = result.filter(
                n => n.title.toLowerCase().includes(q) || (n.subject && n.subject.toLowerCase().includes(q))
            );
        }
        if (activeFilter !== 'All') {
            result = result.filter(n => n.level === activeFilter);
        }
        result.sort((a, b) => {
            if (sortBy === 'downloads') return b.downloads - a.downloads;
            if (sortBy === 'views')     return b.views - a.views;
            if (sortBy === 'rating')    return parseFloat(b.avgRating) - parseFloat(a.avgRating);
            return 0;
        });
        return result;
    }, [noteAnalytics, searchQuery, activeFilter, sortBy]);

    const changeMonth = (offset) => {
        setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + offset, 1));
    };

    const notesThisMonth = useMemo(() => {
        let count = 0;
        Object.entries(uploadDates).forEach(([dateStr, notes]) => {
            const date = new Date(dateStr);
            if (date.getMonth() === currentMonth.getMonth() && date.getFullYear() === currentMonth.getFullYear()) {
                count += notes.length;
            }
        });
        return count;
    }, [uploadDates, currentMonth]);

    if (loading) return <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><UniqueLoader label="Refining your hub..." /></div>;

    return (
        <div style={{ maxWidth: '1280px', margin: '0 auto', padding: '1rem 1rem 5rem', fontFamily: "'Outfit', sans-serif" }}>
            <style>{`
                @keyframes pulse-ring {
                    0% { transform: scale(0.9); opacity: 0.3; }
                    50% { transform: scale(1.3); opacity: 0.1; }
                    100% { transform: scale(0.9); opacity: 0.3; }
                }
                .modal-note-list::-webkit-scrollbar {
                    width: 3px;
                }
                .modal-note-list::-webkit-scrollbar-track {
                    background: rgba(0, 0, 0, 0.02);
                    border-radius: 10px;
                }
                .modal-note-list::-webkit-scrollbar-thumb {
                    background: rgba(99, 102, 241, 0.25);
                    border-radius: 0px;
                    transition: all 0.2s ease;
                }
                .modal-note-list::-webkit-scrollbar-thumb:hover {
                    background: rgba(99, 102, 241, 0.45);
                }
                .activity-layout { display: flex; flex-direction: column; gap: 1.5rem; }
                .notes-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 0.75rem; }
                @media (min-width: 640px) {
                    .notes-grid { grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 1rem; }
                }
                .perf-card {
                    background: #fff;
                    border-radius: 20px;
                    padding: 0.9rem;
                    box-shadow: var(--shadow-dark), var(--shadow-light);
                    transition: all 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275);
                    border: 1px solid rgba(0,0,0,0.01);
                    position: relative;
                    overflow: hidden;
                }
                .perf-card:hover {
                    transform: translateY(-4px);
                    box-shadow: 0 15px 35px rgba(0,0,0,0.08);
                }
                .stat-box {
                    background: var(--bg-main);
                    padding: 0.38rem 0.2rem;
                    border-radius: 12px;
                    text-align: center;
                    border: 1px solid rgba(0,0,0,0.02);
                    box-shadow: var(--shadow-inset);
                }
                .calendar-circle {
                    width: 32px;
                    height: 32px;
                    border-radius: 50%;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    font-size: 0.7rem;
                    font-weight: 950;
                    transition: all 0.3s ease;
                    position: relative;
                    box-shadow: var(--shadow-dark), var(--shadow-light);
                    background: var(--bg-main);
                    border: 1px solid rgba(255,255,255,0.8);
                }
                .cal-header { display: flex; align-items: center; justify-content: space-between; gap: 1rem; margin-bottom: 2rem; width: 100%; }
                .cal-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 10px; justify-items: center; max-width: 100%; margin: 0 auto; }
                .cal-consistency { margin-top: 2.5rem; padding: 1.25rem; background: var(--bg-main); border-radius: 22px; box-shadow: var(--shadow-inset); max-width: 100%; margin: 0 auto; }
                .cal-consistency-header { display: flex; justify-content: center; align-items: center; gap: 12px; margin-bottom: 0.75rem; }

                .perf-filter-container {
                    display: flex;
                    align-items: center;
                    gap: 0.5rem;
                    width: 100%;
                }
                .perf-filter-scroll {
                    display: flex;
                    gap: 0.5rem;
                    overflow-x: auto;
                    flex: 1;
                    padding: 4px 2px;
                    scrollbar-width: none; /* Firefox */
                    -ms-overflow-style: none;  /* IE and Edge */
                    -webkit-overflow-scrolling: touch;
                }
                .perf-filter-scroll::-webkit-scrollbar {
                    display: none; /* Chrome, Safari, Opera */
                }

                .perf-filter-chip {
                    display: inline-flex;
                    align-items: center;
                    gap: 6px;
                    padding: 5px 14px 5px 8px;
                    border-radius: 50px;
                    font-size: 0.65rem;
                    font-weight: 850;
                    cursor: pointer;
                    font-family: 'Outfit', sans-serif;
                    text-transform: uppercase;
                    letter-spacing: 0.5px;
                    transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
                    background: #fff;
                    border: 1.5px solid rgba(0,0,0,0.04);
                    color: var(--text-muted);
                    box-shadow: var(--shadow-dark), var(--shadow-light);
                    flex-shrink: 0;
                }
                .perf-filter-chip:hover {
                    transform: translateY(-2px);
                    box-shadow: 0 6px 15px rgba(0,0,0,0.06);
                    border-color: rgba(0,0,0,0.1);
                    color: var(--text-main);
                }
                .perf-filter-chip:active {
                    transform: translateY(0);
                }

                .perf-sort-btn {
                    display: inline-flex;
                    align-items: center;
                    gap: 6px;
                    padding: 6px 14px;
                    border-radius: 50px;
                    border: 1.5px solid rgba(0,0,0,0.04);
                    background: #fff;
                    cursor: pointer;
                    font-family: 'Outfit', sans-serif;
                    font-size: 0.65rem;
                    font-weight: 850;
                    color: var(--text-muted);
                    box-shadow: var(--shadow-dark), var(--shadow-light);
                    transition: all 0.25s ease;
                    text-transform: uppercase;
                    letter-spacing: 0.5px;
                    flex-shrink: 0;
                }
                .perf-sort-btn:hover {
                    transform: translateY(-2px);
                    box-shadow: 0 6px 15px rgba(0,0,0,0.06);
                    border-color: rgba(0,0,0,0.1);
                    color: var(--text-main);
                }
                @media (min-width: 1024px) {
                    .activity-layout { grid-template-columns: 1fr 380px; display: grid; align-items: start; gap: 2rem; }
                    .activity-layout > div:first-child { grid-column: 2; }
                    .activity-layout > div:last-child { grid-column: 1; grid-row: 1; }
                    .sticky-sidebar { position: sticky; top: 1.5rem; }
                    .cal-header { align-items: center; }
                    .cal-grid { margin: 0; }
                    .cal-consistency { margin-left: 0; }
                    .cal-consistency-header { justify-content: flex-start; }
                }
            `}</style>

            {/* Compact Header Bar */}
            <div style={{ display: 'flex', marginBottom: '2rem' }}>
                <motion.div
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    style={{
                        width: '100%', maxWidth: '640px',
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        padding: '1rem 1.75rem', borderRadius: '50px',
                        background: 'linear-gradient(135deg, #000 0%, #222 100%)',
                        color: 'white', boxShadow: '0 15px 35px rgba(0,0,0,0.2)',
                        border: '1px solid rgba(255,255,255,0.08)'
                    }}
                >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>

                        <div>
                            <h1 style={{ fontSize: '1.2rem', fontWeight: '950', margin: 0 }}>Performance Hub</h1>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <Sparkles size={12} color="#10b981" />
                                <p style={{ fontSize: '0.6rem', color: '#10b981', fontWeight: '900', textTransform: 'uppercase' }}>{globalStats.impactScore} Students Helped</p>
                            </div>
                        </div>
                    </div>

                    <div style={{ display: 'flex', gap: '1.5rem', alignItems: 'center' }}>
                        <div style={{ textAlign: 'right' }}>
                            <div style={{ fontSize: '1.1rem', fontWeight: '950', lineHeight: 1 }}>{globalStats.totalViews}</div>
                            <div style={{ fontSize: '0.5rem', fontWeight: '800', color: 'rgba(255,255,255,0.4)', textTransform: 'uppercase' }}>Total Views</div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                            <div style={{ fontSize: '1.1rem', fontWeight: '950', color: '#f59e0b', lineHeight: 1 }}>{globalStats.avgRating}</div>
                            <div style={{ fontSize: '0.5rem', fontWeight: '800', color: 'rgba(255,255,255,0.4)', textTransform: 'uppercase' }}>Rating</div>
                        </div>
                    </div>
                </motion.div>
            </div>

            <div className="activity-layout">
                {/* COLUMN 2: CALENDAR (TOP ON MOBILE / RIGHT ON DESKTOP) */}
                <div className="sticky-sidebar">
                    <div style={{
                        background: 'white', borderRadius: '35px', padding: '2rem',
                        boxShadow: 'var(--shadow-dark), var(--shadow-light)',
                        border: '1px solid rgba(0,0,0,0.01)'
                    }}>
                        <div className="cal-header">
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                <div style={{ color: 'var(--text-main)', display: 'flex', alignItems: 'center' }}>
                                    <CalendarIcon size={20} />
                                </div>
                                <h3 style={{ fontSize: '1rem', fontWeight: '950', color: 'var(--text-main)', margin: 0, whiteSpace: 'nowrap' }}>Timeline</h3>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', background: 'var(--bg-main)', padding: '0.4rem 1rem', borderRadius: '50px', boxShadow: 'var(--shadow-inset)', width: 'fit-content' }}>
                                <button onClick={() => changeMonth(-1)} style={{ padding: '4px', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex' }}><ChevronLeft size={16} /></button>
                                <span style={{ fontSize: '0.7rem', fontWeight: '950', color: 'var(--text-main)', textTransform: 'uppercase', letterSpacing: '0.5px', whiteSpace: 'nowrap' }}>
                                    {currentMonth.toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}
                                </span>
                                <button onClick={() => changeMonth(1)} style={{ padding: '4px', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex' }}><ChevronRight size={16} /></button>
                            </div>
                        </div>

                        <div className="cal-grid">
                            {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, idx) => (
                                <div key={`${d}-${idx}`} style={{ fontSize: '0.65rem', fontWeight: '950', color: 'var(--text-muted)', paddingBottom: '8px', opacity: 0.5 }}>{d}</div>
                            ))}
                            {calendarGrid.map((date, i) => {
                                if (!date) return <div key={`empty-${i}`} />;
                                const uploadData = uploadDates[date.toDateString()] || [];
                                const uploadCount = uploadData.length;
                                const isUploaded = uploadCount > 0;
                                const isToday = date.toDateString() === new Date().toDateString();

                                return (
                                    <div
                                        key={date.toDateString()}
                                        className="calendar-circle"
                                        onClick={() => isUploaded && setSelectedNotes({ date: date.toDateString(), notes: uploadData })}
                                        style={{
                                            background: isUploaded ? 'var(--primary-accent)' : 'var(--bg-main)',
                                            color: isUploaded ? 'white' : (isToday ? 'var(--primary-accent)' : 'var(--text-main)'),
                                            boxShadow: isUploaded
                                                ? '0 8px 20px rgba(99, 102, 241, 0.4), var(--shadow-dark), var(--shadow-light)'
                                                : 'var(--shadow-dark), var(--shadow-light)',
                                            border: isToday ? '2px solid var(--primary-accent)' : '1px solid rgba(255,255,255,0.8)',
                                            cursor: isUploaded ? 'pointer' : 'default'
                                        }}
                                    >
                                        {date.getDate()}
                                        {isUploaded && uploadCount > 1 && (
                                            <div style={{ position: 'absolute', top: '-5px', right: '-5px', background: '#f59e0b', color: 'white', fontSize: '0.45rem', width: '15px', height: '15px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '950', border: '1.5px solid white' }}>
                                                {uploadCount}
                                            </div>
                                        )}
                                        {isToday && (
                                            <div style={{ position: 'absolute', inset: '-4px', borderRadius: '50%', border: '1.5px solid var(--primary-accent)', animation: 'pulse-ring 2s infinite linear' }} />
                                        )}
                                    </div>
                                );
                            })}
                        </div>

                        <div className="cal-consistency">
                            <div className="cal-consistency-header">
                                <span style={{ fontSize: '0.65rem', fontWeight: '900', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Target to Achieve</span>
                                <div style={{ width: '4px', height: '4px', borderRadius: '50%', background: 'rgba(0,0,0,0.1)' }} />
                                <span style={{ fontSize: '0.75rem', fontWeight: '950', color: notesThisMonth >= 5 ? '#10b981' : '#f59e0b' }}>{notesThisMonth} / 5 Notes</span>
                            </div>
                            <div style={{ width: '100%', height: '5px', background: 'rgba(0,0,0,0.05)', borderRadius: '50px', position: 'relative', overflow: 'hidden' }}>
                                <motion.div
                                    initial={{ width: 0 }}
                                    animate={{ width: `${Math.min((notesThisMonth / 5) * 100, 100)}%` }}
                                    transition={{ duration: 1, ease: 'easeOut' }}
                                    style={{ position: 'absolute', left: 0, top: 0, height: '100%', background: notesThisMonth >= 5 ? '#10b981' : '#f59e0b', borderRadius: '50px' }}
                                />
                            </div>
                        </div>
                    </div>
                </div>

                {/* COLUMN 1: ANALYTICS (BOTTOM ON MOBILE / LEFT ON DESKTOP) */}
                <div>

                    {/* ── Search & Filter Bar ── */}
                    <div style={{ marginBottom: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>

                        {/* Search input */}
                        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                            <Search
                                size={16}
                                style={{
                                    position: 'absolute', left: '1rem',
                                    color: 'var(--text-muted)', pointerEvents: 'none', flexShrink: 0
                                }}
                            />
                            <input
                                id="perf-search-input"
                                type="text"
                                placeholder="Search notes by title or subject…"
                                value={searchQuery}
                                onChange={e => setSearchQuery(e.target.value)}
                                style={{
                                    width: '100%', padding: '0.75rem 2.75rem 0.75rem 2.75rem',
                                    borderRadius: '50px', border: '1px solid rgba(0,0,0,0.06)',
                                    background: '#f9fafb', fontSize: '0.82rem', fontWeight: '700',
                                    color: 'var(--text-main)', outline: 'none', fontFamily: "'Outfit', sans-serif",
                                    boxShadow: 'var(--shadow-inset)',
                                    transition: 'all 0.25s ease'
                                }}
                                onFocus={e => {
                                    e.target.style.boxShadow = 'var(--shadow-inset), 0 0 0 3.5px rgba(99,102,241,0.15)';
                                    e.target.style.background = '#fff';
                                }}
                                onBlur={e => {
                                    e.target.style.boxShadow = 'var(--shadow-inset)';
                                    e.target.style.background = '#f9fafb';
                                }}
                            />
                            {searchQuery && (
                                <button
                                    onClick={() => setSearchQuery('')}
                                    style={{
                                        position: 'absolute', right: '1rem', background: 'none',
                                        border: 'none', cursor: 'pointer', padding: '2px',
                                        display: 'flex', color: 'var(--text-muted)'
                                    }}
                                >
                                    <X size={14} />
                                </button>
                            )}
                        </div>

                        {/* ── Unified Filter Chips & Sort Options (Responsive Scrollable on Mobile) ── */}
                        <div className="perf-filter-container">
                            <div className="perf-filter-scroll">
                                {LEVEL_FILTERS.map(({ key, label, Icon, color, bg }) => {
                                    const isActive = activeFilter === key;
                                    return (
                                        <button
                                            key={key}
                                            onClick={() => setActiveFilter(key)}
                                            className={`perf-filter-chip ${isActive ? 'active' : ''}`}
                                            style={{
                                                borderColor: isActive ? color : undefined,
                                                background: isActive ? bg : undefined,
                                                color: color,
                                                boxShadow: isActive ? `0 6px 16px ${color}25` : undefined,
                                                transform: isActive ? 'scale(1.03)' : undefined
                                            }}
                                        >
                                            <span style={{
                                                width: 18, height: 18, borderRadius: '50%',
                                                background: isActive ? 'rgba(255,255,255,0.6)' : bg,
                                                display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                                                border: isActive ? `1.5px solid ${color}20` : 'none'
                                            }}>
                                                <Icon size={10} color={color} />
                                            </span>
                                            {label}
                                        </button>
                                    );
                                })}
                            </div>

                            {/* Sort dropdown */}
                            <div ref={sortMenuRef} style={{ position: 'relative', flexShrink: 0 }}>
                                <button
                                    onClick={() => setShowSortMenu(v => !v)}
                                    className="perf-sort-btn"
                                >
                                    <ArrowUpDown size={11} />
                                    {SORT_OPTIONS.find(s => s.key === sortBy)?.label}
                                </button>
                                {showSortMenu && (
                                    <div style={{
                                        position: 'absolute', right: 0, top: 'calc(100% + 8px)',
                                        background: '#fff', borderRadius: '18px', padding: '0.5rem',
                                        boxShadow: '0 10px 30px rgba(0,0,0,0.12)', zIndex: 999,
                                        minWidth: '140px', border: '1px solid rgba(0,0,0,0.04)'
                                    }}>
                                        {SORT_OPTIONS.map(({ key: k, label: lbl, Icon }) => (
                                            <button
                                                key={k}
                                                onClick={() => { setSortBy(k); setShowSortMenu(false); }}
                                                style={{
                                                    display: 'flex', alignItems: 'center', gap: '8px',
                                                    width: '100%', textAlign: 'left',
                                                    padding: '0.5rem 0.75rem', borderRadius: '12px',
                                                    border: 'none', cursor: 'pointer',
                                                    fontFamily: "'Outfit', sans-serif",
                                                    fontSize: '0.72rem', fontWeight: '800',
                                                    background: sortBy === k ? 'rgba(99,102,241,0.08)' : 'transparent',
                                                    color: sortBy === k ? 'var(--primary-accent)' : 'var(--text-main)',
                                                    transition: 'background 0.2s'
                                                }}
                                            >
                                                <Icon size={13} /> {lbl}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Results count */}
                        {(searchQuery || activeFilter !== 'All') && (
                            <p style={{ fontSize: '0.65rem', fontWeight: '800', color: 'var(--text-muted)', margin: 0, paddingLeft: '4px' }}>
                                {filteredNotes.length} result{filteredNotes.length !== 1 ? 's' : ''} found
                            </p>
                        )}
                    </div>

                    <div className="notes-grid">
                        <AnimatePresence>
                            {filteredNotes.length > 0 ? (
                                filteredNotes.map((note, i) => (
                                    <motion.div
                                        initial={{ opacity: 0, y: 15 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        transition={{ delay: i * 0.04 }}
                                        key={note.id}
                                        onClick={() => navigate(note.slug ? `/notes/${note.slug}` : `/note/${note.id}`)}
                                        className="perf-card"
                                        style={{
                                            borderLeft: `3.5px solid ${note.levelColor}`,
                                            display: 'flex',
                                            flexDirection: 'column',
                                            justifyContent: 'space-between',
                                            height: '100%'
                                        }}
                                    >
                                        <div>
                                            {/* Eyebrow Row: Subject & Level Badge */}
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem', gap: '0.5rem' }}>
                                                <span style={{ fontSize: '0.5rem', fontWeight: '750', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', flex: 1 }}>
                                                    {note.subject}
                                                </span>
                                                <div style={{ background: `${note.levelColor}12`, color: note.levelColor, padding: '2px 8px', borderRadius: '50px', display: 'flex', alignItems: 'center', gap: '3px', flexShrink: 0, border: `1px solid ${note.levelColor}18` }}>
                                                    <note.levelIcon size={8} />
                                                    <span style={{ fontSize: '0.45rem', fontWeight: '950', textTransform: 'uppercase', letterSpacing: '0.3px' }}>{note.level}</span>
                                                </div>
                                            </div>

                                            {/* Note Title */}
                                            <h4 style={{ fontSize: '0.78rem', fontWeight: '800', color: 'var(--text-main)', margin: '0 0 0.6rem 0', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', lineHeight: '1.2' }}>
                                                {note.title}
                                            </h4>
                                        </div>

                                        <div>
                                            {/* Stats Row */}
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--bg-main)', padding: '0.45rem 0.65rem', borderRadius: '12px', boxShadow: 'var(--shadow-inset)' }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flex: 1, justifyContent: 'center' }}>
                                                    <Eye size={11} style={{ color: 'var(--text-muted)' }} />
                                                    <span style={{ fontSize: '0.7rem', fontWeight: '800', color: 'var(--text-main)' }}>{note.views}</span>
                                                </div>
                                                <div style={{ width: '1px', height: '10px', background: 'rgba(0,0,0,0.06)' }} />
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flex: 1, justifyContent: 'center' }}>
                                                    <Download size={11} style={{ color: note.levelColor }} />
                                                    <span style={{ fontSize: '0.7rem', fontWeight: '850', color: note.levelColor }}>{note.downloads}</span>
                                                </div>
                                                <div style={{ width: '1px', height: '10px', background: 'rgba(0,0,0,0.06)' }} />
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flex: 1, justifyContent: 'center' }}>
                                                    <Star size={11} style={{ color: '#f59e0b' }} />
                                                    <span style={{ fontSize: '0.7rem', fontWeight: '800', color: 'var(--text-main)' }}>{note.avgRating || '0.0'}</span>
                                                </div>
                                            </div>

                                            {/* Footer Row */}
                                            <div style={{ marginTop: '0.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', opacity: 0.85 }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                                    <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: note.levelColor, display: 'inline-block', boxShadow: `0 0 5px ${note.levelColor}` }} />
                                                    <span style={{ fontSize: '0.55rem', fontWeight: '750', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.3px' }}>Analysis Active</span>
                                                </div>
                                                <ChevronRight size={11} style={{ color: 'var(--text-muted)' }} className="perf-arrow" />
                                            </div>
                                        </div>
                                    </motion.div>
                                ))
                            ) : (
                                <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '4rem 2rem', background: 'var(--bg-main)', borderRadius: '40px', boxShadow: 'var(--shadow-inset)' }}>
                                    <BookOpen size={48} style={{ opacity: 0.1, marginBottom: '1.5rem' }} />
                                    {noteAnalytics.length === 0 ? (
                                        <>
                                            <h3 style={{ fontSize: '1.1rem', fontWeight: '950', color: 'var(--text-muted)' }}>No shared assets found</h3>
                                            <button onClick={() => navigate('/upload')} className="btn-pill btn-dark" style={{ marginTop: '1.5rem', padding: '0.75rem 2rem' }}>Share First Note</button>
                                        </>
                                    ) : (
                                        <>
                                            <h3 style={{ fontSize: '1.1rem', fontWeight: '950', color: 'var(--text-muted)' }}>No notes match your search</h3>
                                            <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '0.5rem 0 0' }}>Try a different keyword or filter</p>
                                            <button
                                                onClick={() => { setSearchQuery(''); setActiveFilter('All'); }}
                                                className="btn-pill btn-dark"
                                                style={{ marginTop: '1.5rem', padding: '0.75rem 2rem' }}
                                            >
                                                Clear Filters
                                            </button>
                                        </>
                                    )}
                                </div>
                            )}
                        </AnimatePresence>
                    </div>
                </div>

                                      {/* Note Detail Modal */}
                        <AnimatePresence>
                            {selectedNotes && (
                                <motion.div 
                                    initial={{ opacity: 0 }}
                                    animate={{ opacity: 1 }}
                                    exit={{ opacity: 0 }}
                                    onClick={() => setSelectedNotes(null)}
                                    style={{ 
                                        position: 'fixed', inset: 0, 
                                        background: 'rgba(15, 23, 42, 0.45)', 
                                        backdropFilter: 'blur(8px)',
                                        WebkitBackdropFilter: 'blur(8px)',
                                        zIndex: 200000, 
                                        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1.5rem'
                                    }}
                                >
                                    <motion.div 
                                        initial={{ scale: 0.95, opacity: 0, y: 20 }}
                                        animate={{ scale: 1, opacity: 1, y: 0 }}
                                        exit={{ scale: 0.95, opacity: 0, y: 20 }}
                                        onClick={e => e.stopPropagation()}
                                        style={{ 
                                            background: '#fff', width: '100%', maxWidth: '420px', 
                                            borderRadius: '0px', padding: '1.5rem', 
                                            boxShadow: '0 25px 60px -15px rgba(15, 23, 42, 0.35)',
                                            maxHeight: '80vh', display: 'flex', flexDirection: 'column',
                                            position: 'relative', overflow: 'hidden',
                                            borderTop: '4px solid var(--primary-accent)'
                                        }}
                                    >
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexShrink: 0, position: 'relative', zIndex: 1 }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                                <div style={{ width: '36px', height: '36px', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                                    <History size={18} color="var(--primary-accent)" />
                                                </div>
                                                <div>
                                                    <h3 style={{ fontSize: '1rem', fontWeight: '950', margin: 0, color: 'var(--text-main)', letterSpacing: '-0.3px' }}>Assets Shared</h3>
                                                    <p style={{ fontSize: '0.62rem', fontWeight: '800', color: 'var(--text-muted)', margin: 0, textTransform: 'uppercase', letterSpacing: '0.5px' }}>{new Date(selectedNotes.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                                                </div>
                                            </div>
                                            <button 
                                                onClick={() => setSelectedNotes(null)} 
                                                style={{ 
                                                    padding: '8px', 
                                                    borderRadius: '50%', 
                                                    border: 'none', 
                                                    cursor: 'pointer', 
                                                    color: 'var(--text-main)', 
                                                    display: 'flex', 
                                                    transition: 'all 0.2s ease'
                                                }}
                                                onMouseEnter={e => {
                                                    e.currentTarget.style.background = 'rgba(0, 0, 0, 0.08)';
                                                    e.currentTarget.style.transform = 'scale(1.05)';
                                                }}
                                                onMouseLeave={e => {
                                                    e.currentTarget.style.background = 'rgba(0, 0, 0, 0.04)';
                                                    e.currentTarget.style.transform = 'scale(1)';
                                                }}
                                            >
                                                <X size={16} />
                                            </button>
                                        </div>

                                        <div className="modal-note-list" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', overflowY: 'auto', padding: '4px 6px 0.75rem 4px', position: 'relative', zIndex: 1 }}>
                                            {selectedNotes.notes.map((note, idx) => (
                                                <motion.div 
                                                    key={note.id} 
                                                    initial={{ opacity: 0, y: 8 }}
                                                    animate={{ opacity: 1, y: 0 }}
                                                    transition={{ delay: idx * 0.05 }}
                                                    onClick={() => {
                                                        setSelectedNotes(null);
                                                        navigate(note.slug ? `/notes/${note.slug}` : `/note/${note.id}`);
                                                    }}
                                                    style={{ 
                                                        padding: '1rem', background: '#fff', 
                                                        borderRadius: '0px', cursor: 'pointer',
                                                        border: '1px solid rgba(0,0,0,0.01)',
                                                        boxShadow: 'var(--shadow-dark), var(--shadow-light)',
                                                        display: 'flex', alignItems: 'center', gap: '0.85rem',
                                                        transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)'
                                                    }}
                                                    onMouseEnter={e => {
                                                        e.currentTarget.style.transform = 'translateY(-3px)';
                                                        e.currentTarget.style.boxShadow = '0 10px 25px rgba(0,0,0,0.06), var(--shadow-dark)';
                                                    }}
                                                    onMouseLeave={e => {
                                                        e.currentTarget.style.transform = 'translateY(0)';
                                                        e.currentTarget.style.boxShadow = 'var(--shadow-dark), var(--shadow-light)';
                                                    }}
                                                >
                                                    <div style={{ 
                                                        background: 'rgba(99, 102, 241, 0.06)', 
                                                        width: '40px', 
                                                        height: '40px', 
                                                        borderRadius: '12px', 
                                                        display: 'flex', 
                                                        alignItems: 'center', 
                                                        justifyContent: 'center', 
                                                        flexShrink: 0, 
                                                        boxShadow: 'var(--shadow-inset)' 
                                                    }}>
                                                        <BookOpen size={18} color="var(--primary-accent)" />
                                                    </div>
                                                    <div style={{ flex: 1, minWidth: 0 }}>
                                                        <h4 style={{ 
                                                            fontSize: '0.85rem', 
                                                            fontWeight: '950', 
                                                            margin: '0 0 6px 0', 
                                                            color: 'var(--text-main)', 
                                                            lineHeight: 1.25,
                                                            whiteSpace: 'nowrap',
                                                            overflow: 'hidden',
                                                            textOverflow: 'ellipsis'
                                                        }}>{note.title}</h4>
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                                            <span style={{ 
                                                                fontSize: '0.55rem', 
                                                                fontWeight: '900', 
                                                                background: 'rgba(99, 102, 241, 0.08)', 
                                                                color: 'var(--primary-accent)', 
                                                                padding: '2px 8px', 
                                                                borderRadius: '50px', 
                                                                textTransform: 'uppercase',
                                                                letterSpacing: '0.5px'
                                                            }}>{note.subject}</span>
                                                            
                                                            <div style={{ 
                                                                display: 'flex', 
                                                                alignItems: 'center', 
                                                                gap: '4px', 
                                                                fontSize: '0.62rem', 
                                                                fontWeight: '800', 
                                                                color: 'var(--text-muted)',
                                                                background: 'rgba(0,0,0,0.03)',
                                                                padding: '2px 6px',
                                                                borderRadius: '4px'
                                                            }}>
                                                                <Eye size={11} /> {note.views}
                                                            </div>
                                                            <div style={{ 
                                                                display: 'flex', 
                                                                alignItems: 'center', 
                                                                gap: '4px', 
                                                                fontSize: '0.62rem', 
                                                                fontWeight: '800', 
                                                                color: '#10b981',
                                                                background: 'rgba(16, 185, 129, 0.05)',
                                                                padding: '2px 6px',
                                                                borderRadius: '4px'
                                                            }}>
                                                                <Download size={11} /> {note.downloads}
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <div style={{ color: 'var(--primary-accent)', opacity: 0.7, paddingLeft: '4px' }}>
                                                        <ChevronRight size={16} />
                                                    </div>
                                                </motion.div>
                                            ))}
                                        </div>
                                    </motion.div>
                                </motion.div>
                            )}
                        </AnimatePresence>

            </div>
        </div>
    );
};

export default Activity;
