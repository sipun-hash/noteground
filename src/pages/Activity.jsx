import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { db } from '../services/firebase';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import {
    ArrowUpDown,
    Award,
    BarChart3,
    BookOpen,
    Calendar as CalendarIcon,
    ChevronLeft,
    ChevronRight,
    Download,
    Eye,
    Flame,
    Search,
    Sparkles,
    Star,
    TrendingUp,
    Upload,
    X
} from 'lucide-react';
import { ActivitySkeleton } from '../components/Skeleton';
import SEO from '../components/SEO';
import { cacheService } from '../services/cacheService';
import { useDebounce } from '../hooks/useDebounce';
import { createFastTouchNavProps } from '../utils/mobileNav';

const LEVEL_FILTERS = [
    { key: 'All',      label: 'All Notes', Icon: BarChart3,  color: '#475569' },
    { key: 'Emerging', label: 'Emerging',  Icon: BookOpen,   color: '#64748b' },
    { key: 'Rising',   label: 'Rising',    Icon: TrendingUp, color: '#059669' },
    { key: 'Elite',    label: 'Elite',     Icon: Award,      color: '#6366f1' },
    { key: 'Iconic',   label: 'Iconic',    Icon: Flame,      color: '#d97706' }
];

const SORT_OPTIONS = [
    { key: 'downloads', label: 'Downloads', Icon: Download },
    { key: 'views',     label: 'Views',     Icon: Eye },
    { key: 'rating',    label: 'Rating',    Icon: Star }
];

const buildActivityFromNotes = (rawNotes = []) => {
    let totalV = 0;
    let totalD = 0;
    let totalR = 0;
    let ratedNotes = 0;
    const datesMap = {};

    const analytics = rawNotes.map((data) => {
        const views = data.viewCount || 0;
        const downloads = data.downloadCount || 0;

        if (data.createdAt) {
            const parsedDate = data.createdAt?.toDate ? data.createdAt.toDate() : new Date(data.createdAt);
            if (!Number.isNaN(parsedDate.getTime())) {
                const dStr = parsedDate.toDateString();
                if (!datesMap[dStr]) datesMap[dStr] = [];
                datesMap[dStr].push({
                    id: data.id,
                    slug: data.slug || null,
                    title: data.title,
                    subject: data.subject,
                    views,
                    downloads
                });
            }
        }

        const ratingValues = Object.values(data.ratings || {});
        const avg = ratingValues.length
            ? ratingValues.reduce((a, b) => a + b, 0) / ratingValues.length
            : 0;
        totalV += views;
        totalD += downloads;
        if (avg > 0) {
            totalR += avg;
            ratedNotes++;
        }

        let level = 'Emerging';
        let levelIcon = BookOpen;
        let levelColor = '#64748b';
        if (downloads > 10)  { level = 'Rising'; levelIcon = TrendingUp; levelColor = '#059669'; }
        if (downloads > 50)  { level = 'Elite';  levelIcon = Award;      levelColor = '#6366f1'; }
        if (downloads > 100) { level = 'Iconic'; levelIcon = Flame;      levelColor = '#d97706'; }

        return {
            id: data.id,
            slug: data.slug || null,
            title: data.title,
            subject: data.subject,
            views,
            downloads,
            avgRating: avg.toFixed(1),
            ratingCount: ratingValues.length,
            level,
            levelIcon,
            levelColor
        };
    });

    analytics.sort((a, b) => (b.downloads + b.views) - (a.downloads + a.views));

    return {
        noteAnalytics: analytics,
        uploadDates: datesMap,
        globalStats: {
            totalViews: totalV,
            totalDownloads: totalD,
            avgRating: ratedNotes > 0 ? (totalR / ratedNotes).toFixed(1) : '0.0',
            impactScore: totalD
        }
    };
};

