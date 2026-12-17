import SEO from '../components/SEO';
import { SITE_SCHEMAS } from '../utils/seoSchemas';
import React, { useEffect, useState, useMemo, useRef } from 'react';

import ReactDOM from 'react-dom';
import { collection, onSnapshot, query, orderBy } from 'firebase/firestore';
import { db } from '../services/firebase';
import { motion, AnimatePresence } from 'framer-motion';
import { Trophy, Medal, Star, ShieldCheck, Upload, ChevronRight, Award, Zap, TrendingUp, CheckCircle2, User, Lock, Navigation, Crown, BookOpen, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { UniqueLoader } from '../components/Feedback';
import VerifiedBadge from '../components/VerifiedBadge';
import { cacheService } from '../services/cacheService';
import { resolveAvatarSrc } from '../utils/profileAvatars';

const CAREER_TIERS = [
    {
        id: 'newbie',
        label: 'Newbie',
        req: 0,
        theme: '#334155',
        bgGrad: 'linear-gradient(135deg, #475569, #1e293b)',
        softGrad: 'linear-gradient(135deg, #f8fafc 0%, #eef2f6 52%, #e2e8f0 100%)',
        accent: '#475569',
        pulseColor: 'rgba(30,41,59,0.28)',
        benefit: '5 Starter Credits',
        Icon: User
    },
    {
        id: 'contributor',
        label: 'Contributor',
        req: 5,
        theme: '#d97706',
        bgGrad: 'linear-gradient(135deg, #f59e0b, #b45309)',
        softGrad: 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 52%, #fde68a 100%)',
        accent: '#d97706',
        pulseColor: 'rgba(245,158,11,0.25)',
        benefit: 'Bronze Badge + 1:5 Ratio',
        Icon: Medal
    },
    {
        id: 'scholar',
        label: 'Scholar',
        req: 15,
        theme: '#4f46e5',
        bgGrad: 'linear-gradient(135deg, #6366f1, #4338ca)',
        softGrad: 'linear-gradient(135deg, #eef2ff 0%, #e0e7ff 52%, #ede9fe 100%)',
        accent: '#4f46e5',
        pulseColor: 'rgba(99,102,241,0.25)',
        benefit: 'Silver Badge + 1:10 Ratio',
        Icon: BookOpen
    },
    {
        id: 'legend',
        label: 'Legend',
        req: 50,
        theme: '#d97706',
        bgGrad: 'linear-gradient(135deg, #fbbf24, #d97706)',
        softGrad: 'linear-gradient(135deg, #fefce8 0%, #fef3c7 52%, #fde68a 100%)',
        accent: '#b45309',
        pulseColor: 'rgba(245,158,11,0.28)',
        benefit: 'Gold Badge + Unlimited DLs',
        Icon: Crown
    }
];

const DropdownItem = ({ label, isActive, onClick }) => (
    <motion.div
        onClick={onClick}
        whileHover={{ x: 5, backgroundColor: isActive ? 'var(--primary)' : 'rgba(0,0,0,0.05)' }}
        whileTap={{ scale: 0.98 }}
        style={{
            padding: '0.42rem 0.75rem',
            borderRadius: 0,
            fontSize: '0.72rem',
            fontWeight: '600',
            lineHeight: 1.25,
            cursor: 'pointer',
            background: isActive ? 'var(--primary)' : 'transparent',
            color: isActive ? '#fff' : 'var(--text-main)',
            transition: 'color 0.2s ease',
            textTransform: 'uppercase',
            letterSpacing: '0.5px'
        }}
    >
        {label}
    </motion.div>
);

const RankingSkeleton = () => (
    <div style={{ padding: '0 1.25rem' }}>
        {[...Array(5)].map((_, i) => (
            <div key={i} style={{
                display: 'grid', gridTemplateColumns: '50px 2.5fr 1fr 1fr', padding: '1rem 0',
                borderBottom: '1px solid rgba(0,0,0,0.03)', alignItems: 'center'
            }}>
                <div className="skeleton" style={{ width: '32px', height: '32px', borderRadius: '50%' }} />
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                    <div className="skeleton" style={{ width: '34px', height: '34px', borderRadius: '50%' }} />
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        <div className="skeleton" style={{ width: '100px', height: '12px' }} />
                        <div className="skeleton" style={{ width: '60px', height: '10px' }} />
                    </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'center' }}><div className="skeleton" style={{ width: '20px', height: '20px' }} /></div>
                <div style={{ display: 'flex', justifyContent: 'center' }}><div className="skeleton" style={{ width: '40px', height: '16px' }} /></div>
            </div>
        ))}
    </div>
);

