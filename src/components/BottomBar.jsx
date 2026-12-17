import React, { memo, useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Home, Trophy, Shield, Upload, User, LayoutGrid, Edit3, UploadCloud, Zap, BarChart3, Settings, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useConfig } from '../context/ConfigContext';
import { isAdminUser } from '../utils/adminAuth';
import { createFastTouchNavProps } from '../utils/mobileNav';
import { prefetchRoute } from '../routes/routeLoaders';
import Avatar from './Avatar';
import { ConfirmModal } from './Feedback';

const BottomBar = ({ hidden }) => {
    const { currentUser, userProfile, logout } = useAuth();
    const { showLeaderboard } = useConfig();
    const location = useLocation();
    const navigate = useNavigate();

    const isActive = (path) => location.pathname === path;

    const [hasVisitedWorkspace, setHasVisitedWorkspace] = useState(
        () => localStorage.getItem('noteground_has_visited_workspace') === 'true'
    );
    const [menuRouteKey, setMenuRouteKey] = useState(null);
    const [showLogoutModal, setShowLogoutModal] = useState(false);

    const profileTriggerRef = useRef(null);
    const profileMenuRef = useRef(null);
    const touchTapRef = useRef({ active: false, startX: 0, startY: 0, handled: false });

    const isOnProfile = isActive('/profile');
    const currentRouteKey = `${location.pathname}${location.search}`;
    const showProfileMenu = isOnProfile && !hidden && menuRouteKey === currentRouteKey;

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

    useEffect(() => {
        if (!showProfileMenu) return undefined;
        prefetchRoute('/activity');
        prefetchRoute('/settings');
        prefetchRoute('/credits');
        prefetchRoute('/upload');
        const handleOutside = (e) => {
            if (
                profileMenuRef.current?.contains(e.target) ||
                profileTriggerRef.current?.contains(e.target)
            ) {
                return;
            }
            setMenuRouteKey(null);
        };
        const handleKey = (e) => {
            if (e.key === 'Escape') setMenuRouteKey(null);
        };
        window.addEventListener('pointerdown', handleOutside);
        window.addEventListener('keydown', handleKey);
        return () => {
            window.removeEventListener('pointerdown', handleOutside);
            window.removeEventListener('keydown', handleKey);
        };
    }, [showProfileMenu]);

    if (location.pathname.startsWith('/admin') || location.pathname === '/support' || 
        location.pathname === '/credits' || location.pathname.startsWith('/note/') || location.pathname.startsWith('/notes/') || 
        location.pathname === '/privacy' || location.pathname === '/guidelines' ||
        location.pathname === '/messages' || location.pathname.startsWith('/chat/') ||
        location.pathname === '/notifications') {
        return null;
    }

    const uploadTarget = currentUser ? '/upload' : '/login';

    const quickActionItems = [
        { icon: Edit3, label: 'Edit Profile', to: '/profile?modal=edit_profile', color: '#334155' },
        { icon: UploadCloud, label: 'Upload Notes', to: '/upload', color: '#2563eb' },
        { icon: Zap, label: 'Manage Credits', to: '/credits', color: '#059669' },
        { icon: BarChart3, label: 'Performance Hub', to: '/activity', color: '#4f46e5' },
        { icon: Settings, label: 'Account Settings', to: '/settings', color: '#0f172a' }
    ];

    const handleProfilePress = () => {
        if (!isOnProfile) {
            setMenuRouteKey(null);
            navigate('/profile');
            return;
        }
        setMenuRouteKey(prev => (prev === currentRouteKey ? null : currentRouteKey));
    };

    const handleConfirmLogout = async () => {
        try {
            await logout();
            setShowLogoutModal(false);
            navigate('/');
        } catch (err) {
            console.error('Logout error:', err);
        }
    };

    const avatarSrc = currentUser?.photoURL || userProfile?.profilePic || userProfile?.photoURL;
    const avatarName = userProfile?.name || currentUser?.displayName;

    return (
        <>
            {currentUser && showProfileMenu && (
                <div
                    ref={profileMenuRef}
                    role="menu"
                    aria-label="Profile Quick Actions"
                    className="bottom-profile-menu hide-desktop"
                    style={{
                        position: 'fixed',
                        bottom: 'calc(70px + env(safe-area-inset-bottom))',
                        right: '0.75rem',
                        zIndex: 1050,
                        minWidth: '210px',
                        background: '#ffffff',
                        borderRadius: '18px',
                        padding: '0.45rem',
                        border: '1px solid rgba(15, 23, 42, 0.08)',
                        boxShadow: '0 16px 36px rgba(15, 23, 42, 0.16), 0 3px 8px rgba(15, 23, 42, 0.06)'
                    }}
                >
                    <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.55rem',
                        padding: '0.45rem 0.6rem 0.5rem',
                        borderBottom: '1px solid rgba(15, 23, 42, 0.07)',
                        marginBottom: '0.25rem'
                    }}>
                        <Avatar src={avatarSrc} name={avatarName} size="28px" borderSize="1px" />
                        <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontSize: '0.75rem', fontWeight: '650', color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {avatarName || 'Student'}
                            </div>
                        </div>
                    </div>

                    {quickActionItems.map((action) => {
                        const navProps = createFastTouchNavProps(navigate, action.to, () => setMenuRouteKey(null));
                        return (
                        <Link
                            key={action.label}
                            to={action.to}
                            role="menuitem"
                            {...navProps}
                            onPointerUp={(e) => {
                                navProps.onPointerUp(e);
                                setMenuRouteKey(null);
                            }}
                            style={{
                                width: '100%',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.6rem',
                                padding: '0.5rem 0.65rem',
                                borderRadius: '10px',
                                color: action.color,
                                fontSize: '0.76rem',
                                fontWeight: '550',
                                textDecoration: 'none',
                                touchAction: 'manipulation'
                            }}
                        >
                            <action.icon size={14} strokeWidth={2} style={{ flexShrink: 0 }} />
                            <span>{action.label}</span>
                        </Link>
                        );
                    })}

                    <div style={{ height: '1px', background: 'rgba(15, 23, 42, 0.07)', margin: '0.25rem 0.4rem' }} />
                    <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                            setMenuRouteKey(null);
                            setShowLogoutModal(true);
                        }}
                        style={{
                            width: '100%',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.6rem',
                            padding: '0.5rem 0.65rem',
                            border: 'none',
                            background: 'transparent',
                            borderRadius: '10px',
                            color: '#dc2626',
                            fontSize: '0.76rem',
                            fontWeight: '550',
                            cursor: 'pointer',
                            textAlign: 'left',
                            touchAction: 'manipulation'
                        }}
                    >
                        <LogOut size={14} strokeWidth={2} style={{ flexShrink: 0 }} />
                        <span>Log Out</span>
                    </button>
                </div>
            )}

            <nav
                className="bottom-nav hide-desktop"
                aria-label="Mobile Navigation"
                style={{
                    height: '62px',
                    flexShrink: 0,
                    background: 'rgba(255, 255, 255, 0.98)',
                    display: 'flex',
                    justifyContent: 'space-around',
                    alignItems: 'center',
                    paddingBottom: 'calc(4px + env(safe-area-inset-bottom))',
                    boxShadow: '0 -4px 16px rgba(0, 0, 0, 0.05)',
                    zIndex: 1001,
                    borderTop: '1px solid rgba(0, 0, 0, 0.06)',
                    position: 'absolute',
                    bottom: 0,
                    left: 0,
                    right: 0,
                    width: '100%',
                    transform: hidden ? 'translate3d(0, 120%, 0)' : 'translate3d(0, 0, 0)',
                    transition: 'transform 0.2s cubic-bezier(0.16, 1, 0.3, 1)'
                }}
            >
                <Link to="/" {...createFastTouchNavProps(navigate, '/')} className={`bottom-nav-item ${isActive('/') ? 'active' : ''}`}>
                    <Home size={18} strokeWidth={isActive('/') ? 2.4 : 1.8} />
                    <span className="bottom-nav-label">Home</span>
                </Link>

                <Link to="/workspace" {...createFastTouchNavProps(navigate, '/workspace')} className={`bottom-nav-item ${isActive('/workspace') ? 'active' : ''}`} style={{ position: 'relative' }}>
                    <div style={{ position: 'relative', display: 'inline-flex' }}>
                        <LayoutGrid size={18} strokeWidth={isActive('/workspace') ? 2.4 : 1.8} />
                        {!hasVisitedWorkspace && (
                            <span style={{
                                position: 'absolute',
                                top: '-2px',
                                right: '-2px',
                                width: '7px',
                                height: '7px',
                                borderRadius: '50%',
                                background: 'linear-gradient(135deg, #a855f7 0%, #6366f1 100%)',
                                boxShadow: '0 0 6px #6366f1',
                                border: '1.5px solid var(--white)'
                            }} />
                        )}
                    </div>
                    <span className="bottom-nav-label">Tools</span>
                </Link>

                {showLeaderboard && (
                    <Link to="/rank" {...createFastTouchNavProps(navigate, '/rank')} className={`bottom-nav-item ${isActive('/rank') ? 'active' : ''}`}>
                        <Trophy size={18} strokeWidth={isActive('/rank') ? 2.4 : 1.8} />
                        <span className="bottom-nav-label">Rank</span>
                    </Link>
                )}

                {isAdminUser(currentUser) && (
                    <Link to="/admin" {...createFastTouchNavProps(navigate, '/admin')} className={`bottom-nav-item ${isActive('/admin') ? 'active' : ''}`}>
                        <Shield size={18} strokeWidth={isActive('/admin') ? 2.4 : 1.8} />
                        <span className="bottom-nav-label">Console</span>
                    </Link>
                )}

                <Link to={uploadTarget} {...createFastTouchNavProps(navigate, uploadTarget)} className={`bottom-nav-item ${isActive('/upload') ? 'active' : ''}`}>
                    <Upload size={18} strokeWidth={isActive('/upload') ? 2.4 : 1.8} />
                    <span className="bottom-nav-label">Upload</span>
                </Link>

                {currentUser ? (
                    <button
                        ref={profileTriggerRef}
                        type="button"
                        aria-label={isOnProfile ? 'Profile Quick Actions' : 'Profile'}
                        aria-haspopup={isOnProfile ? 'menu' : undefined}
                        aria-expanded={isOnProfile ? showProfileMenu : undefined}
                        className={`bottom-nav-item ${isOnProfile || showProfileMenu ? 'active' : ''}`}
                        onPointerDown={(e) => {
                            prefetchRoute('/profile');
                            if (isOnProfile) {
                                prefetchRoute('/activity');
                                prefetchRoute('/settings');
                            }
                            if (e.pointerType !== 'touch' || e.isPrimary === false) return;
                            touchTapRef.current = { active: true, startX: e.clientX, startY: e.clientY, handled: false };
                        }}
                        onPointerUp={(e) => {
                            if (e.pointerType !== 'touch' || !touchTapRef.current.active) return;
                            touchTapRef.current.active = false;
                            const moved = Math.hypot(e.clientX - touchTapRef.current.startX, e.clientY - touchTapRef.current.startY);
                            if (moved <= 10) {
                                touchTapRef.current.handled = true;
                                handleProfilePress();
                            }
                        }}
                        onPointerCancel={() => { touchTapRef.current.active = false; }}
                        onClick={() => {
                            if (touchTapRef.current.handled) {
                                touchTapRef.current.handled = false;
                                return;
                            }
                            handleProfilePress();
                        }}
                        style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', touchAction: 'manipulation' }}
                    >
                        <div style={{
                            borderRadius: '50%',
                            padding: '1px',
                            border: isOnProfile || showProfileMenu ? '1.5px solid var(--primary)' : '1.5px solid transparent',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center'
                        }}>
                            <Avatar src={avatarSrc} name={avatarName} size="21px" borderSize="1px" />
                        </div>
                        <span className="bottom-nav-label">Profile</span>
                    </button>
                ) : (
                    <Link to="/login" {...createFastTouchNavProps(navigate, '/login')} className={`bottom-nav-item ${isActive('/login') ? 'active' : ''}`}>
                        <User size={18} strokeWidth={isActive('/login') ? 2.4 : 1.8} />
                        <span className="bottom-nav-label">Join</span>
                    </Link>
                )}
            </nav>

            <ConfirmModal
                isOpen={showLogoutModal}
                title="Log Out?"
                message="Are you sure you want to log out of your account?"
                confirmText="Log Out"
                onConfirm={handleConfirmLogout}
                onCancel={() => setShowLogoutModal(false)}
            />
        </>
    );
};

export default memo(BottomBar);
