import SEO from '../components/SEO';
import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import {
    ChevronLeft,
    ChevronRight,
    Coins,
    Download,
    Edit3,
    FileText,
    HelpCircle,
    LogOut,
    Mail,
    PlusSquare,
    Shield,
    ShieldCheck,
    Smartphone,
    Trash2,
    User,
    Volume2,
    VolumeX,
    Zap
} from 'lucide-react';
import { ConfirmModal, AlertModal } from '../components/Feedback';
import DeleteAccountModal from '../components/DeleteAccountModal';
import { createFastTouchNavProps } from '../utils/mobileNav';
import { resolveAvatarSrc } from '../utils/profileAvatars';
import {
    isNotificationSoundEnabled,
    playCalmNotificationSound,
    setNotificationSoundEnabled
} from '../utils/notificationSound';

const Settings = () => {
    const { currentUser, userProfile, logout, loginWithGoogle, deleteUserAccount } = useAuth();
    const navigate = useNavigate();

    const [showLogoutModal, setShowLogoutModal] = useState(false);
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const [alertConfig, setAlertConfig] = useState({ isOpen: false, title: '', message: '', type: 'info' });
    const [soundEnabled, setSoundEnabled] = useState(() => isNotificationSoundEnabled());

    const handleToggleNotificationSound = () => {
        const next = !soundEnabled;
        setSoundEnabled(next);
        setNotificationSoundEnabled(next);
        if (next) {
            playCalmNotificationSound('notification', { force: true });
        }
    };

    const displayName = userProfile?.displayName || currentUser?.displayName || 'Student';
    const avatarSrc = resolveAvatarSrc(userProfile?.photoURL || currentUser?.photoURL);
    const userCredits = userProfile?.credits ?? 5;
    const isGoogleUser = Boolean(currentUser?.providerData?.some((p) => p.providerId === 'google.com'));

    const handleConfirmLogout = async () => {
        setShowLogoutModal(false);
        await logout();
        navigate('/login');
    };

    const handleSwitchAccount = async () => {
        try {
            await loginWithGoogle(true);
            window.location.reload();
        } catch (err) {
            console.error('Account switch failed:', err);
            setAlertConfig({
                isOpen: true,
                title: 'Account Switch Cancelled',
                message: 'Could not switch accounts right now. Please try again.',
                type: 'warning'
            });
        }
    };

    const handleDeleteAccount = async (password = null) => {
        await deleteUserAccount(password);
        setShowDeleteModal(false);
        navigate('/login');
    };

    const handleInstallPrompt = (mode) => {
        if (window.__openPwaInstallPrompt) {
            window.__openPwaInstallPrompt(mode);
            return;
        }
        setAlertConfig({
            isOpen: true,
            title: mode === 'shortcut' ? 'Add Home Screen Shortcut' : 'Install Noteground App',
            message: mode === 'shortcut'
                ? "Open your browser menu (three dots or Share icon) and select 'Add to Home screen' to create a 1-tap shortcut."
                : "Open your browser menu (three dots or Share icon) and select 'Install app' or 'Add to Home screen'.",
            type: 'info'
        });
    };

    const fastButtonNav = (to) => createFastTouchNavProps(navigate, to, () => navigate(to));

    return (
        <div className="settings-page-shell">
            <SEO title="Settings" description="Manage your Noteground account preferences and active sessions." noindex={true} />

            <style>{`
                .settings-page-shell {
                    min-height: 100vh;
                    background: radial-gradient(circle at 85% 0%, rgba(99, 102, 241, 0.05) 0%, transparent 45%), #f8fafc;
                    padding-bottom: 3.5rem;
                    font-family: var(--font-main, 'Outfit', sans-serif);
                }

                .settings-topbar {
                    position: sticky;
                    top: 0;
                    z-index: 100;
                    background: rgba(248, 250, 252, 0.86);
                    backdrop-filter: blur(16px);
                    -webkit-backdrop-filter: blur(16px);
                }

                .settings-topbar-inner {
                    max-width: 1120px;
                    margin: 0 auto;
                    padding: 0.85rem 1.25rem;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.75rem;
                }

                .settings-back-btn {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.45rem;
                    background: transparent;
                    border: none;
                    padding: 0.25rem 0.4rem 0.25rem 0;
                    color: #0f172a;
                    cursor: pointer;
                    touch-action: manipulation;
                    transition: transform 0.16s ease, color 0.16s ease;
                }

                .settings-back-btn:hover {
                    color: #4f46e5;
                }

                .settings-back-btn:hover .settings-back-icon {
                    transform: translateX(-2px);
                }

                .settings-back-icon {
                    transition: transform 0.16s ease;
                }

                .settings-title {
                    font-size: 1.05rem;
                    font-weight: 650;
                    margin: 0;
                    letter-spacing: -0.02em;
                    color: #0f172a;
                }

                .settings-topbar-credits {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.35rem;
                    padding: 0.36rem 0.75rem;
                    border-radius: 999px;
                    background: rgba(16, 185, 129, 0.1);
                    color: #047857;
                    border: 1px solid rgba(16, 185, 129, 0.18);
                    font-size: 0.74rem;
                    font-weight: 650;
                    cursor: pointer;
                    touch-action: manipulation;
                    transition: background 0.16s ease, transform 0.16s ease;
                }

                .settings-topbar-credits:hover {
                    background: rgba(16, 185, 129, 0.15);
                    transform: translateY(-1px);
                }

                .settings-content-wrapper {
                    max-width: 1120px;
                    margin: 0.65rem auto 0;
                    padding: 0 1.25rem;
                }

                .settings-desktop-grid {
                    display: grid;
                    grid-template-columns: 300px minmax(0, 1fr);
                    gap: 1.35rem;
                    align-items: start;
                }

                .settings-surface-card {
                    background: #ffffff;
                    border-radius: 20px;
                    border: 1px solid rgba(15, 23, 42, 0.06);
                    box-shadow: 0 10px 28px -14px rgba(15, 23, 42, 0.09), inset 0 1px 0 rgba(255, 255, 255, 0.9);
                    overflow: hidden;
                }

                .settings-profile-card {
                    padding: 1.65rem 1.35rem 1.35rem;
                    text-align: center;
                    position: sticky;
                    top: 72px;
                    background: linear-gradient(180deg, #ffffff 0%, #f8fafc 100%);
                }

                .settings-avatar-ring {
                    width: 68px;
                    height: 68px;
                    border-radius: 50%;
                    margin: 0 auto 0.85rem;
                    padding: 3px;
                    background: linear-gradient(135deg, rgba(99, 102, 241, 0.35), rgba(168, 85, 247, 0.25));
                    box-shadow: 0 8px 18px -6px rgba(99, 102, 241, 0.25);
                }

                .settings-avatar-inner {
                    width: 100%;
                    height: 100%;
                    border-radius: 50%;
                    overflow: hidden;
                    background: #f1f5f9;
                    border: 2px solid #ffffff;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                }

                .settings-profile-name {
                    font-size: 1rem;
                    font-weight: 650;
                    color: #0f172a;
                    margin: 0 0 0.2rem;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }

                .settings-profile-email {
                    font-size: 0.76rem;
                    font-weight: 450;
                    color: #64748b;
                    margin: 0 0 0.95rem;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 0.35rem;
                    min-width: 0;
                }

                .settings-profile-email span {
                    overflow: hidden;
                    text-overflow: ellipsis;
                    white-space: nowrap;
                }

                .settings-profile-pills {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 0.45rem;
                    flex-wrap: wrap;
                    margin-bottom: 1.1rem;
                }

                .settings-status-pill {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.3rem;
                    font-size: 0.7rem;
                    font-weight: 600;
                    padding: 0.28rem 0.65rem;
                    border-radius: 999px;
                    background: rgba(99, 102, 241, 0.08);
                    color: #4f46e5;
                    border: 1px solid rgba(99, 102, 241, 0.14);
                }

                .settings-credits-pill {
                    background: rgba(16, 185, 129, 0.09);
                    color: #047857;
                    border-color: rgba(16, 185, 129, 0.18);
                    cursor: pointer;
                }

                .settings-profile-actions {
                    display: flex;
                    flex-direction: column;
                    gap: 0.45rem;
                }

                .settings-edit-btn {
                    width: 100%;
                    padding: 0.62rem 0.95rem;
                    border-radius: 12px;
                    border: 1px solid rgba(15, 23, 42, 0.08);
                    background: #ffffff;
                    color: #0f172a;
                    font-size: 0.8rem;
                    font-weight: 600;
                    cursor: pointer;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    gap: 0.45rem;
                    box-shadow: 0 2px 6px rgba(15, 23, 42, 0.04);
                    touch-action: manipulation;
                    transition: border-color 0.16s ease, background 0.16s ease, transform 0.16s ease;
                }

                .settings-edit-btn:hover {
                    border-color: rgba(99, 102, 241, 0.3);
                    background: #fafaff;
                    transform: translateY(-1px);
                }

                .settings-sections-stack {
                    display: flex;
                    flex-direction: column;
                    gap: 0.95rem;
                }

                .settings-group-header {
                    padding: 0.85rem 1.15rem 0.55rem;
                    display: flex;
                    align-items: center;
                    gap: 0.45rem;
                    font-size: 0.7rem;
                    font-weight: 650;
                    letter-spacing: 0.06em;
                    text-transform: uppercase;
                    color: #64748b;
                }

                .settings-group-list {
                    display: flex;
                    flex-direction: column;
                }

                .settings-action-item {
                    width: 100%;
                    padding: 0.78rem 1.15rem;
                    border: none;
                    border-top: 1px solid rgba(15, 23, 42, 0.045);
                    background: transparent;
                    display: flex;
                    align-items: center;
                    gap: 0.85rem;
                    cursor: pointer;
                    text-align: left;
                    font-family: inherit;
                    touch-action: manipulation;
                    transition: background 0.15s ease;
                }

                .settings-action-item:first-child {
                    border-top: none;
                }

                .settings-action-item:hover {
                    background: rgba(99, 102, 241, 0.035);
                }

                .settings-action-item:active {
                    background: rgba(99, 102, 241, 0.06);
                }

                .settings-action-icon {
                    flex-shrink: 0;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                }

                .settings-action-body {
                    flex: 1;
                    min-width: 0;
                }

                .settings-action-title {
                    font-size: 0.86rem;
                    font-weight: 550;
                    color: #0f172a;
                    display: flex;
                    align-items: center;
                    gap: 0.45rem;
                    flex-wrap: wrap;
                }

                .settings-action-chevron {
                    color: #94a3b8;
                    flex-shrink: 0;
                    transition: transform 0.15s ease, color 0.15s ease;
                }

                .settings-action-item:hover .settings-action-chevron {
                    transform: translateX(2px);
                    color: #6366f1;
                }

                .settings-inline-tag {
                    font-size: 0.6rem;
                    font-weight: 700;
                    padding: 0.12rem 0.48rem;
                    border-radius: 999px;
                    letter-spacing: 0.03em;
                }

                .settings-danger-card {
                    background: linear-gradient(180deg, rgba(254, 242, 242, 0.55) 0%, rgba(255, 255, 255, 0.96) 100%);
                    border: 1px solid rgba(239, 68, 68, 0.18);
                }

                .settings-danger-item:hover {
                    background: rgba(239, 68, 68, 0.06);
                }

                .settings-danger-item:hover .settings-action-chevron {
                    color: #ef4444;
                }

                .mobile-only-profile {
                    display: none;
                }

                @media (max-width: 960px) {
                    .settings-topbar-inner {
                        padding: 0.75rem 0.95rem;
                    }
                    .settings-content-wrapper {
                        padding: 0 0.85rem;
                        margin-top: 0.35rem;
                    }
                    .settings-desktop-grid {
                        display: block;
                    }
                    .desktop-only-profile {
                        display: none;
                    }
                    .mobile-only-profile {
                        display: block;
                        margin-bottom: 0.9rem;
                    }
                    .settings-mobile-profile-inner {
                        padding: 0.95rem 1rem;
                        display: flex;
                        align-items: center;
                        justify-content: space-between;
                        gap: 0.75rem;
                    }
                    .settings-sections-stack {
                        gap: 0.75rem;
                    }
                    .settings-surface-card {
                        border-radius: 16px;
                    }
                    .settings-action-item {
                        padding: 0.78rem 1rem;
                    }
                    .settings-group-header {
                        padding: 0.75rem 1rem 0.45rem;
                    }
                }

                @media (max-width: 768px) {
                    .settings-topbar {
                        backdrop-filter: none;
                        -webkit-backdrop-filter: none;
                        background: rgba(248, 250, 252, 0.97);
                    }
                }
            `}</style>

            {/* Clean Sticky Top Bar */}
            <header className="settings-topbar">
                <div className="settings-topbar-inner">
                    <button
                        type="button"
                        {...fastButtonNav('/profile')}
                        className="settings-back-btn"
                        aria-label="Back to Profile"
                    >
                        <ChevronLeft size={20} strokeWidth={2.2} className="settings-back-icon" />
                        <h1 className="settings-title">Settings</h1>
                    </button>

                    <button
                        type="button"
                        {...fastButtonNav('/credits')}
                        className="settings-topbar-credits"
                        aria-label="Manage Credits"
                    >
                        <Coins size={13} strokeWidth={2.2} />
                        <span>{userCredits} Credits</span>
                    </button>
                </div>
            </header>

            <div className="settings-content-wrapper">
                <div className="settings-desktop-grid">
                    {/* Desktop Profile Sidebar Card */}
                    <aside className="desktop-only-profile">
                        <div className="settings-surface-card settings-profile-card">
                            <div className="settings-avatar-ring">
                                <div className="settings-avatar-inner">
                                    {avatarSrc ? (
                                        <img
                                            src={avatarSrc}
                                            alt={displayName}
                                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                            loading="lazy"
                                        />
                                    ) : (
                                        <User size={28} color="#64748b" strokeWidth={1.6} />
                                    )}
                                </div>
                            </div>

                            <h2 className="settings-profile-name">{displayName}</h2>
                            <p className="settings-profile-email">
                                <Mail size={12} style={{ flexShrink: 0 }} />
                                <span>{currentUser?.email || 'No email linked'}</span>
                            </p>

                            <div className="settings-profile-pills">
                                <span className="settings-status-pill">
                                    <ShieldCheck size={12} strokeWidth={2.2} />
                                    <span>{isGoogleUser ? 'Google Account' : 'Email Account'}</span>
                                </span>
                                <button
                                    type="button"
                                    {...fastButtonNav('/credits')}
                                    className="settings-status-pill settings-credits-pill"
                                >
                                    <Coins size={12} strokeWidth={2.2} />
                                    <span>{userCredits} Credits</span>
                                </button>
                            </div>

                            <div className="settings-profile-actions">
                                <button
                                    type="button"
                                    {...fastButtonNav('/profile?modal=edit_profile')}
                                    className="settings-edit-btn"
                                >
                                    <Edit3 size={14} color="#6366f1" />
                                    <span>Edit Profile</span>
                                </button>
                            </div>
                        </div>
                    </aside>

                    {/* Right Column: Clean Modular Section Cards */}
                    <div>
                        {/* Mobile Profile Summary Card */}
                        <div className="mobile-only-profile">
                            <div className="settings-surface-card settings-mobile-profile-inner">
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0 }}>
                                    <div
                                        style={{
                                            width: '44px',
                                            height: '44px',
                                            borderRadius: '50%',
                                            overflow: 'hidden',
                                            border: '2px solid #ffffff',
                                            boxShadow: '0 4px 10px rgba(99, 102, 241, 0.16)',
                                            flexShrink: 0,
                                            background: '#f1f5f9',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center'
                                        }}
                                    >
                                        {avatarSrc ? (
                                            <img
                                                src={avatarSrc}
                                                alt={displayName}
                                                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                                loading="lazy"
                                            />
                                        ) : (
                                            <User size={20} color="#64748b" strokeWidth={1.6} />
                                        )}
                                    </div>
                                    <div style={{ minWidth: 0 }}>
                                        <div className="settings-profile-name" style={{ fontSize: '0.92rem', margin: 0 }}>
                                            {displayName}
                                        </div>
                                        <div
                                            style={{
                                                fontSize: '0.72rem',
                                                color: '#64748b',
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '4px',
                                                whiteSpace: 'nowrap',
                                                overflow: 'hidden',
                                                textOverflow: 'ellipsis',
                                                marginTop: '2px'
                                            }}
                                        >
                                            <Mail size={11} style={{ flexShrink: 0 }} />
                                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                {currentUser?.email || 'No email linked'}
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                <button
                                    type="button"
                                    {...fastButtonNav('/profile?modal=edit_profile')}
                                    style={{
                                        background: 'rgba(99, 102, 241, 0.08)',
                                        border: '1px solid rgba(99, 102, 241, 0.16)',
                                        color: '#4f46e5',
                                        fontSize: '0.74rem',
                                        fontWeight: '600',
                                        padding: '0.4rem 0.8rem',
                                        borderRadius: '999px',
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                        flexShrink: 0
                                    }}
                                >
                                    <Edit3 size={12} />
                                    <span>Edit</span>
                                </button>
                            </div>
                        </div>

                        <div className="settings-sections-stack">
                            {/* Section 1: Session & Account */}
                            <section className="settings-surface-card" aria-label="Account & Session">
                                <div className="settings-group-header">
                                    <Shield size={13} color="#10b981" strokeWidth={2.1} />
                                    <span>Account & Session</span>
                                </div>

                                <div className="settings-group-list">
                                    <button
                                        type="button"
                                        {...fastButtonNav('/credits')}
                                        className="settings-action-item"
                                    >
                                        <span className="settings-action-icon" style={{ color: '#059669' }}>
                                            <Coins size={17} strokeWidth={1.9} />
                                        </span>
                                        <div className="settings-action-body">
                                            <div className="settings-action-title">
                                                <span>Manage Credits</span>
                                                <span className="settings-inline-tag" style={{ background: '#dcfce7', color: '#15803d' }}>
                                                    {userCredits} ACTIVE
                                                </span>
                                            </div>
                                        </div>
                                        <ChevronRight size={15} className="settings-action-chevron" />
                                    </button>

                                    <button
                                        type="button"
                                        onClick={handleSwitchAccount}
                                        className="settings-action-item"
                                    >
                                        <span className="settings-action-icon" style={{ color: '#d97706' }}>
                                            <Zap size={17} strokeWidth={1.9} />
                                        </span>
                                        <div className="settings-action-body">
                                            <div className="settings-action-title">Switch Account</div>
                                        </div>
                                        <ChevronRight size={15} className="settings-action-chevron" />
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => setShowLogoutModal(true)}
                                        className="settings-action-item"
                                    >
                                        <span className="settings-action-icon" style={{ color: '#ef4444' }}>
                                            <LogOut size={17} strokeWidth={1.9} />
                                        </span>
                                        <div className="settings-action-body">
                                            <div className="settings-action-title" style={{ color: '#dc2626' }}>Log Out</div>
                                        </div>
                                        <ChevronRight size={15} className="settings-action-chevron" />
                                    </button>

                                    <button
                                        type="button"
                                        role="switch"
                                        aria-checked={soundEnabled}
                                        aria-label="Toggle notification sound"
                                        onClick={handleToggleNotificationSound}
                                        className="settings-action-item"
                                    >
                                        <span className="settings-action-icon" style={{ color: soundEnabled ? '#7c3aed' : '#94a3b8' }}>
                                            {soundEnabled ? <Volume2 size={17} strokeWidth={1.9} /> : <VolumeX size={17} strokeWidth={1.9} />}
                                        </span>
                                        <div className="settings-action-body">
                                            <div className="settings-action-title">
                                                <span>Notification Sound</span>
                                            </div>
                                        </div>
                                        <span
                                            className="settings-inline-tag"
                                            style={{
                                                background: soundEnabled
                                                    ? 'linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%)'
                                                    : '#f1f5f9',
                                                color: soundEnabled ? '#ffffff' : '#64748b',
                                                padding: '0.2rem 0.62rem',
                                                fontSize: '0.66rem',
                                                fontWeight: '600'
                                            }}
                                        >
                                            {soundEnabled ? 'On' : 'Muted'}
                                        </span>
                                    </button>
                                </div>
                            </section>

                            {/* Section 2: App & Shortcuts */}
                            <section className="settings-surface-card" aria-label="App & Shortcuts">
                                <div className="settings-group-header">
                                    <Smartphone size={13} color="#6366f1" strokeWidth={2.1} />
                                    <span>App & Shortcuts</span>
                                </div>

                                <div className="settings-group-list">
                                    <button
                                        type="button"
                                        onClick={() => handleInstallPrompt('install')}
                                        className="settings-action-item"
                                    >
                                        <span className="settings-action-icon" style={{ color: '#6366f1' }}>
                                            <Download size={17} strokeWidth={1.9} />
                                        </span>
                                        <div className="settings-action-body">
                                            <div className="settings-action-title">
                                                <span>Install App</span>
                                                <span className="settings-inline-tag" style={{ background: '#e0e7ff', color: '#4f46e5' }}>
                                                    PWA
                                                </span>
                                            </div>
                                        </div>
                                        <ChevronRight size={15} className="settings-action-chevron" />
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => handleInstallPrompt('shortcut')}
                                        className="settings-action-item"
                                    >
                                        <span className="settings-action-icon" style={{ color: '#10b981' }}>
                                            <PlusSquare size={17} strokeWidth={1.9} />
                                        </span>
                                        <div className="settings-action-body">
                                            <div className="settings-action-title">
                                                <span>Add to Home Screen Shortcut</span>
                                                <span className="settings-inline-tag" style={{ background: '#dcfce7', color: '#16a34a' }}>
                                                    SHORTCUT
                                                </span>
                                            </div>
                                        </div>
                                        <ChevronRight size={15} className="settings-action-chevron" />
                                    </button>

                                    <button
                                        type="button"
                                        role="switch"
                                        aria-checked={soundEnabled}
                                        aria-label="Toggle notification sound"
                                        onClick={handleToggleNotificationSound}
                                        className="settings-action-item"
                                    >
                                        <span className="settings-action-icon" style={{ color: soundEnabled ? '#7c3aed' : '#94a3b8' }}>
                                            {soundEnabled ? <Volume2 size={17} strokeWidth={1.9} /> : <VolumeX size={17} strokeWidth={1.9} />}
                                        </span>
                                        <div className="settings-action-body">
                                            <div className="settings-action-title">
                                                <span>Notification Sound</span>
                                            </div>
                                        </div>
                                        <span
                                            className="settings-inline-tag"
                                            style={{
                                                background: soundEnabled
                                                    ? 'linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%)'
                                                    : '#f1f5f9',
                                                color: soundEnabled ? '#ffffff' : '#64748b',
                                                padding: '0.2rem 0.62rem',
                                                fontSize: '0.66rem',
                                                fontWeight: '600'
                                            }}
                                        >
                                            {soundEnabled ? 'On' : 'Muted'}
                                        </span>
                                    </button>
                                </div>
                            </section>

                            {/* Section 3: Platform & Legal */}
                            <section className="settings-surface-card" aria-label="Platform & Legal">
                                <div className="settings-group-header">
                                    <FileText size={13} color="#3b82f6" strokeWidth={2.1} />
                                    <span>Platform & Legal</span>
                                </div>

                                <div className="settings-group-list">
                                    <button
                                        type="button"
                                        {...fastButtonNav('/guidelines')}
                                        className="settings-action-item"
                                    >
                                        <span className="settings-action-icon" style={{ color: '#10b981' }}>
                                            <ShieldCheck size={17} strokeWidth={1.9} />
                                        </span>
                                        <div className="settings-action-body">
                                            <div className="settings-action-title">Community Guidelines</div>
                                        </div>
                                        <ChevronRight size={15} className="settings-action-chevron" />
                                    </button>

                                    <button
                                        type="button"
                                        {...fastButtonNav('/privacy')}
                                        className="settings-action-item"
                                    >
                                        <span className="settings-action-icon" style={{ color: '#3b82f6' }}>
                                            <FileText size={17} strokeWidth={1.9} />
                                        </span>
                                        <div className="settings-action-body">
                                            <div className="settings-action-title">Privacy Policy</div>
                                        </div>
                                        <ChevronRight size={15} className="settings-action-chevron" />
                                    </button>

                                    <button
                                        type="button"
                                        {...fastButtonNav('/support')}
                                        className="settings-action-item"
                                    >
                                        <span className="settings-action-icon" style={{ color: '#6366f1' }}>
                                            <HelpCircle size={17} strokeWidth={1.9} />
                                        </span>
                                        <div className="settings-action-body">
                                            <div className="settings-action-title">Help & Support Desk</div>
                                        </div>
                                        <ChevronRight size={15} className="settings-action-chevron" />
                                    </button>

                                    <button
                                        type="button"
                                        role="switch"
                                        aria-checked={soundEnabled}
                                        aria-label="Toggle notification sound"
                                        onClick={handleToggleNotificationSound}
                                        className="settings-action-item"
                                    >
                                        <span className="settings-action-icon" style={{ color: soundEnabled ? '#7c3aed' : '#94a3b8' }}>
                                            {soundEnabled ? <Volume2 size={17} strokeWidth={1.9} /> : <VolumeX size={17} strokeWidth={1.9} />}
                                        </span>
                                        <div className="settings-action-body">
                                            <div className="settings-action-title">
                                                <span>Notification Sound</span>
                                            </div>
                                        </div>
                                        <span
                                            className="settings-inline-tag"
                                            style={{
                                                background: soundEnabled
                                                    ? 'linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%)'
                                                    : '#f1f5f9',
                                                color: soundEnabled ? '#ffffff' : '#64748b',
                                                padding: '0.2rem 0.62rem',
                                                fontSize: '0.66rem',
                                                fontWeight: '600'
                                            }}
                                        >
                                            {soundEnabled ? 'On' : 'Muted'}
                                        </span>
                                    </button>
                                </div>
                            </section>

                            {/* Section 4: Danger Zone */}
                            <section className="settings-surface-card settings-danger-card" aria-label="Danger Zone">
                                <button
                                    type="button"
                                    onClick={() => setShowDeleteModal(true)}
                                    className="settings-action-item settings-danger-item"
                                >
                                    <span className="settings-action-icon" style={{ color: '#ef4444' }}>
                                        <Trash2 size={17} strokeWidth={1.9} />
                                    </span>
                                    <div className="settings-action-body">
                                        <div className="settings-action-title" style={{ color: '#dc2626' }}>Delete Account</div>
                                    </div>
                                    <ChevronRight size={15} className="settings-action-chevron" style={{ color: '#ef4444', opacity: 0.7 }} />
                                </button>
                            </section>
                        </div>

                        <div style={{ textAlign: 'center', marginTop: '1.5rem' }}>
                            <p style={{ fontSize: '0.68rem', fontWeight: '450', color: '#94a3b8', margin: 0 }}>
                                Noteground • Academic Sharing Platform • {new Date().getFullYear()}
                            </p>
                        </div>
                    </div>
                </div>
            </div>

            {/* Modals */}
            <ConfirmModal
                isOpen={showLogoutModal}
                title="Log Out?"
                message="Are you sure you want to end your current session?"
                confirmText="Log Out"
                onConfirm={handleConfirmLogout}
                onCancel={() => setShowLogoutModal(false)}
            />

            <AlertModal
                isOpen={alertConfig.isOpen}
                title={alertConfig.title}
                message={alertConfig.message}
                type={alertConfig.type}
                onConfirm={() => setAlertConfig((prev) => ({ ...prev, isOpen: false }))}
            />

            <DeleteAccountModal
                isOpen={showDeleteModal}
                onCancel={() => setShowDeleteModal(false)}
                onConfirm={handleDeleteAccount}
                isGoogleUser={isGoogleUser}
            />
        </div>
    );
};

export default Settings;