const Leaderboard = () => {
    
    const { currentUser, userProfile } = useAuth();
    const navigate = useNavigate();

    // In-memory cache for instant return
    const cachedUsers = cacheService.get('leaderboard:users') || [];
    const cachedNotes = cacheService.get('leaderboard:notes') || [];
    const hasWarmCache = cachedUsers.length > 0 && cachedNotes.length > 0;

    const [rawUsers, setRawUsers] = useState(cachedUsers);
    const [rawNotes, setRawNotes] = useState(cachedNotes);
    const [loading, setLoading] = useState(!hasWarmCache);
    const [timeFilter, setTimeFilter] = useState('all'); // all, month
    const [subjectFilter, setSubjectFilter] = useState('all');
    const [isSubjectDropdownOpen, setIsSubjectDropdownOpen] = useState(false);
    const [activeTierIdx, setActiveTierIdx] = useState(null);
    const subjectDropdownRef = useRef(null);

    useEffect(() => {
        if (!isSubjectDropdownOpen) return undefined;
        const handleOutsidePress = (e) => {
            if (subjectDropdownRef.current && !subjectDropdownRef.current.contains(e.target)) {
                setIsSubjectDropdownOpen(false);
            }
        };
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') setIsSubjectDropdownOpen(false);
        };
        document.addEventListener('pointerdown', handleOutsidePress, true);
        document.addEventListener('mousedown', handleOutsidePress, true);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('pointerdown', handleOutsidePress, true);
            document.removeEventListener('mousedown', handleOutsidePress, true);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [isSubjectDropdownOpen]);

    useEffect(() => {
        if (activeTierIdx === null) return undefined;
        const handleEsc = (e) => {
            if (e.key === 'Escape') setActiveTierIdx(null);
        };
        document.addEventListener('keydown', handleEsc);
        return () => document.removeEventListener('keydown', handleEsc);
    }, [activeTierIdx]);

    useEffect(() => {
        const uSub = onSnapshot(collection(db, 'publicProfiles'), snap => {
            const users = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            setRawUsers(users);
            cacheService.set('leaderboard:users', users, 3 * 60 * 1000);
        }, (err) => console.warn("Leaderboard publicProfiles fetch failed:", err));

        const nSub = onSnapshot(collection(db, 'notes'), snap => {
            const notes = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            setRawNotes(notes);
            cacheService.set('leaderboard:notes', notes, 3 * 60 * 1000);
            setLoading(false);
        }, (err) => {
            console.warn("Leaderboard notes fetch failed:", err);
            setLoading(false);
        });
        return () => { uSub(); nSub(); };
    }, []);

    // Lock scroll when modal is open
    useEffect(() => {
        if (activeTierIdx !== null) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = 'unset';
        }
        return () => {
            document.body.style.overflow = 'unset';
        };
    }, [activeTierIdx]);

    const subjects = useMemo(() => {
        const set = new Set(rawNotes.map(n => n.subject).filter(Boolean));
        return Array.from(set).sort();
    }, [rawNotes]);

    const globalStats = useMemo(() => {
        const filteredNotes = rawNotes.filter(n => {
            if (timeFilter === 'month') {
                const oneMonthAgo = new Date();
                oneMonthAgo.setMonth(oneMonthAgo.getMonth() - 1);
                const nDate = n.createdAt?.toDate ? n.createdAt.toDate() : (n.createdAt ? new Date(n.createdAt) : null);
                if (!nDate || Number.isNaN(nDate.getTime()) || nDate < oneMonthAgo) return false;
            }
            if (subjectFilter !== 'all' && n.subject?.toLowerCase() !== subjectFilter.toLowerCase()) return false;
            return true;
        });

        // Merge publicProfiles with non-PII note uploader metadata so legacy contributors remain visible during migration
        const profilesById = new Map(rawUsers.map(u => [u.id, u]));
        for (const n of filteredNotes) {
            if (n.uploadedBy && !profilesById.has(n.uploadedBy)) {
                profilesById.set(n.uploadedBy, {
                    id: n.uploadedBy,
                    name: n.userName || 'Student',
                    photoURL: n.userPhoto || ''
                });
            }
        }

        // Anti-spam rule: Exclude suspended contributors completely
        const activeUsers = Array.from(profilesById.values()).filter(
            u => u.suspended !== true && (u.reports === undefined || u.reports < 5)
        );

        const mapped = activeUsers.map(u => {
            const uNotes = filteredNotes.filter(n => n.uploadedBy === u.id);
            const totalUploads = uNotes.length;
            const verifiedUploads = uNotes.filter(n => n.verified).length;
            const totalDownloads = uNotes.reduce((acc, n) => acc + (n.downloadCount || 0), 0);

            let totalScore = 0; let totalRatings = 0;
            uNotes.forEach(n => {
                if (n.ratings) {
                    Object.values(n.ratings).forEach(v => {
                        totalScore += v; totalRatings++;
                    });
                }
            });
            const avgRating = totalRatings > 0 ? (totalScore / totalRatings).toFixed(1) : 0;
            const isVerifiedContrib = totalUploads > 0 && (verifiedUploads / totalUploads) >= 0.9;

            return {
                ...u,
                totalUploads,
                verifiedUploads,
                totalDownloads,
                avgRating,
                isVerifiedContrib
            };
        }).filter(u => u.totalUploads > 0).sort((a, b) => {
            if (b.totalUploads !== a.totalUploads) return b.totalUploads - a.totalUploads; // primarily by generic uploads
            if (b.verifiedUploads !== a.verifiedUploads) return b.verifiedUploads - a.verifiedUploads; // Primary Tie: Verified Trust
            if (b.totalDownloads !== a.totalDownloads) return b.totalDownloads - a.totalDownloads; // Secondary Tie: Social Popularity
            return b.avgRating - a.avgRating; // Tertiary Tie: Quality Average
        });

        return mapped;
    }, [rawNotes, rawUsers, timeFilter, subjectFilter]);

    const totalCommunityUploads = rawNotes.length;
    const currentUserRank = currentUser ? globalStats.findIndex(u => u.id === currentUser.uid) + 1 : 0;
    const currentUserStats = currentUser ? globalStats.find(u => u.id === currentUser.uid) : null;

    // Distinct Badge Treatments
    const getBadgeStyle = (index) => {
        if (index === 0) return { bg: '#fef3c7', col: '#d97706', glow: '0 0 15px rgba(217,119,6,0.4)', icon: Trophy }; // Gold
        if (index === 1) return { bg: '#f1f5f9', col: '#64748b', glow: '0 0 15px rgba(100,116,139,0.3)', icon: Medal }; // Silver
        if (index === 2) return { bg: '#ffedd5', col: '#b45309', glow: '0 0 15px rgba(180,83,9,0.3)', icon: Award }; // Bronze
        return { bg: 'var(--bg-main)', col: 'var(--text-muted)', glow: 'var(--shadow-inset)', icon: null };
    };

    return (
        <main className="container pop-in" style={{
            paddingTop: '1rem',
            paddingBottom: '2rem',
            minHeight: '100%'
        }}>
            <SEO
                title="Leaderboard – Top Note Contributors"
                description="See who tops the Noteground leaderboard. Discover top student note contributors ranked by uploads, downloads, and community ratings."
                canonicalPath="/rank"
                structuredData={[
                    ...SITE_SCHEMAS,
                    {
                        '@type': 'WebPage',
                        name: 'Leaderboard – Top Note Contributors | Noteground',
                        url: 'https://noteground.in/rank'
                    }
                ]}
            />
            <style>
                {`
                .skeleton { 
                    background: linear-gradient(90deg, rgba(0,0,0,0.03) 25%, rgba(0,0,0,0.06) 50%, rgba(0,0,0,0.03) 75%);
                    background-size: 200% 100%;
                    animation: skeleton-loading 1.5s infinite;
                }
                @keyframes skeleton-loading {
                    0% { background-position: 200% 0; }
                    100% { background-position: -200% 0; }
                }
                @media (max-width: 600px) {
                    .filters-toolbar { flex-wrap: wrap !important; gap: 0.5rem !important; padding: 0.5rem !important; }
                    .time-filters { padding: 0.2rem !important; gap: 0.2rem !important; width: 100%; justify-content: center; }
                    .time-filters button { padding: 0.4rem 0.6rem !important; font-size: 0.62rem !important; flex: 1; }
                    .subject-dropdown-container { min-width: 100% !important; }
                    .subject-button { padding: 0.6rem 0.75rem !important; font-size: 0.62rem !important; }
                    .rank-table-row { grid-template-columns: 40px 1fr 50px 60px !important; }
                }
                `}
            </style>

            {/* Header Section */}
            <section className="hall-of-fame-header" style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', marginBottom: '0.95rem', marginTop: '0.5rem' }}>
                <Trophy size={18} strokeWidth={2.2} color="#f59e0b" style={{ flexShrink: 0 }} />
                <h1 style={{ fontSize: '1.12rem', fontWeight: '650', letterSpacing: '-0.3px', margin: 0 }}>Hall of Fame</h1>
            </section>

            {/* The Linear Quest: Medal Roadmap UI */}
            {currentUser && (() => {
                const uploads = currentUserStats?.totalUploads || 0;
                const tiers = CAREER_TIERS;

                let currentTierIndex = 0;
                if (uploads >= 50) currentTierIndex = 3;
                else if (uploads >= 15) currentTierIndex = 2;
                else if (uploads >= 5) currentTierIndex = 1;

                let pct = 0;
                if (uploads >= 50) pct = 100;
                else if (uploads >= 15) pct = 66 + ((uploads - 15) / 35) * 33;
                else if (uploads >= 5) pct = 33 + ((uploads - 5) / 10) * 33;
                else pct = (uploads / 5) * 33;

                return (
                    <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }}
                        style={{
                            padding: '1rem 1.25rem 2.5rem',
                            marginBottom: '1.1rem',
                            background: '#eef2f6',
                            borderRadius: '24px',
                            boxShadow: '12px 12px 24px #d1d5d9, -12px -12px 24px #ffffff',
                            position: 'relative'
                        }}>
                        <div style={{ position: 'absolute', inset: 0, borderRadius: '24px', overflow: 'hidden', pointerEvents: 'none', zIndex: 0 }}>
                            <div style={{ position: 'absolute', right: '-2%', top: '-10%', opacity: 0.03 }}><Award size={180} color="#0f172a" /></div>
                        </div>

                        {/* Header row: icon + text + button inline */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.8rem', position: 'relative', zIndex: 11 }}>
                            <Navigation size={15} strokeWidth={2.2} color="#f59e0b" style={{ flexShrink: 0 }} />
                            <div style={{ flex: 1 }}>
                                <h2 style={{ fontSize: '0.88rem', fontWeight: '650', color: '#1e293b', letterSpacing: '-0.2px', lineHeight: 1.2, margin: 0 }}>The Path to Legend</h2>
                                <p style={{ color: '#64748b', fontSize: '0.64rem', fontWeight: '450', margin: '1px 0 0', lineHeight: 1.3 }}>Complete your career path to unlock ultimate features.</p>
                            </div>
                            <button onClick={() => navigate('/upload')} style={{ display: 'flex', alignItems: 'center', gap: '5px', background: '#eef2f6', padding: '0.42rem 0.85rem', fontSize: '0.64rem', borderRadius: '50px', cursor: 'pointer', border: 'none', color: '#d97706', fontWeight: '600', boxShadow: 'inset 3px 3px 6px #d1d5d9, inset -3px -3px 6px #ffffff', transition: 'all 0.2s', textTransform: 'uppercase', letterSpacing: '0.4px', flexShrink: 0 }}>
                                <Upload size={12} /> Boost Rank
                            </button>
                        </div>

                        <div style={{ position: 'relative', width: '100%', height: '80px', marginTop: '0.5rem', zIndex: 20 }}>
                            {/* Visual S-Curve Track SVG */}
                            <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 1, pointerEvents: 'none' }}>
                                <svg width="100%" height="100%" viewBox="0 0 1000 80" preserveAspectRatio="none">
                                    <defs>
                                        <linearGradient id="trackGrad" x1="0" y1="0" x2="1" y2="0">
                                            <stop offset="0%" stopColor="#fbbf24" />
                                            <stop offset="100%" stopColor="#f59e0b" />
                                        </linearGradient>
                                    </defs>

                                    {/* Simulating Recessed Neumorphic SVG Track */}
                                    <path d="M 125,25 C 250,25 250,65 375,65 C 500,65 500,25 625,25 C 750,25 750,65 875,65" fill="none" stroke="#ffffff" strokeWidth="10" strokeLinecap="round" transform="translate(2,2)" />
                                    <path d="M 125,25 C 250,25 250,65 375,65 C 500,65 500,25 625,25 C 750,25 750,65 875,65" fill="none" stroke="#d1d5d9" strokeWidth="10" strokeLinecap="round" transform="translate(-2,-2)" />
                                    <path d="M 125,25 C 250,25 250,65 375,65 C 500,65 500,25 625,25 C 750,25 750,65 875,65" fill="none" stroke="#eef2f6" strokeWidth="10" strokeLinecap="round" />

                                    {/* Active Progress Gradient Fill */}
                                    <path d="M 125,25 C 250,25 250,65 375,65 C 500,65 500,25 625,25 C 750,25 750,65 875,65" fill="none" stroke="url(#trackGrad)" strokeWidth="6" strokeLinecap="round" pathLength="100" strokeDasharray="100" strokeDashoffset={100 - Math.min(100, pct)} style={{ transition: 'stroke-dashoffset 1.5s cubic-bezier(0.4, 0, 0.2, 1)' }} />
                                </svg>
                            </div>

                            {/* Dynamic Staggered Nodes */}
                            <div style={{ position: 'relative', width: '100%', height: '100%', display: 'flex', zIndex: 10 }}>
                                {tiers.map((tier, idx) => {
                                    const isCompleted = uploads >= tier.req;
                                    const isCurrent = currentTierIndex === idx;
                                    const isLocked = uploads < tier.req;
                                    const TierIcon = tier.Icon;
                                    const yPos = idx % 2 === 0 ? '22px' : '58px';
                                    const xPos = `${12.5 + idx * 25}%`;

                                    return (
                                        <div
                                            key={tier.id}
                                            role="button"
                                            tabIndex={0}
                                            onClick={() => setActiveTierIdx(activeTierIdx === idx ? null : idx)}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter' || e.key === ' ') {
                                                    e.preventDefault();
                                                    setActiveTierIdx(activeTierIdx === idx ? null : idx);
                                                }
                                            }}
                                            style={{ position: 'absolute', left: xPos, top: yPos, transform: 'translate(-50%, -50%)', display: 'flex', flexDirection: 'column', alignItems: 'center', cursor: 'pointer', zIndex: activeTierIdx === idx ? 50 : 10, touchAction: 'manipulation' }}
                                        >
                                            {/* Neumorphic Node */}
                                            <div style={{
                                                width: '42px', height: '42px',
                                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                borderRadius: '50%',
                                                '--pulse-clr': tier.pulseColor,
                                                animation: isCurrent ? 'pulsing-glow 2.5s infinite' : 'none'
                                            }}>
                                                <div style={{
                                                    width: isCurrent || activeTierIdx === idx ? '36px' : '28px',
                                                    height: isCurrent || activeTierIdx === idx ? '36px' : '28px',
                                                    borderRadius: '50%',
                                                    background: isCompleted ? tier.bgGrad : '#eef2f6',
                                                    border: isCompleted ? '2px solid rgba(255,255,255,0.4)' : 'none',
                                                    color: isCompleted ? '#ffffff' : '#94a3b8',
                                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                    boxShadow: isLocked
                                                        ? 'inset 4px 4px 8px #d1d5d9, inset -4px -4px 8px #ffffff'
                                                        : '6px 6px 12px #d1d5d9, -6px -6px 12px #ffffff',
                                                    transition: 'all 0.4s cubic-bezier(0.4, 0, 0.2, 1)'
                                                }}>
                                                    <TierIcon size={(isCurrent || activeTierIdx === idx) ? 14 : 12} />
                                                </div>
                                            </div>

                                            {/* Floating Label */}
                                            <div style={{ position: 'absolute', top: '100%', textAlign: 'center', marginTop: '0.05rem', width: '80px' }}>
                                                <h4 style={{ fontSize: '0.6rem', fontWeight: '600', color: isCompleted ? '#1e293b' : '#64748b', transition: 'all 0.3s', margin: 0 }}>
                                                    {tier.label}
                                                </h4>
                                                <p style={{ fontSize: '0.52rem', fontWeight: '500', color: '#94a3b8', margin: 0 }}>
                                                    {isLocked ? `${uploads}/${tier.req}` : `${tier.req} ups`}
                                                </p>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            {/* Tier Detail Modal — rendered as fixed overlay to avoid z-index clash with filters */}
                        </div>
                    </motion.div>
                );
            })()}

            <div className="detail-grid" style={{ minHeight: '600px' }}>
                {/* Main Leaderboard Rankings Container */}
                <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>

                    {/* Filters Toolbar */}
                    <div className="soft-card filters-toolbar" style={{ padding: '0.75rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center', position: 'relative', zIndex: 1000, overflow: 'visible', borderRadius: 0 }}>
                        <div className="time-filters" style={{ display: 'flex', gap: '0.4rem', background: 'var(--bg-main)', padding: '0.35rem', borderRadius: 0, boxShadow: 'var(--shadow-inset)', flexShrink: 0 }}>
                            <button onClick={() => setTimeFilter('all')} style={{ padding: '0.46rem 1rem', borderRadius: 0, fontSize: '0.72rem', fontWeight: '600', background: timeFilter === 'all' ? 'var(--primary)' : 'transparent', color: timeFilter === 'all' ? '#fff' : 'var(--text-muted)', border: 'none', cursor: 'pointer', transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)' }}>All Time</button>
                            <button onClick={() => setTimeFilter('month')} style={{ padding: '0.46rem 1rem', borderRadius: 0, fontSize: '0.72rem', fontWeight: '600', background: timeFilter === 'month' ? 'var(--primary)' : 'transparent', color: timeFilter === 'month' ? '#fff' : 'var(--text-muted)', border: 'none', cursor: 'pointer', transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)' }}>This Month</button>
                        </div>

                        <div ref={subjectDropdownRef} className="subject-dropdown-container" style={{ position: 'relative', flex: 1, minWidth: '160px' }}>
                            <div
                                className="subject-button"
                                role="button"
                                tabIndex={0}
                                aria-haspopup="listbox"
                                aria-expanded={isSubjectDropdownOpen}
                                onClick={() => setIsSubjectDropdownOpen(prev => !prev)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault();
                                        setIsSubjectDropdownOpen(prev => !prev);
                                    }
                                }}
                                style={{
                                    width: '100%',
                                    padding: '0.7rem 1.15rem',
                                    borderRadius: 0,
                                    fontSize: '0.72rem',
                                    fontWeight: '600',
                                    background: 'var(--bg-main)',
                                    color: 'var(--text-main)',
                                    boxShadow: 'var(--shadow-dark), var(--shadow-light)',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    textTransform: 'uppercase',
                                    letterSpacing: '0.5px',
                                    transition: 'all 0.2s'
                                }}
                            >
                                <span style={{
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    marginRight: '4px'
                                }}>
                                    {subjectFilter === 'all' ? 'All Subjects' : subjectFilter}
                                </span>
                                <ChevronRight
                                    size={14}
                                    style={{
                                        transform: isSubjectDropdownOpen ? 'rotate(-90deg)' : 'rotate(90deg)',
                                        transition: 'transform 0.3s ease',
                                        opacity: 0.5
                                    }}
                                />
                            </div>

                            <AnimatePresence>
                                {isSubjectDropdownOpen && (
                                    <motion.div
                                            role="listbox"
                                            aria-label="Subject Filter Options"
                                            initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                            animate={{ opacity: 1, y: 0, scale: 1 }}
                                            exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                            transition={{ duration: 0.2, ease: "easeOut" }}
                                            style={{
                                                position: 'absolute',
                                                top: 'calc(100% + 8px)',
                                                left: 0,
                                                right: 0,
                                                background: 'rgba(255, 255, 255, 0.95)',
                                                backdropFilter: 'blur(20px)',
                                                borderRadius: 0,
                                                boxShadow: '0 20px 40px rgba(0,0,0,0.12), 0 0 1px rgba(0,0,0,0.1)',
                                                border: '1px solid rgba(255, 255, 255, 0.6)',
                                                zIndex: 999,
                                                maxHeight: '320px',
                                                overflowY: 'auto',
                                                padding: '0.35rem',
                                                display: 'flex',
                                                flexDirection: 'column',
                                                gap: '1px'
                                            }}
                                        >
                                            <DropdownItem
                                                label="All Subjects"
                                                isActive={subjectFilter === 'all'}
                                                onClick={() => { setSubjectFilter('all'); setIsSubjectDropdownOpen(false); }}
                                            />
                                            {subjects.map(s => (
                                                <DropdownItem
                                                    key={s}
                                                    label={s}
                                                    isActive={subjectFilter === s}
                                                    onClick={() => { setSubjectFilter(s); setIsSubjectDropdownOpen(false); }}
                                                />
                                            ))}
                                        </motion.div>
                                )}
                            </AnimatePresence>
                        </div>
                    </div>

                    {/* Leaderboard Table / Cards */}
                    <div className="soft-card" style={{ overflow: 'hidden', borderRadius: 0, minHeight: '400px' }}>
                        {loading ? (
                            <div>
                                <div className="rank-table-row" style={{ display: 'grid', gridTemplateColumns: '50px 2.5fr 1fr 1fr', padding: '0.85rem 1.25rem', borderBottom: '1px solid rgba(0,0,0,0.04)', fontSize: '0.62rem', fontWeight: '650', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                                    <div>Rank</div>
                                    <div>Contributor</div>
                                    <div style={{ textAlign: 'center' }}>Uploads</div>
                                    <div style={{ textAlign: 'center' }}>Avg Rating</div>
                                </div>
                                <RankingSkeleton />
                            </div>
                        ) : globalStats.length === 0 ? (
                            <div style={{ padding: '4rem 1rem', textAlign: 'center' }}>
                                <h3 style={{ fontWeight: '650', fontSize: '1.05rem' }}>No data available</h3>
                                <p style={{ color: 'var(--text-muted)', marginTop: '0.4rem', fontSize: '0.8rem' }}>Be the first to upload and claim the #1 spot!</p>
                            </div>
                        ) : (
                            <div>                                 {/* Data Columns Header Row */}
                                <div className="rank-table-row" style={{ display: 'grid', gridTemplateColumns: '50px 2.5fr 1fr 1fr', padding: '0.85rem 1.25rem', borderBottom: '1px solid rgba(0,0,0,0.04)', fontSize: '0.62rem', fontWeight: '650', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                                    <div>Rank</div>
                                    <div>Contributor</div>
                                    <div style={{ textAlign: 'center' }}>Uploads</div>
                                    <div style={{ textAlign: 'center' }}>Avg Rating</div>
                                </div>
                                {/* Rows */}
                                {globalStats.map((u, i) => {
                                    const bStyle = getBadgeStyle(i);
                                    const BIcon = bStyle.icon;

                                    const tierRowStyle = i === 0
                                        ? { background: 'linear-gradient(135deg, rgba(255,215,0,0.18) 0%, rgba(255,248,220,0.10) 40%, rgba(252,211,77,0.14) 100%)', borderLeft: '3px solid #f59e0b' }
                                        : i === 1
                                            ? { background: 'linear-gradient(135deg, rgba(203,213,225,0.22) 0%, rgba(241,245,249,0.10) 40%, rgba(148,163,184,0.16) 100%)', borderLeft: '3px solid #94a3b8' }
                                            : i === 2
                                                ? { background: 'linear-gradient(135deg, rgba(205,127,50,0.18) 0%, rgba(255,237,213,0.10) 40%, rgba(253,186,116,0.14) 100%)', borderLeft: '3px solid #b45309' }
                                                : currentUser?.uid === u.id
                                                    ? { background: 'var(--bg-main)', boxShadow: 'var(--shadow-inset)' }
                                                    : { background: 'transparent' };

                                    return (
                                        <div key={u.id} className="rank-table-row" style={{
                                            display: 'grid', gridTemplateColumns: '50px 2.5fr 1fr 1fr', padding: '0.9rem 1.25rem',
                                            alignItems: 'center', borderBottom: i < globalStats.length - 1 ? '1px solid rgba(0,0,0,0.03)' : 'none',
                                            transition: 'background 0.3s ease',
                                            ...tierRowStyle
                                        }}>
                                            {/* Rank Placement */}
                                            <div style={{ display: 'flex', alignItems: 'center' }}>
                                                {i < 3 ? (
                                                    <div style={{
                                                        width: '34px', height: '34px', borderRadius: '50%',
                                                        background: `linear-gradient(135deg, ${bStyle.bg}, ${bStyle.bg}dd)`,
                                                        color: bStyle.col,
                                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                        boxShadow: `${bStyle.glow}, inset 0 -2px 5px rgba(0,0,0,0.1), inset 0 2px 5px rgba(255,255,255,0.8)`,
                                                        border: '2px solid #fff'
                                                    }}>
                                                        <BIcon size={16} strokeWidth={2.5} />
                                                    </div>
                                                ) : (
                                                    <div style={{ width: '32px', height: '32px', borderRadius: '50%', background: 'var(--bg-main)', boxShadow: 'var(--shadow-inset)', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '650', fontSize: '0.74rem' }}>
                                                        {i + 1}
                                                    </div>
                                                )}
                                            </div>
                                            {/* Contributor Identity */}
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', minWidth: 0 }}>
                                                <div style={{ width: '34px', height: '34px', borderRadius: '50%', background: 'var(--bg-main)', boxShadow: 'var(--shadow-dark), var(--shadow-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '650', color: 'var(--primary)', flexShrink: 0, overflow: 'hidden' }}>
                                                    {u.photoURL ? (
                                                        <img src={resolveAvatarSrc(u.photoURL)} alt={`${u.name || 'User'}'s profile picture`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                                    ) : (
                                                        u.name?.[0]?.toUpperCase() || '?'
                                                    )}
                                                </div>
                                                <div style={{ minWidth: 0 }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                                                        <p style={{ fontWeight: '600', fontSize: '0.76rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', margin: 0 }}>{u.name}</p>
                                                        {currentUser?.uid === u.id && <span style={{ background: 'linear-gradient(135deg, var(--primary), #444)', color: '#fff', fontSize: '0.5rem', padding: '1px 6px', borderRadius: '50px', fontWeight: '650', letterSpacing: '0.4px' }}>YOU</span>}
                                                    </div>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', marginTop: '1px' }}>
                                                        {u.isVerifiedContrib && (
                                                            <span
                                                                title="Verified Contributor: 90%+ of this contributor's uploaded notes have passed moderator readability and guideline checks."
                                                                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                                                            >
                                                                <VerifiedBadge
                                                                    size={10}
                                                                    title="Verified Contributor: 90%+ of uploads passed moderator checks."
                                                                />
                                                                <span style={{ fontSize: '0.62rem', fontWeight: '550', color: '#10b981' }}>Verified Contributor</span>
                                                            </span>
                                                        )}
                                                        {u.totalDownloads > 20 && (
                                                            <span style={{
                                                                display: 'flex', alignItems: 'center', gap: '3px',
                                                                color: '#fff', fontSize: '0.54rem', fontWeight: '650',
                                                                background: 'linear-gradient(135deg, #f59e0b, #d97706)',
                                                                padding: '1px 6px', borderRadius: '50px'
                                                            }}>
                                                                <TrendingUp size={8} strokeWidth={2.5} /> Impact
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                            {/* Verified/Total Uploads */}
                                            <div style={{ textAlign: 'center', fontWeight: '650', fontSize: '0.88rem', color: 'var(--primary)' }}>
                                                {u.totalUploads}
                                            </div>
                                            {/* Average Aggregated Rating */}
                                            <div style={{ textAlign: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px', color: '#f59e0b', fontWeight: '600', fontSize: '0.74rem' }}>
                                                <Star size={12} fill={u.avgRating > 0 ? "currentColor" : "none"} /> {u.avgRating > 0 ? u.avgRating : '-'}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </motion.div>

                {/* Right Analytics Sidebar */}
                <motion.aside initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 }} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>

                    {/* User Standing Widget Replaced by Roadmap Banner */}
                    {!currentUser && (
                        <div className="soft-card" style={{ padding: '1.5rem', textAlign: 'center' }}>
                            <User size={32} color="var(--primary)" style={{ margin: '0 auto 1rem' }} />
                            <h3 style={{ fontSize: '0.96rem', fontWeight: '650' }}>Guest Explorer</h3>
                            <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: '0.5rem 0 1rem', fontWeight: '450' }}>Login to see your rank and start compiling community impact.</p>
                            <button onClick={() => navigate('/login')} className="btn-pill btn-dark" style={{ width: '100%', justifyContent: 'center', padding: '0.7rem', fontSize: '0.8rem', fontWeight: '600' }}>Login to Compete</button>
                        </div>
                    )}


                    {/* Global Community Impact Stats Widget */}
                    <div className="soft-card" style={{ padding: '1.15rem', display: 'flex', alignItems: 'center', gap: '0.9rem' }}>
                        <div style={{ width: '40px', height: '40px', borderRadius: '50%', background: 'var(--bg-main)', boxShadow: 'var(--shadow-inset)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#10b981', flexShrink: 0 }}>
                            <ShieldCheck size={19} />
                        </div>
                        <div>
                            <span style={{ display: 'block', fontSize: '1.25rem', fontWeight: '700', lineHeight: 1.1 }}>{totalCommunityUploads.toLocaleString()}+</span>
                            <span style={{ fontSize: '0.64rem', fontWeight: '600', textTransform: 'uppercase', color: 'var(--text-muted)', letterSpacing: '0.5px' }}>Notes Shared Globally</span>
                        </div>
                    </div>
                </motion.aside>
            </div>
            {/* ── Tier Detail Modal — portalled into document.body, GPU-smooth transition & modern light UI ── */}
            {typeof document !== 'undefined' && ReactDOM.createPortal(
                <AnimatePresence>
                    {activeTierIdx !== null && (() => {
                        const tier = CAREER_TIERS[activeTierIdx];
                        const uploads = currentUserStats?.totalUploads || 0;
                        const isCompleted = uploads >= tier.req;
                        const TierIcon = tier.Icon;
                        const progressRatio = tier.req === 0 ? 1 : Math.min(1, uploads / tier.req);

                        return (
                            <motion.div
                                key="tier-modal-backdrop"
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                transition={{ duration: 0.18, ease: 'easeOut' }}
                                onClick={() => setActiveTierIdx(null)}
                                style={{
                                    position: 'fixed',
                                    inset: 0,
                                    zIndex: 9999,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    padding: '1rem',
                                    background: 'rgba(15, 23, 42, 0.42)',
                                    willChange: 'opacity'
                                }}
                            >
                                <motion.div
                                    key="tier-modal-card"
                                    role="dialog"
                                    aria-modal="true"
                                    aria-label={`${tier.label} Tier Details`}
                                    initial={{ opacity: 0, scale: 0.94, y: 12 }}
                                    animate={{ opacity: 1, scale: 1, y: 0 }}
                                    exit={{ opacity: 0, scale: 0.96, y: 8 }}
                                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                                    onClick={(e) => e.stopPropagation()}
                                    style={{
                                        width: 'min(350px, 100%)',
                                        maxHeight: '90dvh',
                                        overflowY: 'auto',
                                        background: '#ffffff',
                                        borderRadius: '22px',
                                        border: '1px solid rgba(15, 23, 42, 0.08)',
                                        boxShadow: '0 24px 56px -14px rgba(15, 23, 42, 0.24)',
                                        willChange: 'transform, opacity'
                                    }}
                                >
                                    {/* Tier Header Band */}
                                    <div style={{
                                        background: tier.softGrad,
                                        padding: '1.15rem 1.25rem 1.1rem',
                                        borderBottom: '1px solid rgba(15, 23, 42, 0.06)',
                                        position: 'relative'
                                    }}>
                                        <button
                                            type="button"
                                            onClick={() => setActiveTierIdx(null)}
                                            aria-label="Close tier details"
                                            style={{
                                                position: 'absolute',
                                                top: '12px',
                                                right: '12px',
                                                background: 'transparent',
                                                border: 'none',
                                                color: '#475569',
                                                padding: '4px',
                                                cursor: 'pointer',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                touchAction: 'manipulation'
                                            }}
                                        >
                                            <X size={16} strokeWidth={2.2} />
                                        </button>

                                        {/* Icon + title */}
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', paddingRight: '1.5rem' }}>
                                            <TierIcon size={20} strokeWidth={2.2} color={tier.accent} style={{ flexShrink: 0 }} />
                                            <div>
                                                <span style={{ fontSize: '0.58rem', fontWeight: '650', letterSpacing: '0.8px', textTransform: 'uppercase', color: tier.accent, display: 'block' }}>
                                                    {isCompleted ? 'Tier Reached' : 'Next Milestone'}
                                                </span>
                                                <strong style={{ fontSize: '1.1rem', fontWeight: '650', color: '#0f172a', letterSpacing: '-0.2px', lineHeight: 1.15, display: 'block' }}>
                                                    {tier.label}
                                                </strong>
                                            </div>
                                        </div>

                                        {/* Quick tier selector pills */}
                                        <div style={{ display: 'flex', gap: '4px', marginTop: '0.85rem', flexWrap: 'wrap' }}>
                                            {CAREER_TIERS.map((t, idx) => {
                                                const active = idx === activeTierIdx;
                                                return (
                                                    <button
                                                        key={t.id}
                                                        type="button"
                                                        onClick={() => setActiveTierIdx(idx)}
                                                        style={{
                                                            flex: 1,
                                                            padding: '0.3rem 0.45rem',
                                                            borderRadius: '999px',
                                                            border: active ? '1px solid rgba(15, 23, 42, 0.14)' : '1px solid transparent',
                                                            background: active ? '#ffffff' : 'rgba(255, 255, 255, 0.45)',
                                                            color: active ? '#0f172a' : '#64748b',
                                                            fontSize: '0.62rem',
                                                            fontWeight: active ? '650' : '500',
                                                            cursor: 'pointer',
                                                            boxShadow: active ? '0 2px 6px rgba(15, 23, 42, 0.08)' : 'none',
                                                            transition: 'background 0.15s ease, color 0.15s ease',
                                                            touchAction: 'manipulation'
                                                        }}
                                                    >
                                                        {t.label}
                                                    </button>
                                                );
                                            })}
                                        </div>

                                        {/* GPU-accelerated Progress bar */}
                                        <div style={{ marginTop: '0.9rem' }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.32rem' }}>
                                                <span style={{ fontSize: '0.6rem', fontWeight: '600', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Progress</span>
                                                <span style={{ fontSize: '0.62rem', fontWeight: '600', color: '#0f172a' }}>
                                                    {tier.req === 0 ? 'Starting Tier' : `${uploads} / ${tier.req} uploads`}
                                                </span>
                                            </div>
                                            <div style={{ height: '6px', borderRadius: '99px', background: 'rgba(15, 23, 42, 0.09)', overflow: 'hidden' }}>
                                                <motion.div
                                                    key={tier.id}
                                                    initial={{ scaleX: 0 }}
                                                    animate={{ scaleX: progressRatio }}
                                                    transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
                                                    style={{
                                                        width: '100%',
                                                        height: '100%',
                                                        transformOrigin: 'left center',
                                                        borderRadius: '99px',
                                                        background: tier.bgGrad,
                                                        willChange: 'transform'
                                                    }}
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    {/* Clean White Body */}
                                    <div style={{
                                        background: '#ffffff',
                                        padding: '1.05rem 1.25rem 1.2rem',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: '0.8rem'
                                    }}>
                                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                            <span style={{ fontSize: '0.62rem', fontWeight: '600', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Status</span>
                                            {isCompleted ? (
                                                <span style={{
                                                    display: 'inline-flex', alignItems: 'center', gap: '5px',
                                                    background: '#ecfdf5', color: '#059669',
                                                    padding: '0.24rem 0.65rem', borderRadius: '999px',
                                                    fontSize: '0.66rem', fontWeight: '600',
                                                    border: '1px solid rgba(5, 150, 105, 0.2)'
                                                }}>
                                                    <CheckCircle2 size={12} /> Unlocked
                                                </span>
                                            ) : (
                                                <span style={{
                                                    display: 'inline-flex', alignItems: 'center', gap: '5px',
                                                    background: '#fef2f2', color: '#dc2626',
                                                    padding: '0.24rem 0.65rem', borderRadius: '999px',
                                                    fontSize: '0.66rem', fontWeight: '600',
                                                    border: '1px solid rgba(220, 38, 38, 0.18)'
                                                }}>
                                                    <Lock size={11} /> {tier.req - uploads} uploads to go
                                                </span>
                                            )}
                                        </div>

                                        <div style={{ height: '1px', background: 'rgba(15, 23, 42, 0.06)' }} />

                                        <div>
                                            <span style={{ fontSize: '0.62rem', fontWeight: '600', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '0.45rem' }}>Rewards</span>
                                            <div style={{
                                                display: 'flex', alignItems: 'center', gap: '0.6rem',
                                                background: '#f8fafc', padding: '0.7rem 0.85rem',
                                                borderRadius: '12px', border: '1px solid rgba(15, 23, 42, 0.06)'
                                            }}>
                                                <Zap size={15} strokeWidth={2.2} color={tier.accent} style={{ flexShrink: 0 }} />
                                                <span style={{ fontSize: '0.78rem', fontWeight: '550', color: '#0f172a', lineHeight: 1.3 }}>
                                                    {tier.benefit}
                                                </span>
                                            </div>
                                        </div>

                                        {!isCompleted && (
                                            <button
                                                type="button"
                                                onClick={() => { setActiveTierIdx(null); navigate('/upload'); }}
                                                style={{
                                                    width: '100%', padding: '0.68rem',
                                                    background: tier.bgGrad,
                                                    border: 'none', borderRadius: '12px',
                                                    color: '#fff', fontWeight: '600', fontSize: '0.76rem',
                                                    cursor: 'pointer', letterSpacing: '0.3px',
                                                    boxShadow: `0 6px 16px ${tier.pulseColor}`,
                                                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
                                                    touchAction: 'manipulation'
                                                }}
                                            >
                                                <Upload size={13} /> Upload Notes to Unlock
                                            </button>
                                        )}
                                    </div>
                                </motion.div>
                            </motion.div>
                        );
                    })()}
                </AnimatePresence>,
                document.body
            )}
        </main>
    );
};

export default Leaderboard;
