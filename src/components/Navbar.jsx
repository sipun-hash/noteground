import React, { useState, useEffect, useMemo, memo } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Upload, Shield, Zap, Trophy, Bell, MessageSquare, Search, LayoutGrid, HelpCircle } from 'lucide-react';
import Avatar from './Avatar';
import { useConfig } from '../context/ConfigContext';
import { ConfirmModal } from './Feedback';
import { collection, query, onSnapshot } from 'firebase/firestore';
import { db } from '../services/firebase';
import { isAdminUser } from '../utils/adminAuth';
import { createFastTouchNavProps } from '../utils/mobileNav';

const Navbar = () => {
    const { currentUser, userProfile, logout } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const { siteName, logoURL, showLeaderboard } = useConfig();
    const [showLogoutModal, setShowLogoutModal] = useState(false);
    const [logoLoaded, setLogoLoaded] = useState(false);

    const [hasVisitedWorkspace, setHasVisitedWorkspace] = useState(
        () => localStorage.getItem('noteground_has_visited_workspace') === 'true'
    );

    useEffect(() => {
        const checkVisited = () => {
            setHasVisitedWorkspace(localStorage.getItem('noteground_has_visited_workspace') === 'true');
        };
        window.addEventListener('workspace_visited_change', checkVisited);
        window.addEventListener('storage', checkVisited);
        return () => {
            window.removeEventListener('workspace_visited_change', checkVisited);
            window.removeEventListener('storage', checkVisited);
        };
    }, []);

    const [scheduledPending, setScheduledPending] = useState([]);
    const [currentTime, setCurrentTime] = useState(() => Date.now());

    // Tick only when scheduled broadcasts exist
    useEffect(() => {
        if (!scheduledPending.length) return undefined;
        const timer = setInterval(() => setCurrentTime(Date.now()), 30000);
        return () => clearInterval(timer);
    }, [scheduledPending.length]);

    useEffect(() => {
        if (!currentUser) return;
        const q = query(collection(db, 'scheduled_broadcasts'));
        return onSnapshot(q, s => {
            setScheduledPending(s.docs.map(d => ({ ...d.data(), id: d.id })));
        });
    }, [currentUser]);

    const unreadCount = useMemo(() => {
        const list = [
            ...(userProfile?.notifications || []),
            ...scheduledPending.filter(d => {
                if (d.isModal) return false;
                if (!d.scheduledTime || d.scheduledTime > currentTime) return false;
                if (d.target === 'verified' && !userProfile?.verified) return false;
                if (d.target === 'new') {
                    const isNew = userProfile?.createdAt && (currentTime - userProfile.createdAt.toMillis()) < 604800000;
                    if (!isNew) return false;
                }
                return true;
            })
        ];
        const seen = new Set();
        let unread = 0;
        for (const n of list) {
            if (seen.has(n.id)) continue;
            seen.add(n.id);
            if (!n.read) unread += 1;
        }
        return unread;
    }, [userProfile?.notifications, userProfile?.verified, userProfile?.createdAt, scheduledPending, currentTime]);

    const handleConfirmLogout = async () => {
        try {
            setShowLogoutModal(false);
            await logout();
            navigate('/login');
        } catch (e) {
            console.error(e);
        }
    };

    const isActive = (path) => location.pathname === path;

    return (
        <>
            <style>{`
                @media (max-width: 768px) {
                    .hide-on-mobile { display: none !important; }
                    .nav-header { 
                        padding: 0.55rem 1rem !important; 
                        border-radius: 0 !important; 
                        border: none !important; 
                        border-bottom: none !important; 
                        box-shadow: none !important;
                        background: rgba(255, 255, 255, 0.98) !important;
                        backdrop-filter: none !important;
                        -webkit-backdrop-filter: none !important;
                        margin: 0 !important; 
                        width: 100% !important; 
                        max-width: 100% !important; 
                        top: 0 !important; 
                        flex-shrink: 0 !important;
                        transform: translate3d(-50%, var(--mobile-nav-push, 0px), 0) !important;
                        opacity: var(--mobile-nav-opacity, 1);
                        will-change: transform, opacity;
                    }
                    html.mobile-sticky-search-active .nav-header {
                        pointer-events: none !important;
                    }
                    .nav-circle-btn,
                    .nav-circle-btn:hover {
                        background: transparent !important;
                        box-shadow: none !important;
                        border: none !important;
                        border-radius: 0 !important;
                        width: 32px !important;
                        height: 32px !important;
                        color: var(--text-muted) !important;
                    }
                    .nav-circle-btn.is-active {
                        color: var(--primary) !important;
                    }
                    .nav-circle-btn svg {
                        width: 18px !important;
                        height: 18px !important;
                    }
                    .nav-circle-badge {
                        top: -1px !important;
                        right: -2px !important;
                        border-color: #ffffff !important;
                    }
                    .nav-header.bounties-mobile-hide,
                    .nav-header.activity-mobile-hide {
                        display: none !important;
                    }
                    .nav-logo-wrap {
                        width: 44px !important;
                        height: 44px !important;
                    }
                    .bottom-nav { display: flex !important; flex-shrink: 0 !important; }
                }
                @media (hover: hover) {
                    .nav-credits-pill:hover {
                        transform: translateY(-2px);
                        box-shadow: 0 8px 16px -2px rgba(16,185,129,0.3), inset 0 2px 4px rgba(255,255,255,1) !important;
                    }
                    .nav-circle-btn:hover {
                        box-shadow: var(--shadow-inset) !important;
                    }
                }
                /* Depth Hover Utilities */
                .nav-link-depth:hover {
                    box-shadow: 0 6px 14px -2px rgba(0,0,0,0.08), inset 0 2px 4px rgba(255,255,255,1) !important;
                    background: #ffffff !important;
                    border: 1px solid rgba(0,0,0,0.04) !important;
                    transform: translateY(-1px);
                }
                /* Logo skeleton shimmer */
                @keyframes navLogoSkeletonShimmer {
                    0%   { background-position: 200% 0; }
                    100% { background-position: -200% 0; }
                }
                .nav-brand-link {
                    transition: opacity 0.2s ease;
                }
                .nav-brand-link:hover {
                    opacity: 0.82;
                }
                .nav-brand-link:hover .nav-logo-wrap {
                    box-shadow: 0 4px 14px rgba(109,40,217,0.18) !important;
                    transform: translateY(-1px);
                }
                @keyframes pulseGlow {
                    0%, 100% {
                        transform: scale(1);
                        box-shadow: 0 0 8px rgba(99, 102, 241, 0.4);
                    }
                    50% {
                        transform: scale(1.06);
                        box-shadow: 0 0 14px rgba(99, 102, 241, 0.7), 0 0 4px rgba(168, 85, 247, 0.5);
                    }
                }
                .nav-header {
                    --nav-gap: 0.6rem;
                    --nav-padding-y: 0.55rem;
                    --nav-padding-x: 1.1rem;
                    --nav-font-size: 0.85rem;
                }
                @media (max-width: 1280px) {
                    .nav-header {
                        --nav-gap: 0.45rem;
                        --nav-padding-y: 0.5rem;
                        --nav-padding-x: 0.85rem;
                        --nav-font-size: 0.82rem;
                    }
                }
                @media (max-width: 1100px) {
                    .nav-header {
                        --nav-gap: 0.35rem;
                        --nav-padding-y: 0.45rem;
                        --nav-padding-x: 0.7rem;
                        --nav-font-size: 0.8rem;
                    }
                    .nav-brand-text {
                        display: none !important;
                    }
                }
            `}</style>

            {/* ── Desktop / Tablet Navbar ── */}
            <nav className={`nav-header ${location.pathname === '/bounties' ? 'bounties-mobile-hide' : location.pathname === '/activity' ? 'activity-mobile-hide' : ''}`} style={{
                position: 'fixed', top: '1rem', zIndex: 1100,
                left: '50%', transform: 'translateX(-50%)',
                width: 'calc(100% - 2rem)',
                maxWidth: '1280px',
                padding: '0.45rem 1.75rem',
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                borderRadius: 'var(--radius-pill)',
                background: 'rgba(255, 255, 255, 0.9)',
                backdropFilter: 'blur(25px)',
                WebkitBackdropFilter: 'blur(25px)',
                boxShadow: '5px 5px 10px rgba(0, 0, 0, 0.15), inset 0 4px 10px rgba(255, 255, 255, 1)',
                gap: '1rem'
            }}>
                <Link to="/" {...createFastTouchNavProps(navigate, '/')} className="nav-brand-link" 
                    style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexShrink: 0, textDecoration: 'none' }}>

                    {/* ── Logo Icon Wrap ── */}
                    <div className="nav-logo-wrap" style={{
                        position: 'relative',
                        width: '48px', height: '48px',
                        flexShrink: 0,
                        borderRadius: '100px',
                        background: '#ffffff',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        overflow: 'hidden',
                        transition: 'box-shadow 0.25s ease, transform 0.25s ease',
                    }}>
                        {/* Skeleton while loading */}
                        {!logoLoaded && (
                            <span style={{
                                position: 'absolute', inset: 0,
                                background: '#f3f4f6',
                                backgroundImage: 'linear-gradient(90deg, #f3f4f6 0%, #e5e7eb 50%, #f3f4f6 100%)',
                                backgroundSize: '200% 100%',
                                animation: 'navLogoSkeletonShimmer 1.4s ease-in-out infinite',
                            }} />
                        )}
                        <img
                            className="nav-logo-icon"
                            src={logoURL || '/Untitled design.png'}
                            alt={siteName || 'Noteground'}
                            width={40}
                            height={40}
                            decoding="async"
                            onLoad={() => setLogoLoaded(true)}
                            style={{
                                width: '82%', height: '82%',
                                objectFit: 'contain',
                                opacity: logoLoaded ? 1 : 0,
                                transition: 'opacity 0.3s ease',
                                display: 'block',
                            }}
                        />
                    </div>

                    {/* ── Wordmark ── */}
                    <div className="hide-on-mobile nav-brand-text" style={{ display: 'flex', lineHeight: 1 }}>
                        <span style={{
                            fontWeight: '800',
                            fontSize: '1.08rem',
                            letterSpacing: '-0.04em',
                            color: '#3b0764',
                            userSelect: 'none',
                        }}>
                            {siteName || 'Noteground'}
                        </span>
                    </div>
                </Link>

                {/* Desktop links */}
                <div style={{ display: 'flex', gap: 'var(--nav-gap)', alignItems: 'center' }}>
                    <Link to="/" {...createFastTouchNavProps(navigate, '/')} className="hide-on-mobile nav-link-depth" 
                        style={{
                        padding: 'var(--nav-padding-y) var(--nav-padding-x)', borderRadius: 'var(--radius-pill)',
                        fontWeight: '800', fontSize: 'var(--nav-font-size)',
                        color: isActive('/') ? 'var(--primary)' : 'var(--text-muted)',
                        background: isActive('/') ? '#ffffff' : 'transparent',
                        boxShadow: isActive('/') ? '0 8px 16px -4px rgba(0,0,0,0.1), 0 4px 8px -2px rgba(0,0,0,0.05), inset 0 2px 4px rgba(255,255,255,1)' : '0 2px 4px transparent',
                        border: isActive('/') ? '1px solid rgba(0,0,0,0.02)' : '1px solid transparent',
                        transition: 'background 0.14s ease, color 0.14s ease, transform 0.12s ease'
                    }}>Browse</Link>

                    <Link to="/search" {...createFastTouchNavProps(navigate, '/search')} className="hide-on-mobile nav-link-depth" 
                        style={{
                        padding: 'var(--nav-padding-y) var(--nav-padding-x)', borderRadius: 'var(--radius-pill)',
                        fontWeight: '800', fontSize: 'var(--nav-font-size)',
                        color: isActive('/search') ? 'var(--primary)' : 'var(--text-muted)',
                        background: isActive('/search') ? '#ffffff' : 'transparent',
                        boxShadow: isActive('/search') ? '0 8px 16px -4px rgba(0,0,0,0.1), 0 4px 8px -2px rgba(0,0,0,0.05), inset 0 2px 4px rgba(255,255,255,1)' : '0 2px 4px transparent',
                        border: isActive('/search') ? '1px solid rgba(0,0,0,0.02)' : '1px solid transparent',
                        transition: 'background 0.14s ease, color 0.14s ease, transform 0.12s ease', display: 'flex', alignItems: 'center', gap: '0.4rem'
                    }}><Search size={14} /> Search</Link>

                    <Link to="/bounties" {...createFastTouchNavProps(navigate, '/bounties')} className="hide-on-mobile nav-link-depth" 
                        style={{
                        padding: 'var(--nav-padding-y) var(--nav-padding-x)', borderRadius: 'var(--radius-pill)',
                        fontWeight: '800', fontSize: 'var(--nav-font-size)',
                        color: isActive('/bounties') ? 'var(--primary)' : 'var(--text-muted)',
                        background: isActive('/bounties') ? '#ffffff' : 'transparent',
                        boxShadow: isActive('/bounties') ? '0 8px 16px -4px rgba(0,0,0,0.1), 0 4px 8px -2px rgba(0,0,0,0.05), inset 0 2px 4px rgba(255,255,255,1)' : '0 2px 4px transparent',
                        border: isActive('/bounties') ? '1px solid rgba(0,0,0,0.02)' : '1px solid transparent',
                        transition: 'background 0.15s ease, color 0.15s ease', display: 'flex', alignItems: 'center', gap: '0.4rem'
                    }}><HelpCircle size={14} /> Bounties</Link>

                    <Link to="/workspace" {...createFastTouchNavProps(navigate, '/workspace')} className="hide-on-mobile nav-link-depth" 
                        style={{
                        padding: 'var(--nav-padding-y) var(--nav-padding-x)', borderRadius: 'var(--radius-pill)',
                        fontWeight: '800', fontSize: 'var(--nav-font-size)',
                        color: isActive('/workspace') ? 'var(--primary)' : 'var(--text-muted)',
                        background: isActive('/workspace') ? '#ffffff' : 'transparent',
                        boxShadow: isActive('/workspace') ? '0 8px 16px -4px rgba(0,0,0,0.1), 0 4px 8px -2px rgba(0,0,0,0.05), inset 0 2px 4px rgba(255,255,255,1)' : '0 2px 4px transparent',
                        border: isActive('/workspace') ? '1px solid rgba(0,0,0,0.02)' : '1px solid transparent',
                        transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)', display: 'flex', alignItems: 'center', gap: '0.4rem'
                    }}>
                        <LayoutGrid size={14} /> 
                        Tools
                        {!hasVisitedWorkspace && (
                            <span style={{
                                background: 'linear-gradient(135deg, #a855f7 0%, #6366f1 100%)',
                                color: 'white',
                                fontSize: '0.6rem',
                                fontWeight: '900',
                                padding: '1px 5px',
                                borderRadius: '50px',
                                letterSpacing: '0.5px',
                                textTransform: 'uppercase',
                                animation: 'pulseGlow 2s infinite ease-in-out',
                                display: 'inline-flex',
                                alignItems: 'center',
                                border: '1.5px solid white'
                            }}>New</span>
                        )}
                    </Link>

                    {showLeaderboard && (
                        <Link to="/rank" {...createFastTouchNavProps(navigate, '/rank')} className="hide-on-mobile nav-link-depth" 
                            style={{
                            padding: 'var(--nav-padding-y) var(--nav-padding-x)', borderRadius: 'var(--radius-pill)',
                            fontWeight: '800', fontSize: 'var(--nav-font-size)',
                            color: isActive('/rank') ? '#f59e0b' : 'var(--text-muted)',
                            background: isActive('/rank') ? '#fffbeb' : 'transparent',
                            boxShadow: isActive('/rank') ? '0 8px 16px -4px rgba(245,158,11,0.25), inset 0 2px 4px rgba(255,255,255,1)' : '0 2px 4px transparent',
                            border: isActive('/rank') ? '1px solid rgba(245,158,11,0.15)' : '1px solid transparent',
                            transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)', display: 'flex', alignItems: 'center', gap: '0.4rem'
                        }}><Trophy size={14} /> Rank</Link>
                    )}

                    {currentUser ? (
                        <>
                            {isAdminUser(currentUser) && (
                                <Link to="/admin" {...createFastTouchNavProps(navigate, '/admin')} className="hide-on-mobile" style={{
                                    padding: '0.5rem 1rem',
                                    borderRadius: 'var(--radius-pill)',
                                    fontWeight: '700', fontSize: '0.8rem',
                                    background: '#f59e0b', color: '#fff',
                                    display: 'inline-flex', alignItems: 'center', gap: '0.4rem',
                                    boxShadow: '2px 2px 8px rgba(245,158,11,0.35)',
                                    transition: 'all 0.2s'
                                }}>
                                    <Shield size={14} /> Console
                                </Link>
                            )}
                            <Link to="/credits" {...createFastTouchNavProps(navigate, '/credits')} className="nav-credits-pill"
                                style={{
                                display: 'flex', alignItems: 'center', gap: '6px',
                                background: 'linear-gradient(135deg, #ecfdf5, #d1fae5)',
                                color: '#059669', padding: '0.45rem 1rem', borderRadius: '50px',
                                fontWeight: '900', fontSize: '0.8rem', cursor: 'pointer',
                                boxShadow: '0 6px 12px -2px rgba(16,185,129,0.25), inset 0 2px 4px rgba(255,255,255,0.9)',
                                border: '1px solid rgba(16,185,129,0.15)',
                                transition: 'transform 0.14s ease, box-shadow 0.14s ease',
                                textDecoration: 'none'
                            }}
                                title="Manage Credits">
                                <Zap size={14} fill="currentColor" /> {userProfile?.credits ?? 5}
                            </Link>
                            <Link to="/upload" {...createFastTouchNavProps(navigate, '/upload')} className="hide-on-mobile btn-pill btn-dark" 
                                style={{ padding: 'var(--nav-padding-y) var(--nav-padding-x)', fontSize: 'var(--nav-font-size)' }}>
                                <Upload size={15} /> Upload
                            </Link>

                            {/* Messages Link */}
                            <Link to="/messages" {...createFastTouchNavProps(navigate, '/messages')}
                                className={`nav-circle-btn ${isActive('/messages') || location.pathname.startsWith('/chat/') ? 'is-active' : ''}`}
                                style={{
                                    position: 'relative', width: '36px', height: '36px', borderRadius: '50%',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    background: isActive('/messages') || location.pathname.startsWith('/chat/') ? 'var(--primary)' : 'var(--bg-main)',
                                    color: isActive('/messages') || location.pathname.startsWith('/chat/') ? '#fff' : 'var(--text-muted)',
                                    boxShadow: isActive('/messages') || location.pathname.startsWith('/chat/') ? 'var(--shadow-inset)' : 'var(--shadow-dark), var(--shadow-light)',
                                    transition: 'background 0.12s ease, color 0.12s ease',
                                }}
                            >
                                <MessageSquare size={16} />
                                {userProfile?.unreadMessages > 0 && (
                                    <span className="nav-circle-badge" style={{
                                        position: 'absolute', top: '-4px', right: '-4px', background: 'var(--primary)', color: '#fff',
                                        fontSize: '0.625rem', fontWeight: '900', padding: '1px 5px', borderRadius: '50px',
                                        border: '2px solid var(--bg-main)', minWidth: '16px', textAlign: 'center', lineHeight: 1.2
                                    }}>
                                        {userProfile.unreadMessages}
                                    </span>
                                )}
                            </Link>

                            {/* Notification Bell */}
                            <Link to="/notifications" {...createFastTouchNavProps(navigate, '/notifications')}
                                className={`nav-circle-btn ${isActive('/notifications') ? 'is-active' : ''}`}
                                style={{
                                    position: 'relative', width: '36px', height: '36px', borderRadius: '50%',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    background: isActive('/notifications') ? 'var(--primary)' : 'var(--bg-main)',
                                    color: isActive('/notifications') ? '#fff' : 'var(--text-muted)',
                                    boxShadow: isActive('/notifications') ? 'var(--shadow-inset)' : 'var(--shadow-dark), var(--shadow-light)',
                                    transition: 'background 0.12s ease, color 0.12s ease',
                                }}
                            >
                                <Bell size={16} />
                                {unreadCount > 0 && (
                                    <span className="nav-circle-badge" style={{
                                        position: 'absolute', top: '-4px', right: '-4px', background: '#dc2626', color: '#fff',
                                        fontSize: '0.625rem', fontWeight: '900', padding: '1px 5px', borderRadius: '50px',
                                        border: '2px solid var(--bg-main)', minWidth: '16px', textAlign: 'center', lineHeight: 1.2
                                    }}>
                                        {unreadCount > 99 ? '99+' : unreadCount}
                                    </span>
                                )}
                            </Link>
                            <Link to="/profile" {...createFastTouchNavProps(navigate, '/profile')} className="hide-on-mobile">
                                <Avatar
                                    src={currentUser?.photoURL || userProfile?.profilePic || userProfile?.photoURL}
                                    name={userProfile?.name || currentUser?.displayName}
                                    size="36px"
                                    borderSize="1.5px"
                                />
                            </Link>

                        </>
                    ) : (
                        <Link to="/login" {...createFastTouchNavProps(navigate, '/login')} className="btn-pill btn-dark" 
                            style={{ padding: '0.55rem 1.25rem', fontSize: '0.875rem' }}>
                            Get Started
                        </Link>
                    )}
                </div>
            </nav>

            <ConfirmModal
                isOpen={showLogoutModal}
                title="Log Out?"
                message="Are you sure you want to end your current session?"
                confirmText="Log Out"
                onConfirm={handleConfirmLogout}
                onCancel={() => setShowLogoutModal(false)}
            />
        </>
    );
};


export default memo(Navbar);

