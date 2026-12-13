import SEO from '../components/SEO';
import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, ShieldCheck, Zap, LogOut, Trash2, User, Mail, Shield, AlertTriangle, FileText, Edit3, HelpCircle, Smartphone, Download, PlusSquare } from 'lucide-react';
import { ConfirmModal, AlertModal } from '../components/Feedback';
import DeleteAccountModal from '../components/DeleteAccountModal';

const Settings = () => {
    const { currentUser, userProfile, logout, loginWithGoogle, deleteUserAccount } = useAuth();
    const navigate = useNavigate();
    
    const [showLogoutModal, setShowLogoutModal] = useState(false);
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const [alertConfig, setAlertConfig] = useState({ isOpen: false, title: '', message: '', type: 'success' });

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
            console.error("Account switch failed:", err);
        }
    };

    const handleDeleteAccount = async (password = null, meta = {}) => {
        try {
            await deleteUserAccount(password);
            setShowDeleteModal(false);
            navigate('/login');
        } catch (err) {
            throw err;
        }
    };

    return (
        <div style={{ minHeight: '100vh', background: '#f8f9fa', paddingBottom: '40px', fontFamily: "'Outfit', sans-serif" }}>
            <SEO title="Settings" description="Manage your Noteground account preferences and active sessions." />
            
            <style>{`
                .settings-content-wrapper {
                    max-width: 1200px;
                    margin: 20px auto 0;
                    padding: 0 20px;
                }

                .settings-card {
                    background: #ffffff;
                    border-radius: 16px;
                    padding: 1.5rem 1.75rem;
                    border: 1px solid rgba(255, 255, 255, 0.9);
                    box-shadow: 8px 8px 24px #e2e5ea, -8px -8px 24px #ffffff;
                    transition: all 0.3s ease;
                    width: 100%;
                }

                .settings-action-item {
                    width: 100%;
                    padding: 10px 12px;
                    border-radius: 10px;
                    background: transparent;
                    border: 1px solid transparent;
                    display: flex;
                    align-items: center;
                    gap: 12px;
                    cursor: pointer;
                    text-align: left;
                    transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
                    font-family: 'Outfit', sans-serif;
                }

                .settings-action-item:hover {
                    background: #f8fafc;
                    border-color: rgba(0, 0, 0, 0.04);
                    transform: translateY(-1px);
                    box-shadow: 0 4px 10px rgba(0, 0, 0, 0.04);
                }

                .settings-action-item:active {
                    transform: translateY(0) scale(0.99);
                }

                .settings-group-title {
                    font-size: 0.72rem;
                    font-weight: 600;
                    color: var(--text-muted);
                    text-transform: uppercase;
                    letter-spacing: 0.6px;
                    margin: 0 0 8px 4px;
                    display: flex;
                    align-items: center;
                    gap: 6px;
                }

                .settings-divider {
                    height: 1px;
                    background: rgba(0, 0, 0, 0.06);
                    margin: 14px 0;
                }
                
                /* Desktop 2-column layout */
                @media (min-width: 961px) {
                    .settings-desktop-grid {
                        display: grid;
                        grid-template-columns: 310px 1fr;
                        gap: 24px;
                        align-items: start;
                    }
                    .mobile-only-profile {
                        display: none !important;
                    }
                    .desktop-only-profile {
                        display: block !important;
                    }
                }

                /* Mobile single-container layout */
                @media (max-width: 960px) {
                    .settings-content-wrapper {
                        margin: 10px auto 0;
                        padding: 0 12px;
                    }
                    .settings-desktop-grid {
                        display: block !important;
                    }
                    .desktop-only-profile {
                        display: none !important;
                    }
                    .mobile-only-profile {
                        display: block !important;
                    }
                    .settings-card {
                        padding: 1.25rem 1rem;
                        border-radius: 16px;
                        box-shadow: 4px 4px 16px #e6e9ef, -4px -4px 16px #ffffff;
                    }
                    .settings-bottom-danger {
                        margin-top: 0 !important;
                    }
                }
            `}</style>

            {/* Sticky Full-Width Header */}
            <div style={{ 
                position: 'sticky', 
                top: 0, 
                zIndex: 100, 
                background: 'rgba(255, 255, 255, 0.85)', 
                backdropFilter: 'blur(20px)', 
                WebkitBackdropFilter: 'blur(20px)', 
                borderBottom: '1px solid rgba(0, 0, 0, 0.06)' 
            }}>
                <div style={{ 
                    maxWidth: '1200px', 
                    margin: '0 auto', 
                    padding: '12px 18px', 
                    display: 'flex', 
                    alignItems: 'center', 
                    gap: '10px' 
                }}>
                    <motion.button 
                        whileHover={{ x: -2 }}
                        whileTap={{ scale: 0.9 }}
                        onClick={() => navigate('/profile')}
                        style={{ 
                            background: 'none', 
                            border: 'none', 
                            padding: '4px', 
                            cursor: 'pointer', 
                            color: 'var(--text-main)',
                            display: 'flex', 
                            alignItems: 'center', 
                            justifyContent: 'center',
                            flexShrink: 0
                        }}
                        title="Back to Profile"
                        aria-label="Back to Profile"
                    >
                        <ChevronLeft size={22} strokeWidth={2.4} />
                    </motion.button>
                    <h1 style={{ fontSize: '1.05rem', fontWeight: '600', margin: 0, color: 'var(--text-main)', letterSpacing: '-0.2px' }}>
                        Settings
                    </h1>
                </div>
            </div>

            {/* Content Area */}
            <div className="settings-content-wrapper">
                <div className="settings-desktop-grid">
                    
                    {/* ── DESKTOP ONLY: Left Profile Card ── */}
                    <div className="desktop-only-profile">
                        <motion.div 
                            initial={{ opacity: 0, y: 12 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="settings-card"
                            style={{ textAlign: 'center', padding: '1.75rem 1.5rem' }}
                        >
                            <div style={{ 
                                width: '64px', height: '64px', borderRadius: '50%', 
                                overflow: 'hidden', border: '3px solid #ffffff', 
                                boxShadow: 'inset 3px 3px 6px #dee0e3, inset -3px -3px 6px #ffffff, 0 4px 12px rgba(0,0,0,0.06)',
                                margin: '0 auto 12px', background: '#f1f3f5',
                                display: 'flex', alignItems: 'center', justifyContent: 'center'
                            }}>
                                {currentUser?.photoURL ? (
                                    <img src={currentUser.photoURL} alt={currentUser?.displayName || "User avatar"} style={{ width: '100%', height: '100%', objectFit: 'cover' }} loading="lazy" />
                                ) : (
                                    <User size={28} color="var(--text-muted)" strokeWidth={1.5} />
                                )}
                            </div>

                            <h2 style={{ fontSize: '1rem', fontWeight: '600', color: 'var(--text-main)', margin: '0 0 3px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {currentUser?.displayName || 'Student'}
                            </h2>
                            <p style={{ fontSize: '0.76rem', fontWeight: '450', color: 'var(--text-muted)', margin: '0 0 12px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}>
                                <Mail size={12} />
                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{currentUser?.email}</span>
                            </p>

                            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '16px' }}>
                                <span style={{ 
                                    background: 'rgba(99, 102, 241, 0.08)', 
                                    color: 'var(--primary-accent)', 
                                    fontSize: '0.7rem', 
                                    fontWeight: '550', 
                                    padding: '4px 12px', 
                                    borderRadius: '20px',
                                    border: '1px solid rgba(99, 102, 241, 0.15)'
                                }}>
                                    Verified Student
                                </span>
                            </div>

                            <motion.button 
                                whileHover={{ y: -1, boxShadow: '3px 3px 8px rgba(0,0,0,0.06), -2px -2px 6px #ffffff' }}
                                whileTap={{ y: 1, scale: 0.98 }}
                                onClick={() => { window.location.href = '/profile?modal=edit_profile'; }}
                                style={{ 
                                    width: '100%',
                                    background: '#ffffff', 
                                    border: '1px solid rgba(0, 0, 0, 0.08)', 
                                    color: 'var(--text-main)', 
                                    fontSize: '0.8rem', 
                                    fontWeight: '550', 
                                    cursor: 'pointer',
                                    padding: '9px 14px', 
                                    borderRadius: '10px',
                                    boxShadow: '2px 2px 5px rgba(0, 0, 0, 0.03), -2px -2px 5px #ffffff, inset 0 1px 0 rgba(255, 255, 255, 0.8)',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: '6px',
                                    transition: 'all 0.2s ease'
                                }}
                            >
                                <Edit3 size={14} color="var(--primary-accent)" />
                                <span>Edit Profile</span>
                            </motion.button>
                        </motion.div>
                    </div>

                    {/* ── MAIN CARD: On mobile, this is the ONLY container with everything inside ── */}
                    <motion.div 
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="settings-card"
                    >
                        {/* ── MOBILE ONLY: Profile Header Row at Top of Single Container ── */}
                        <div className="mobile-only-profile">
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                                    <div style={{ 
                                        width: '44px', height: '44px', borderRadius: '50%', 
                                        overflow: 'hidden', border: '2px solid #ffffff', 
                                        boxShadow: 'inset 2px 2px 4px #dee0e3, inset -2px -2px 4px #ffffff, 0 2px 8px rgba(0,0,0,0.06)',
                                        flexShrink: 0, background: '#f1f3f5',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center'
                                    }}>
                                        {currentUser?.photoURL ? (
                                            <img src={currentUser.photoURL} alt={currentUser?.displayName || "User avatar"} style={{ width: '100%', height: '100%', objectFit: 'cover' }} loading="lazy" />
                                        ) : (
                                            <User size={22} color="var(--text-muted)" strokeWidth={1.5} />
                                        )}
                                    </div>
                                    <div style={{ minWidth: 0 }}>
                                        <div style={{ fontSize: '0.92rem', fontWeight: '600', color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                            {currentUser?.displayName || 'Student'}
                                        </div>
                                        <div style={{ fontSize: '0.74rem', fontWeight: '450', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: '2px' }}>
                                            <Mail size={11} />
                                            <span>{currentUser?.email}</span>
                                        </div>
                                    </div>
                                </div>

                                <button
                                    onClick={() => { window.location.href = '/profile?modal=edit_profile'; }}
                                    style={{
                                        background: 'rgba(99, 102, 241, 0.08)',
                                        border: '1px solid rgba(99, 102, 241, 0.15)',
                                        color: 'var(--primary-accent)',
                                        fontSize: '0.72rem',
                                        fontWeight: '550',
                                        padding: '5px 12px',
                                        borderRadius: '20px',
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

                            <div className="settings-divider" />
                        </div>

                        {/* ── Section 1: Session & Security ── */}
                        <div>
                            <div className="settings-group-title">
                                <Shield size={13} color="#10b981" strokeWidth={2.2} />
                                <span>Session & Security</span>
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                <button 
                                    onClick={handleSwitchAccount}
                                    className="settings-action-item"
                                >
                                    <div style={{ 
                                        width: '32px', height: '32px', borderRadius: '8px', 
                                        background: 'rgba(245, 158, 11, 0.1)', color: '#f59e0b',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        flexShrink: 0
                                    }}>
                                        <Zap size={16} strokeWidth={2.2} />
                                    </div>
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{ fontSize: '0.86rem', fontWeight: '500', color: 'var(--text-main)' }}>Switch Account</div>
                                        <div style={{ fontSize: '0.72rem', fontWeight: '400', color: 'var(--text-muted)', marginTop: '1px' }}>Sign in with a different Google account</div>
                                    </div>
                                    <ChevronRight size={15} color="var(--text-muted)" style={{ opacity: 0.4, flexShrink: 0 }} />
                                </button>

                                <button 
                                    onClick={() => setShowLogoutModal(true)}
                                    className="settings-action-item"
                                >
                                    <div style={{ 
                                        width: '32px', height: '32px', borderRadius: '8px', 
                                        background: 'rgba(239, 68, 68, 0.08)', color: '#ef4444',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        flexShrink: 0
                                    }}>
                                        <LogOut size={16} strokeWidth={2.2} />
                                    </div>
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{ fontSize: '0.86rem', fontWeight: '500', color: '#ef4444' }}>Log Out</div>
                                        <div style={{ fontSize: '0.72rem', fontWeight: '400', color: 'var(--text-muted)', marginTop: '1px' }}>End your current active session</div>
                                    </div>
                                    <ChevronRight size={15} color="var(--text-muted)" style={{ opacity: 0.4, flexShrink: 0 }} />
                                </button>
                            </div>
                        </div>

                        <div className="settings-divider" />

                        {/* ── Section: App & Shortcuts ── */}
                        <div>
                            <div className="settings-group-title">
                                <Smartphone size={13} color="#6366f1" strokeWidth={2.2} />
                                <span>App & Shortcuts</span>
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                <button 
                                    onClick={() => {
                                        if (window.__openPwaInstallPrompt) {
                                            window.__openPwaInstallPrompt('install');
                                        } else {
                                            alert("To install: tap your browser's menu (three dots or Share button) and choose 'Install app' or 'Add to Home screen'.");
                                        }
                                    }}
                                    className="settings-action-item"
                                >
                                    <div style={{ 
                                        width: '32px', height: '32px', borderRadius: '8px', 
                                        background: 'rgba(99, 102, 241, 0.1)', color: '#6366f1',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        flexShrink: 0
                                    }}>
                                        <Download size={16} strokeWidth={2.2} />
                                    </div>
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{ fontSize: '0.86rem', fontWeight: '500', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                            <span>Install App</span>
                                            <span style={{ fontSize: '0.62rem', background: '#e0e7ff', color: '#4f46e5', padding: '1px 6px', borderRadius: '50px', fontWeight: '700' }}>PWA</span>
                                        </div>
                                        <div style={{ fontSize: '0.72rem', fontWeight: '400', color: 'var(--text-muted)', marginTop: '1px' }}>
                                            Standalone app with offline caching and full screen
                                        </div>
                                    </div>
                                    <ChevronRight size={15} color="var(--text-muted)" style={{ opacity: 0.4, flexShrink: 0 }} />
                                </button>

                                <button 
                                    onClick={() => {
                                        if (window.__openPwaInstallPrompt) {
                                            window.__openPwaInstallPrompt('shortcut');
                                        } else {
                                            alert("To add shortcut: tap your browser's menu (three dots or Share button) and choose 'Add to Home screen'.");
                                        }
                                    }}
                                    className="settings-action-item"
                                >
                                    <div style={{ 
                                        width: '32px', height: '32px', borderRadius: '8px', 
                                        background: 'rgba(16, 185, 129, 0.1)', color: '#10b981',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        flexShrink: 0
                                    }}>
                                        <PlusSquare size={16} strokeWidth={2.2} />
                                    </div>
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{ fontSize: '0.86rem', fontWeight: '500', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                            <span>Add to Home Screen Shortcut</span>
                                            <span style={{ fontSize: '0.62rem', background: '#dcfce7', color: '#16a34a', padding: '1px 6px', borderRadius: '50px', fontWeight: '700' }}>SHORTCUT</span>
                                        </div>
                                        <div style={{ fontSize: '0.72rem', fontWeight: '400', color: 'var(--text-muted)', marginTop: '1px' }}>
                                            Quick 1-tap launcher shortcut with high-res logo
                                        </div>
                                    </div>
                                    <ChevronRight size={15} color="var(--text-muted)" style={{ opacity: 0.4, flexShrink: 0 }} />
                                </button>
                            </div>
                        </div>

                        <div className="settings-divider" />

                        {/* ── Section 2: Platform & Legal ── */}
                        <div>
                            <div className="settings-group-title">
                                <FileText size={13} color="var(--primary-accent)" strokeWidth={2.2} />
                                <span>Platform & Legal</span>
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                <button 
                                    onClick={() => navigate('/guidelines')}
                                    className="settings-action-item"
                                >
                                    <div style={{ 
                                        width: '32px', height: '32px', borderRadius: '8px', 
                                        background: 'rgba(16, 185, 129, 0.1)', color: '#10b981',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        flexShrink: 0
                                    }}>
                                        <ShieldCheck size={16} strokeWidth={2.2} />
                                    </div>
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{ fontSize: '0.86rem', fontWeight: '500', color: 'var(--text-main)' }}>Community Guidelines</div>
                                        <div style={{ fontSize: '0.72rem', fontWeight: '400', color: 'var(--text-muted)', marginTop: '1px' }}>Read our student code of conduct & note rules</div>
                                    </div>
                                    <ChevronRight size={15} color="var(--text-muted)" style={{ opacity: 0.4, flexShrink: 0 }} />
                                </button>

                                <button 
                                    onClick={() => navigate('/privacy')}
                                    className="settings-action-item"
                                >
                                    <div style={{ 
                                        width: '32px', height: '32px', borderRadius: '8px', 
                                        background: 'rgba(59, 130, 246, 0.1)', color: '#3b82f6',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        flexShrink: 0
                                    }}>
                                        <FileText size={16} strokeWidth={2.2} />
                                    </div>
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{ fontSize: '0.86rem', fontWeight: '500', color: 'var(--text-main)' }}>Privacy Policy</div>
                                        <div style={{ fontSize: '0.72rem', fontWeight: '400', color: 'var(--text-muted)', marginTop: '1px' }}>Learn how your notes & data are secured</div>
                                    </div>
                                    <ChevronRight size={15} color="var(--text-muted)" style={{ opacity: 0.4, flexShrink: 0 }} />
                                </button>

                                <button 
                                    onClick={() => navigate('/support')}
                                    className="settings-action-item"
                                >
                                    <div style={{ 
                                        width: '32px', height: '32px', borderRadius: '8px', 
                                        background: 'rgba(99, 102, 241, 0.08)', color: 'var(--primary-accent)',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        flexShrink: 0
                                    }}>
                                        <HelpCircle size={16} strokeWidth={2.2} />
                                    </div>
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{ fontSize: '0.86rem', fontWeight: '500', color: 'var(--text-main)' }}>Help & Support Desk</div>
                                        <div style={{ fontSize: '0.72rem', fontWeight: '400', color: 'var(--text-muted)', marginTop: '1px' }}>Need assistance or have questions? Contact us</div>
                                    </div>
                                    <ChevronRight size={15} color="var(--text-muted)" style={{ opacity: 0.4, flexShrink: 0 }} />
                                </button>
                            </div>
                        </div>

                        {/* ── Section 3: Bottom Danger Zone (Delete Account placed at bottom of page) ── */}
                        <div className="settings-bottom-danger">
                            <div className="settings-divider" />
                            
                            <div className="settings-group-title" style={{ color: '#ef4444' }}>
                                <AlertTriangle size={13} color="#ef4444" strokeWidth={2.2} />
                                <span>Danger Zone</span>
                            </div>

                            <button 
                                onClick={() => setShowDeleteModal(true)}
                                className="settings-action-item"
                                style={{
                                    border: '1px solid rgba(239, 68, 68, 0.14)',
                                    background: 'rgba(239, 68, 68, 0.02)',
                                    borderRadius: '10px'
                                }}
                                onMouseEnter={e => { e.currentTarget.style.background = 'rgba(239, 68, 68, 0.06)'; }}
                                onMouseLeave={e => { e.currentTarget.style.background = 'rgba(239, 68, 68, 0.02)'; }}
                            >
                                <div style={{ 
                                    width: '32px', height: '32px', borderRadius: '8px', 
                                    background: 'rgba(239, 68, 68, 0.08)', color: '#ef4444',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    flexShrink: 0
                                }}>
                                    <Trash2 size={16} strokeWidth={2.2} />
                                </div>
                                <div style={{ flex: 1, minWidth: 0 }}>
                                    <div style={{ fontSize: '0.86rem', fontWeight: '500', color: '#ef4444' }}>Delete Account</div>
                                    <div style={{ fontSize: '0.72rem', fontWeight: '400', color: 'var(--text-muted)', marginTop: '1px' }}>Permanently erase your account & contributions</div>
                                </div>
                                <ChevronRight size={15} color="#ef4444" style={{ opacity: 0.6, flexShrink: 0 }} />
                            </button>
                        </div>
                    </motion.div>
                </div>

                {/* Subtle Version Footer */}
                <div style={{ textAlign: 'center', marginTop: '1.5rem', opacity: 0.4 }}>
                    <p style={{ fontSize: '0.68rem', fontWeight: '400', color: 'var(--text-muted)' }}>Noteground • Academic Sharing Platform • {new Date().getFullYear()}</p>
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
                onConfirm={() => setAlertConfig({ ...alertConfig, isOpen: false })}
            />

            <DeleteAccountModal
                isOpen={showDeleteModal}
                onCancel={() => setShowDeleteModal(false)}
                onConfirm={handleDeleteAccount}
                isGoogleUser={currentUser?.providerData?.some(p => p.providerId === 'google.com')}
            />
        </div>
    );
};

export default Settings;