const Activity = () => {
    const { currentUser } = useAuth();
    const navigate = useNavigate();

    const fastButtonNav = (to) => createFastTouchNavProps(navigate, to, () => navigate(to));

    const cacheKey = currentUser ? `activity:${currentUser.uid}` : null;
    const cached = useMemo(() => {
        if (!currentUser) return null;
        const direct = cacheService.get(cacheKey);
        if (direct) return direct;
        const profileCached = cacheService.get(`profile:${currentUser.uid}`);
        if (Array.isArray(profileCached?.allNotes)) {
            const ownNotes = profileCached.allNotes.filter((n) => n.uploadedBy === currentUser.uid);
            return buildActivityFromNotes(ownNotes);
        }
        return null;
    }, [currentUser, cacheKey]);

    const [loading, setLoading] = useState(!cached);
    const [noteAnalytics, setNoteAnalytics] = useState(cached?.noteAnalytics || []);
    const [uploadDates, setUploadDates] = useState(cached?.uploadDates || {});
    const [currentMonth, setCurrentMonth] = useState(new Date());
    const [searchQuery, setSearchQuery] = useState('');
    const debouncedSearch = useDebounce(searchQuery, 200);

    const [activeFilter, setActiveFilter] = useState('All');
    const [sortBy, setSortBy] = useState('downloads');
    const [showSortMenu, setShowSortMenu] = useState(false);
    const sortMenuRef = useRef(null);
    const [globalStats, setGlobalStats] = useState(cached?.globalStats || {
        totalViews: 0,
        totalDownloads: 0,
        avgRating: '0.0',
        impactScore: 0
    });
    const [selectedNotes, setSelectedNotes] = useState(null);

    // Real-time listener with in-memory caching
    useEffect(() => {
        if (!currentUser) return;
        const q = query(collection(db, 'notes'), where('uploadedBy', '==', currentUser.uid));
        const unsub = onSnapshot(q, (snap) => {
            const payload = buildActivityFromNotes(
                snap.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }))
            );

            setNoteAnalytics(payload.noteAnalytics);
            setUploadDates(payload.uploadDates);
            setGlobalStats(payload.globalStats);
            setLoading(false);

            cacheService.set(`activity:${currentUser.uid}`, payload, 2 * 60 * 1000);
        }, (err) => {
            console.error('Realtime listener error:', err);
            setLoading(false);
        });

        return () => unsub();
    }, [currentUser]);

    // Close sort menu on outside pointerdown
    useEffect(() => {
        if (!showSortMenu) return undefined;
        const handler = (e) => {
            if (sortMenuRef.current && !sortMenuRef.current.contains(e.target)) {
                setShowSortMenu(false);
            }
        };
        document.addEventListener('pointerdown', handler, true);
        return () => document.removeEventListener('pointerdown', handler, true);
    }, [showSortMenu]);

    const calendarGrid = useMemo(() => {
        const year = currentMonth.getFullYear();
        const month = currentMonth.getMonth();
        const days = new Date(year, month + 1, 0).getDate();
        const start = new Date(year, month, 1).getDay();

        const grid = [];
        for (let i = 0; i < start; i++) grid.push(null);
        for (let i = 1; i <= days; i++) {
            grid.push(new Date(year, month, i));
        }
        return grid;
    }, [currentMonth]);

    const filteredNotes = useMemo(() => {
        let result = [...noteAnalytics];
        if (debouncedSearch.trim()) {
            const q = debouncedSearch.toLowerCase();
            result = result.filter(
                (n) => n.title?.toLowerCase().includes(q) || n.subject?.toLowerCase().includes(q)
            );
        }
        if (activeFilter !== 'All') {
            result = result.filter((n) => n.level === activeFilter);
        }
        result.sort((a, b) => {
            if (sortBy === 'downloads') return b.downloads - a.downloads;
            if (sortBy === 'views')     return b.views - a.views;
            if (sortBy === 'rating')    return parseFloat(b.avgRating) - parseFloat(a.avgRating);
            return 0;
        });
        return result;
    }, [noteAnalytics, debouncedSearch, activeFilter, sortBy]);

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

    const targetProgress = Math.min((notesThisMonth / 5) * 100, 100);

    if (loading) return <ActivitySkeleton />;

    return (
        <div className="perf-page-shell">
            <SEO title="Performance Hub" description="Track your activity, uploads, downloads, and contributions on Noteground." noindex={true} />

            <style>{`
                .perf-page-shell {
                    background: radial-gradient(circle at 85% 0%, rgba(124, 58, 237, 0.05) 0%, transparent 45%), #f8fafc;
                    padding: 0 0 1.5rem;
                    font-family: var(--font-main, 'Outfit', sans-serif);
                }

                .perf-topbar {
                    position: sticky;
                    top: 0;
                    z-index: 100;
                    background: rgba(248, 250, 252, 0.88);
                    backdrop-filter: blur(16px);
                    -webkit-backdrop-filter: blur(16px);
                }

                .perf-topbar-inner {
                    max-width: 1220px;
                    margin: 0 auto;
                    padding: 0.85rem 1.25rem;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.75rem;
                }

                .perf-back-btn {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.45rem;
                    background: transparent;
                    border: none;
                    padding: 0.2rem 0.4rem 0.2rem 0;
                    color: #0f172a;
                    cursor: pointer;
                    touch-action: manipulation;
                    transition: color 0.16s ease;
                }

                .perf-back-btn:hover {
                    color: #4f46e5;
                }

                .perf-page-title {
                    font-size: 1.05rem;
                    font-weight: 650;
                    margin: 0;
                    letter-spacing: -0.02em;
                    color: #0f172a;
                    display: inline-flex;
                    align-items: center;
                    gap: 0.45rem;
                }

                .perf-upload-cta {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.4rem;
                    padding: 0.44rem 0.95rem;
                    border-radius: 999px;
                    background: linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%);
                    color: #ffffff;
                    border: 1px solid rgba(255, 255, 255, 0.22);
                    font-size: 0.75rem;
                    font-weight: 600;
                    cursor: pointer;
                    box-shadow: 0 6px 16px -4px rgba(124, 58, 237, 0.38), inset 0 1px 0 rgba(255, 255, 255, 0.24);
                    touch-action: manipulation;
                    transition: transform 0.16s ease, box-shadow 0.16s ease, background 0.16s ease;
                }

                .perf-upload-cta:hover {
                    transform: translateY(-1px);
                    background: linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%);
                    box-shadow: 0 8px 20px -4px rgba(124, 58, 237, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.3);
                }

                .perf-container {
                    max-width: 1220px;
                    margin: 0.4rem auto 0;
                    padding: 0 1.25rem;
                }

                /* KPI Strip — Recessed Bounties Gradient Depth Well + Raised Cards */
                .perf-kpi-grid {
                    display: grid;
                    grid-template-columns: repeat(4, minmax(0, 1fr));
                    gap: 0.7rem;
                    margin-bottom: 1.2rem;
                    padding: 0.7rem;
                    border-radius: 20px;
                    background: linear-gradient(135deg, #f5f3ff 0%, #ede9fe 52%, #f3e8ff 100%);
                    border: 1.5px solid rgba(124, 58, 237, 0.16);
                    box-shadow: inset 0 5px 12px rgba(124, 58, 237, 0.09), inset 0 -5px 12px rgba(255, 255, 255, 0.88), 0 8px 22px -12px rgba(124, 58, 237, 0.16);
                }

                .perf-kpi-card {
                    background: linear-gradient(180deg, #ffffff 0%, #faf8ff 100%);
                    border-radius: 14px;
                    padding: 0.85rem 1rem;
                    border: 1px solid rgba(124, 58, 237, 0.12);
                    box-shadow: 0 4px 10px rgba(124, 58, 237, 0.07), 0 1px 2px rgba(15, 23, 42, 0.04), inset 0 1px 0 rgba(255, 255, 255, 0.96);
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.65rem;
                }

                .perf-kpi-label {
                    font-size: 0.7rem;
                    font-weight: 500;
                    color: #64748b;
                    margin-bottom: 0.2rem;
                }

                .perf-kpi-value {
                    font-size: 1.22rem;
                    font-weight: 650;
                    color: #0f172a;
                    line-height: 1.15;
                    letter-spacing: -0.02em;
                }

                .perf-kpi-icon {
                    flex-shrink: 0;
                    opacity: 0.9;
                }

                /* Main 2-column Grid */
                .activity-layout {
                    display: flex;
                    flex-direction: column;
                    gap: 1.25rem;
                }

                @media (min-width: 1024px) {
                    .activity-layout {
                        display: grid;
                        grid-template-columns: minmax(0, 1fr) 340px;
                        gap: 1.35rem;
                        align-items: start;
                    }
                    .activity-sidebar-col {
                        grid-column: 2;
                        position: sticky;
                        top: 68px;
                    }
                    .activity-main-col {
                        grid-column: 1;
                        grid-row: 1;
                    }
                }

                /* Search & Filter Toolbar */
                .perf-toolbar {
                    display: flex;
                    flex-direction: column;
                    gap: 0.7rem;
                    margin-bottom: 1rem;
                }

                .perf-search-wrap {
                    position: relative;
                    display: flex;
                    align-items: center;
                }

                .perf-search-input {
                    width: 100%;
                    padding: 0.68rem 2.5rem 0.68rem 2.5rem;
                    border-radius: 14px;
                    border: 1px solid rgba(124, 58, 237, 0.14);
                    background: linear-gradient(180deg, #ffffff 0%, #fcfaff 100%);
                    font-size: 0.84rem;
                    font-weight: 450;
                    color: #0f172a;
                    outline: none;
                    font-family: inherit;
                    box-shadow: inset 0 2px 5px rgba(124, 58, 237, 0.05), 0 4px 12px -6px rgba(15, 23, 42, 0.06);
                    transition: border-color 0.16s ease, box-shadow 0.16s ease;
                }

                .perf-search-input::placeholder {
                    font-size: 0.75rem;
                    font-weight: 400;
                    color: rgba(148, 163, 184, 0.8);
                    opacity: 1;
                }

                .perf-search-input:focus {
                    background: #ffffff;
                    border-color: rgba(124, 58, 237, 0.42);
                    box-shadow: 0 0 0 3px rgba(124, 58, 237, 0.12);
                }

                .perf-filter-row {
                    display: flex;
                    align-items: center;
                    gap: 0.5rem;
                    width: 100%;
                }

                .perf-filter-scroll {
                    display: flex;
                    gap: 0.4rem;
                    overflow-x: auto;
                    flex: 1;
                    padding: 2px 0;
                    scrollbar-width: none;
                    -ms-overflow-style: none;
                }

                .perf-filter-scroll::-webkit-scrollbar {
                    display: none;
                }

                .perf-filter-chip {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.35rem;
                    padding: 0.4rem 0.82rem;
                    border-radius: 999px;
                    font-size: 0.74rem;
                    font-weight: 550;
                    cursor: pointer;
                    font-family: inherit;
                    background: linear-gradient(180deg, #ffffff 0%, #faf8ff 100%);
                    border: 1px solid rgba(124, 58, 237, 0.12);
                    color: #475569;
                    white-space: nowrap;
                    flex-shrink: 0;
                    box-shadow: 0 2px 6px rgba(124, 58, 237, 0.05), inset 0 1px 0 #ffffff;
                    touch-action: manipulation;
                    transition: all 0.16s ease;
                }

                .perf-filter-chip:hover {
                    border-color: rgba(124, 58, 237, 0.28);
                    color: #0f172a;
                }

                .perf-filter-chip.active {
                    background: linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%);
                    border-color: rgba(255, 255, 255, 0.2);
                    color: #ffffff;
                    font-weight: 600;
                    box-shadow: 0 5px 12px -3px rgba(124, 58, 237, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.22);
                }

                .perf-sort-btn {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.35rem;
                    padding: 0.42rem 0.8rem;
                    border-radius: 999px;
                    border: 1px solid rgba(15, 23, 42, 0.08);
                    background: #ffffff;
                    cursor: pointer;
                    font-family: inherit;
                    font-size: 0.74rem;
                    font-weight: 550;
                    color: #334155;
                    flex-shrink: 0;
                    touch-action: manipulation;
                    transition: border-color 0.16s ease, color 0.16s ease;
                }

                .perf-sort-btn:hover {
                    border-color: rgba(99, 102, 241, 0.3);
                    color: #4f46e5;
                }

                .perf-sort-menu {
                    position: absolute;
                    right: 0;
                    top: calc(100% + 6px);
                    background: #ffffff;
                    border-radius: 14px;
                    padding: 0.3rem;
                    box-shadow: 0 14px 32px -8px rgba(15, 23, 42, 0.16);
                    z-index: 40;
                    min-width: 142px;
                    border: 1px solid rgba(15, 23, 42, 0.06);
                }

                .perf-sort-option {
                    display: flex;
                    align-items: center;
                    gap: 0.5rem;
                    width: 100%;
                    text-align: left;
                    padding: 0.42rem 0.65rem;
                    border-radius: 9px;
                    border: none;
                    cursor: pointer;
                    font-family: inherit;
                    font-size: 0.76rem;
                    font-weight: 550;
                    background: transparent;
                    color: #334155;
                    transition: background 0.14s ease, color 0.14s ease;
                }

                .perf-sort-option:hover,
                .perf-sort-option.active {
                    background: rgba(99, 102, 241, 0.08);
                    color: #4f46e5;
                }

                /* Note Analytics Cards */
                .perf-notes-grid {
                    display: grid;
                    grid-template-columns: repeat(auto-fill, minmax(min(220px, 100%), 1fr));
                    gap: 0.9rem;
                }

                .perf-card {
                    background: linear-gradient(180deg, #ffffff 0%, #faf8ff 100%);
                    border-radius: 18px;
                    padding: 0.95rem 1rem;
                    border: 1px solid rgba(124, 58, 237, 0.12);
                    box-shadow: 0 6px 16px -6px rgba(124, 58, 237, 0.1), 0 2px 4px rgba(15, 23, 42, 0.03), inset 0 1px 0 #ffffff;
                    display: flex;
                    flex-direction: column;
                    justify-content: space-between;
                    gap: 0.7rem;
                    cursor: pointer;
                    min-width: 0;
                    transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
                }

                .perf-card:hover {
                    transform: translateY(-2px);
                    border-color: rgba(124, 58, 237, 0.28);
                    box-shadow: 0 14px 28px -10px rgba(124, 58, 237, 0.2), inset 0 1px 0 #ffffff;
                }

                .perf-card-stats {
                    display: grid;
                    grid-template-columns: repeat(3, minmax(0, 1fr));
                    gap: 0.35rem;
                    background: linear-gradient(135deg, #f5f3ff 0%, #ede9fe 100%);
                    border: 1px solid rgba(124, 58, 237, 0.12);
                    box-shadow: inset 0 2px 6px rgba(124, 58, 237, 0.08), inset 0 -2px 5px rgba(255, 255, 255, 0.85);
                    border-radius: 12px;
                    padding: 0.45rem 0.35rem;
                }

                .perf-card-stat {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 0.25rem;
                    font-size: 0.72rem;
                    font-weight: 600;
                    color: #334155;
                }

                .perf-empty-card {
                    grid-column: 1 / -1;
                    text-align: center;
                    padding: 2rem 1.25rem;
                    background: linear-gradient(135deg, #f5f3ff 0%, #ede9fe 52%, #f3e8ff 100%);
                    border-radius: 20px;
                    border: 1.5px solid rgba(124, 58, 237, 0.18);
                    box-shadow: inset 0 6px 14px rgba(124, 58, 237, 0.1), inset 0 -6px 14px rgba(255, 255, 255, 0.88), 0 10px 26px -14px rgba(124, 58, 237, 0.16);
                }

                /* Timeline Card */
                .perf-timeline-card {
                    background: linear-gradient(180deg, #ffffff 0%, #faf8ff 100%);
                    border-radius: 20px;
                    padding: 1.15rem;
                    border: 1.5px solid rgba(124, 58, 237, 0.14);
                    box-shadow: 0 12px 28px -12px rgba(124, 58, 237, 0.16), 0 2px 6px rgba(15, 23, 42, 0.03), inset 0 1px 0 #ffffff;
                }

                .cal-header {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.75rem;
                    margin-bottom: 0.95rem;
                }

                .cal-month-nav {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.35rem;
                    background: linear-gradient(135deg, #f5f3ff 0%, #ede9fe 100%);
                    border: 1px solid rgba(124, 58, 237, 0.14);
                    box-shadow: inset 0 2px 5px rgba(124, 58, 237, 0.08), inset 0 -1px 3px rgba(255, 255, 255, 0.9);
                    padding: 0.28rem 0.55rem;
                    border-radius: 999px;
                }

                .cal-month-btn {
                    width: 22px;
                    height: 22px;
                    border-radius: 50%;
                    border: none;
                    background: transparent;
                    color: #5b21b6;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    transition: background 0.14s ease, color 0.14s ease;
                }

                .cal-month-btn:hover {
                    background: #ffffff;
                    color: #4c1d95;
                }

                .cal-grid {
                    display: grid;
                    grid-template-columns: repeat(7, minmax(0, 1fr));
                    gap: 0.32rem;
                    justify-items: center;
                    padding: 0.65rem 0.55rem;
                    border-radius: 16px;
                    background: linear-gradient(135deg, #f5f3ff 0%, #ede9fe 52%, #f3e8ff 100%);
                    border: 1px solid rgba(124, 58, 237, 0.12);
                    box-shadow: inset 0 4px 10px rgba(124, 58, 237, 0.08), inset 0 -4px 10px rgba(255, 255, 255, 0.85);
                }

                .calendar-day {
                    width: 33px;
                    height: 33px;
                    border-radius: 10px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    font-size: 0.74rem;
                    font-weight: 550;
                    position: relative;
                    color: #334155;
                    background: linear-gradient(180deg, #ffffff 0%, #fcfaff 100%);
                    border: 1px solid rgba(124, 58, 237, 0.09);
                    box-shadow: 0 2px 5px rgba(124, 58, 237, 0.05), inset 0 1px 0 #ffffff;
                    transition: transform 0.14s ease, background 0.14s ease, border-color 0.14s ease;
                }

                .calendar-day.today {
                    border-color: #7c3aed;
                    color: #6d28d9;
                    background: #ffffff;
                    box-shadow: 0 0 0 2px rgba(124, 58, 237, 0.14), inset 0 1px 0 #ffffff;
                    font-weight: 650;
                }

                .calendar-day.uploaded {
                    background: linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%);
                    border-color: rgba(255, 255, 255, 0.22);
                    color: #ffffff;
                    font-weight: 650;
                    cursor: pointer;
                    box-shadow: 0 6px 14px -4px rgba(124, 58, 237, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.25);
                }

                .calendar-day.uploaded:hover {
                    transform: translateY(-1px);
                }

                .cal-goal-box {
                    margin-top: 0.95rem;
                    padding: 0.8rem 0.95rem;
                    background: linear-gradient(135deg, #f5f3ff 0%, #ede9fe 100%);
                    border: 1px solid rgba(124, 58, 237, 0.14);
                    box-shadow: inset 0 3px 8px rgba(124, 58, 237, 0.08), inset 0 -3px 8px rgba(255, 255, 255, 0.85);
                    border-radius: 14px;
                }

                .cal-goal-track {
                    width: 100%;
                    height: 6px;
                    background: rgba(15, 23, 42, 0.07);
                    border-radius: 999px;
                    overflow: hidden;
                }

                .cal-goal-fill {
                    height: 100%;
                    border-radius: 999px;
                    transition: width 0.45s cubic-bezier(0.22, 1, 0.36, 1);
                }

                @media (max-width: 768px) {
                    .perf-page-shell {
                        margin-top: -70px;
                    }
                    .perf-topbar {
                        backdrop-filter: none;
                        -webkit-backdrop-filter: none;
                        background: rgba(248, 250, 252, 0.97);
                    }
                    .perf-topbar-inner {
                        padding: 0.75rem 0.95rem;
                    }
                    .perf-container {
                        padding: 0 0.85rem;
                    }
                    .perf-kpi-grid {
                        grid-template-columns: repeat(2, minmax(0, 1fr));
                        gap: 0.65rem;
                    }
                    .perf-kpi-card {
                        padding: 0.8rem 0.9rem;
                    }
                }

                @media (max-width: 640px) {
                    .perf-page-shell {
                        padding-bottom: 4.5rem;
                    }
                    .perf-notes-grid {
                        grid-template-columns: repeat(2, minmax(0, 1fr));
                        gap: 0.65rem;
                    }
                    .perf-card {
                        padding: 0.8rem;
                        border-radius: 15px;
                    }
                }
            `}</style>

            {/* Clean Top Bar */}
            <header className="perf-topbar">
                <div className="perf-topbar-inner">
                    <button
                        type="button"
                        {...fastButtonNav('/profile')}
                        className="perf-back-btn"
                        aria-label="Back to Profile"
                    >
                        <ChevronLeft size={20} strokeWidth={2.2} />
                        <h1 className="perf-page-title">
                            <span>Performance Hub</span>
                        </h1>
                    </button>

                    <button
                        type="button"
                        {...fastButtonNav('/upload')}
                        className="perf-upload-cta"
                    >
                        <Upload size={13} strokeWidth={2.3} />
                        <span>Share Note</span>
                    </button>
                </div>
            </header>

            <div className="perf-container">
                {/* Clean Light 4-Metric KPI Strip */}
                <section className="perf-kpi-grid" aria-label="Performance Summary">
                    <div className="perf-kpi-card">
                        <div>
                            <div className="perf-kpi-label">Shared Notes</div>
                            <div className="perf-kpi-value">{noteAnalytics.length}</div>
                        </div>
                        <BookOpen size={19} color="#6366f1" strokeWidth={1.9} className="perf-kpi-icon" aria-hidden="true" />
                    </div>

                    <div className="perf-kpi-card">
                        <div>
                            <div className="perf-kpi-label">Students Helped</div>
                            <div className="perf-kpi-value">{globalStats.impactScore}</div>
                        </div>
                        <Sparkles size={19} color="#10b981" strokeWidth={1.9} className="perf-kpi-icon" aria-hidden="true" />
                    </div>

                    <div className="perf-kpi-card">
                        <div>
                            <div className="perf-kpi-label">Total Views</div>
                            <div className="perf-kpi-value">{globalStats.totalViews}</div>
                        </div>
                        <Eye size={19} color="#3b82f6" strokeWidth={1.9} className="perf-kpi-icon" aria-hidden="true" />
                    </div>

                    <div className="perf-kpi-card">
                        <div>
                            <div className="perf-kpi-label">Avg Rating</div>
                            <div className="perf-kpi-value" style={{ color: '#d97706' }}>{globalStats.avgRating}</div>
                        </div>
                        <Star size={19} color="#f59e0b" fill="#f59e0b" strokeWidth={1.8} className="perf-kpi-icon" aria-hidden="true" />
                    </div>
                </section>

                <div className="activity-layout">
                    {/* Column 2: Timeline Calendar Card */}
                    <aside className="activity-sidebar-col">
                        <div className="perf-timeline-card">
                            <div className="cal-header">
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                                    <CalendarIcon size={17} color="#6366f1" strokeWidth={2.1} aria-hidden="true" />
                                    <h2 style={{ fontSize: '0.94rem', fontWeight: '650', color: '#0f172a', margin: 0 }}>
                                        Timeline
                                    </h2>
                                </div>

                                <div className="cal-month-nav">
                                    <button
                                        type="button"
                                        onClick={() => changeMonth(-1)}
                                        className="cal-month-btn"
                                        aria-label="Previous month"
                                    >
                                        <ChevronLeft size={14} />
                                    </button>
                                    <span style={{ fontSize: '0.72rem', fontWeight: '600', color: '#0f172a', minWidth: '66px', textAlign: 'center' }}>
                                        {currentMonth.toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => changeMonth(1)}
                                        className="cal-month-btn"
                                        aria-label="Next month"
                                    >
                                        <ChevronRight size={14} />
                                    </button>
                                </div>
                            </div>

                            <div className="cal-grid">
                                {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, idx) => (
                                    <div key={`${d}-${idx}`} style={{ fontSize: '0.66rem', fontWeight: '600', color: '#94a3b8', paddingBottom: '4px' }}>
                                        {d}
                                    </div>
                                ))}

                                {calendarGrid.map((date, i) => {
                                    if (!date) return <div key={`empty-${i}`} />;
                                    const uploadData = uploadDates[date.toDateString()] || [];
                                    const uploadCount = uploadData.length;
                                    const isUploaded = uploadCount > 0;
                                    const isToday = date.toDateString() === new Date().toDateString();

                                    return (
                                        <button
                                            key={date.toDateString()}
                                            type="button"
                                            disabled={!isUploaded}
                                            onClick={() => isUploaded && setSelectedNotes({ date: date.toDateString(), notes: uploadData })}
                                            className={`calendar-day ${isUploaded ? 'uploaded' : ''} ${isToday && !isUploaded ? 'today' : ''}`}
                                            aria-label={`${date.toDateString()}${isUploaded ? `, ${uploadCount} notes shared` : ''}`}
                                        >
                                            {date.getDate()}
                                            {isUploaded && uploadCount > 1 && (
                                                <span
                                                    style={{
                                                        position: 'absolute',
                                                        top: '-4px',
                                                        right: '-4px',
                                                        background: '#f59e0b',
                                                        color: '#ffffff',
                                                        fontSize: '0.52rem',
                                                        width: '15px',
                                                        height: '15px',
                                                        borderRadius: '50%',
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'center',
                                                        fontWeight: '700',
                                                        border: '1.5px solid #ffffff'
                                                    }}
                                                >
                                                    {uploadCount}
                                                </span>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>

                            <div className="cal-goal-box">
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem' }}>
                                    <span style={{ fontSize: '0.7rem', fontWeight: '600', color: '#64748b' }}>Monthly Target</span>
                                    <span style={{ fontSize: '0.75rem', fontWeight: '650', color: notesThisMonth >= 5 ? '#059669' : '#d97706' }}>
                                        {notesThisMonth} / 5 Notes
                                    </span>
                                </div>
                                <div className="cal-goal-track">
                                    <div
                                        className="cal-goal-fill"
                                        style={{
                                            width: `${targetProgress}%`,
                                            background: notesThisMonth >= 5
                                                ? 'linear-gradient(90deg, #10b981, #059669)'
                                                : 'linear-gradient(90deg, #f59e0b, #d97706)'
                                        }}
                                    />
                                </div>
                            </div>
                        </div>
                    </aside>

                    {/* Column 1: Search, Filters & Analytics Grid */}
                    <main className="activity-main-col">
                        <div className="perf-toolbar">
                            <div className="perf-search-wrap">
                                <Search
                                    size={15}
                                    style={{ position: 'absolute', left: '0.9rem', color: '#94a3b8', pointerEvents: 'none', flexShrink: 0 }}
                                    aria-hidden="true"
                                />
                                <input
                                    id="perf-search-input"
                                    type="text"
                                    placeholder="Search your notes by title or subject..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    className="perf-search-input"
                                />
                                {searchQuery && (
                                    <button
                                        type="button"
                                        onClick={() => setSearchQuery('')}
                                        aria-label="Clear search"
                                        style={{
                                            position: 'absolute',
                                            right: '0.85rem',
                                            background: 'none',
                                            border: 'none',
                                            cursor: 'pointer',
                                            padding: '4px',
                                            display: 'flex',
                                            color: '#94a3b8'
                                        }}
                                    >
                                        <X size={14} />
                                    </button>
                                )}
                            </div>

                            <div className="perf-filter-row">
                                <div className="perf-filter-scroll">
                                    {LEVEL_FILTERS.map((item) => {
                                        const isActive = activeFilter === item.key;
                                        const FilterIcon = item.Icon;
                                        return (
                                            <button
                                                key={item.key}
                                                type="button"
                                                onClick={() => setActiveFilter(item.key)}
                                                className={`perf-filter-chip ${isActive ? 'active' : ''}`}
                                            >
                                                <FilterIcon size={12} color={isActive ? '#ffffff' : item.color} strokeWidth={2} aria-hidden="true" />
                                                <span>{item.label}</span>
                                            </button>
                                        );
                                    })}
                                </div>

                                <div ref={sortMenuRef} style={{ position: 'relative', flexShrink: 0 }}>
                                    <button
                                        type="button"
                                        onClick={() => setShowSortMenu((v) => !v)}
                                        className="perf-sort-btn"
                                    >
                                        <ArrowUpDown size={12} />
                                        <span>{SORT_OPTIONS.find((s) => s.key === sortBy)?.label}</span>
                                    </button>
                                    {showSortMenu && (
                                        <div className="perf-sort-menu" role="menu">
                                            {SORT_OPTIONS.map((opt) => {
                                                const SortIcon = opt.Icon;
                                                return (
                                                    <button
                                                        key={opt.key}
                                                        type="button"
                                                        onClick={() => { setSortBy(opt.key); setShowSortMenu(false); }}
                                                        className={`perf-sort-option ${sortBy === opt.key ? 'active' : ''}`}
                                                    >
                                                        <SortIcon size={13} />
                                                        <span>{opt.label}</span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            </div>

                            {(searchQuery || activeFilter !== 'All') && (
                                <p style={{ fontSize: '0.72rem', fontWeight: '500', color: '#64748b', margin: 0 }}>
                                    {filteredNotes.length} result{filteredNotes.length !== 1 ? 's' : ''} found
                                </p>
                            )}
                        </div>

                        <div className="perf-notes-grid">
                            {filteredNotes.length > 0 ? (
                                filteredNotes.map((note) => {
                                    const LevelIcon = note.levelIcon;
                                    const targetHref = note.slug ? `/notes/${note.slug}` : `/note/${note.id}`;
                                    return (
                                        <article
                                            key={note.id}
                                            {...fastButtonNav(targetHref)}
                                            className="perf-card"
                                        >
                                            <div>
                                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem', gap: '0.4rem' }}>
                                                    <span
                                                        style={{
                                                            fontSize: '0.62rem',
                                                            fontWeight: '600',
                                                            color: '#64748b',
                                                            textTransform: 'uppercase',
                                                            letterSpacing: '0.04em',
                                                            whiteSpace: 'nowrap',
                                                            overflow: 'hidden',
                                                            textOverflow: 'ellipsis',
                                                            flex: 1
                                                        }}
                                                    >
                                                        {note.subject}
                                                    </span>
                                                    <span
                                                        style={{
                                                            background: `${note.levelColor}14`,
                                                            color: note.levelColor,
                                                            padding: '2px 8px',
                                                            borderRadius: '999px',
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            gap: '3px',
                                                            flexShrink: 0,
                                                            fontSize: '0.62rem',
                                                            fontWeight: '600'
                                                        }}
                                                    >
                                                        <LevelIcon size={10} />
                                                        <span>{note.level}</span>
                                                    </span>
                                                </div>

                                                <h3
                                                    style={{
                                                        fontSize: '0.84rem',
                                                        fontWeight: '600',
                                                        color: '#0f172a',
                                                        margin: 0,
                                                        display: '-webkit-box',
                                                        WebkitLineClamp: 2,
                                                        WebkitBoxOrient: 'vertical',
                                                        overflow: 'hidden',
                                                        lineHeight: 1.35
                                                    }}
                                                >
                                                    {note.title}
                                                </h3>
                                            </div>

                                            <div>
                                                <div className="perf-card-stats">
                                                    <div className="perf-card-stat" title="Views">
                                                        <Eye size={12} color="#64748b" />
                                                        <span>{note.views}</span>
                                                    </div>
                                                    <div className="perf-card-stat" style={{ color: note.levelColor }} title="Downloads">
                                                        <Download size={12} color={note.levelColor} />
                                                        <span>{note.downloads}</span>
                                                    </div>
                                                    <div className="perf-card-stat" title="Average rating">
                                                        <Star size={12} color="#f59e0b" fill={Number(note.avgRating) > 0 ? '#f59e0b' : 'none'} />
                                                        <span>{note.avgRating || '0.0'}</span>
                                                    </div>
                                                </div>

                                                <div style={{ marginTop: '0.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                                    <span style={{ fontSize: '0.66rem', fontWeight: '500', color: '#64748b' }}>
                                                        Open Note
                                                    </span>
                                                    <ChevronRight size={13} color="#94a3b8" />
                                                </div>
                                            </div>
                                        </article>
                                    );
                                })
                            ) : (
                                <div className="perf-empty-card">
                                    <BookOpen size={32} color="#7c3aed" strokeWidth={1.7} style={{ margin: '0 auto 0.7rem', opacity: 0.8 }} />
                                    {noteAnalytics.length === 0 ? (
                                        <>
                                            <h3 style={{ fontSize: '1rem', fontWeight: '650', color: '#0f172a', margin: '0 0 0.35rem' }}>
                                                No shared notes yet
                                            </h3>
                                            <p style={{ fontSize: '0.78rem', color: '#64748b', margin: '0 0 1.25rem' }}>
                                                Upload study PDFs to track views, downloads, and student ratings here.
                                            </p>
                                            <button
                                                type="button"
                                                {...fastButtonNav('/upload')}
                                                className="perf-upload-cta"
                                                style={{ padding: '0.62rem 1.35rem', fontSize: '0.82rem' }}
                                            >
                                                <Upload size={14} />
                                                <span>Share Your First Note</span>
                                            </button>
                                        </>
                                    ) : (
                                        <>
                                            <h3 style={{ fontSize: '1rem', fontWeight: '650', color: '#0f172a', margin: '0 0 0.35rem' }}>
                                                No notes match your search
                                            </h3>
                                            <p style={{ fontSize: '0.78rem', color: '#64748b', margin: '0 0 1.15rem' }}>
                                                Try another keyword or reset the tier filter.
                                            </p>
                                            <button
                                                type="button"
                                                onClick={() => { setSearchQuery(''); setActiveFilter('All'); }}
                                                className="perf-upload-cta"
                                                style={{ padding: '0.58rem 1.25rem', fontSize: '0.8rem' }}
                                            >
                                                Clear Filters
                                            </button>
                                        </>
                                    )}
                                </div>
                            )}
                        </div>
                    </main>
                </div>
            </div>

            {/* Selected Calendar Date Modal */}
            {selectedNotes && (
                <div
                    onClick={() => setSelectedNotes(null)}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        background: 'rgba(15, 23, 42, 0.42)',
                        zIndex: 200000,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '1.25rem'
                    }}
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        style={{
                            background: '#ffffff',
                            width: '100%',
                            maxWidth: '420px',
                            borderRadius: '22px',
                            padding: '1.35rem',
                            border: '1px solid rgba(15, 23, 42, 0.08)',
                            boxShadow: '0 24px 56px -14px rgba(15, 23, 42, 0.28)',
                            maxHeight: '80vh',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '1rem'
                        }}
                    >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                                <CalendarIcon size={18} color="#6366f1" />
                                <div>
                                    <h3 style={{ fontSize: '0.96rem', fontWeight: '650', margin: 0, color: '#0f172a' }}>
                                        Notes Shared
                                    </h3>
                                    <p style={{ fontSize: '0.72rem', fontWeight: '450', color: '#64748b', margin: 0 }}>
                                        {new Date(selectedNotes.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}
                                    </p>
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={() => setSelectedNotes(null)}
                                aria-label="Close modal"
                                style={{
                                    width: '30px',
                                    height: '30px',
                                    borderRadius: '50%',
                                    border: '1px solid rgba(15, 23, 42, 0.08)',
                                    background: '#f8fafc',
                                    color: '#475569',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    cursor: 'pointer'
                                }}
                            >
                                <X size={15} />
                            </button>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', overflowY: 'auto' }}>
                            {selectedNotes.notes.map((note) => {
                                const targetHref = note.slug ? `/notes/${note.slug}` : `/note/${note.id}`;
                                return (
                                    <button
                                        key={note.id}
                                        type="button"
                                        onClick={() => {
                                            setSelectedNotes(null);
                                            navigate(targetHref);
                                        }}
                                        style={{
                                            width: '100%',
                                            textAlign: 'left',
                                            padding: '0.85rem 0.95rem',
                                            background: '#f8fafc',
                                            borderRadius: '14px',
                                            border: '1px solid rgba(15, 23, 42, 0.06)',
                                            cursor: 'pointer',
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '0.75rem',
                                            fontFamily: 'inherit',
                                            transition: 'border-color 0.15s ease, background 0.15s ease'
                                        }}
                                    >
                                        <BookOpen size={17} color="#6366f1" style={{ flexShrink: 0 }} />
                                        <div style={{ flex: 1, minWidth: 0 }}>
                                            <div style={{ fontSize: '0.84rem', fontWeight: '600', color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginBottom: '4px' }}>
                                                {note.title}
                                            </div>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', fontSize: '0.68rem', color: '#64748b' }}>
                                                <span style={{ color: '#4f46e5', fontWeight: '600' }}>{note.subject}</span>
                                                <span>• {note.views} views</span>
                                                <span style={{ color: '#059669', fontWeight: '600' }}>• {note.downloads} downloads</span>
                                            </div>
                                        </div>
                                        <ChevronRight size={15} color="#94a3b8" style={{ flexShrink: 0 }} />
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Activity;
