import SEO from '../components/SEO';
import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronLeft, ShieldCheck, Zap, LogOut, Trash2, User, Mail, Shield, AlertTriangle, FileText } from 'lucide-react';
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

    const handleDeleteAccount = async (password = null) => {
        try {
            await deleteUserAccount(password);
            setShowDeleteModal(false);
            navigate('/login');
        } catch (err) {
            throw err;
        }
    };

    const Section = ({ title, icon: Icon, children, color = 'var(--primary)' }) => (
        <motion.div 
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            className="soft-card" 
            style={{ padding: '1.15rem', marginBottom: '1.15rem' }}
        >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '1.15rem' }}>
                <div style={{ 
                    background: `${color}12`, 
                    width: '30px', height: '30px', 
                    borderRadius: '10px', 
                    display: 'flex', alignItems: 'center', justifyContent: 'center' 
                }}>
                    <Icon size={14} color={color} strokeWidth={2.5} />
                </div>
                <h2 style={{ fontSize: '0.75rem', fontWeight: '950', margin: 0, color: 'var(--text-main)', textTransform: 'uppercase', letterSpacing: '0.8px' }}>{title}</h2>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {children}
            </div>
        </motion.div>
    );

    const ActionButton = ({ onClick, icon: Icon, label, sublabel, color = 'var(--text-main)', danger = false }) => (
        <button 
            onClick={onClick}
            style={{
                width: '100%',
                padding: '0.75rem',
                borderRadius: '14px',
                background: 'var(--bg-main)',
                border: '1px solid rgba(0,0,0,0.02)',
                boxShadow: 'var(--shadow-dark), var(--shadow-light)',
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                cursor: 'pointer',
                textAlign: 'left',
                transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)'
            }}
            onMouseOver={e => {
                e.currentTarget.style.transform = 'translateY(-1.5px)';
                e.currentTarget.style.boxShadow = '0 8px 16px rgba(0,0,0,0.04)';
            }}
            onMouseOut={e => {
                e.currentTarget.style.transform = 'translateY(0)';
                e.currentTarget.style.boxShadow = 'var(--shadow-dark), var(--shadow-light)';
            }}
        >
            <div style={{ 
                width: '32px', height: '32px', borderRadius: '10px', 
                background: danger ? 'rgba(220, 38, 38, 0.08)' : 'rgba(0,0,0,0.02)', 
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: danger ? '#fa5252' : color,
                flexShrink: 0
            }}>
                <Icon size={16} strokeWidth={2.5} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: '0.78rem', fontWeight: '900', color: danger ? '#fa5252' : 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{label}</div>
                {sublabel && <div style={{ fontSize: '0.6rem', fontWeight: '700', color: 'var(--text-muted)', marginTop: '1px', opacity: 0.7, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sublabel}</div>}
            </div>
            <div style={{ color: 'var(--text-muted)', opacity: 0.2, flexShrink: 0 }}>
                <ChevronLeft style={{ transform: 'rotate(180deg)' }} size={12} strokeWidth={3} />
            </div>
        </button>
    );

    return (
        <div className="container" style={{ maxWidth: '500px', margin: '1.5rem auto', paddingBottom: '3rem' }}>
            <SEO title="Settings – Manage Your Account" description="Manage your Noteground account settings. Switch accounts, update security preferences, or permanently delete your account and all associated data from the platform." />
            {/* Header */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', marginBottom: '2rem' }}>
                <button 
                    onClick={() => navigate('/profile')}
                    style={{ 
                        width: '34px', height: '34px', borderRadius: '50%', 
                        background: 'var(--bg-main)', border: 'none', 
                        boxShadow: 'var(--shadow-dark), var(--shadow-light)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        cursor: 'pointer', color: 'var(--text-main)'
                    }}
                >
                    <ChevronLeft size={16} strokeWidth={3} />
                </button>
                <div>
                    <h1 style={{ fontSize: '1.15rem', fontWeight: '1000', margin: 0, color: 'var(--text-main)', letterSpacing: '-0.5px' }}>Settings</h1>
                    <p style={{ fontSize: '0.65rem', fontWeight: '900', color: 'var(--text-muted)', margin: 0, textTransform: 'uppercase', letterSpacing: '0.8px', opacity: 0.7 }}>Account & Security</p>
                </div>
            </div>

            {/* Account Info Section */}
            <Section title="Account Info" icon={User} color="#6366f1">
                <div style={{ 
                    padding: '0.85rem', borderRadius: '16px', 
                    background: 'var(--bg-main)', border: '1.2px dashed rgba(0,0,0,0.04)',
                    display: 'flex', alignItems: 'center', gap: '12px'
                }}>
                    <div style={{ width: '36px', height: '36px', borderRadius: '50%', overflow: 'hidden', border: '1.5px solid var(--bg-main)', boxShadow: 'var(--shadow-dark)', flexShrink: 0 }}>
                        <img src={currentUser?.photoURL} alt={currentUser?.displayName ? `${currentUser.displayName}'s profile photo` : "User profile photo"} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    </div>
                    <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '0.82rem', fontWeight: '950', color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{currentUser?.displayName || 'User'}</div>
                        <div style={{ fontSize: '0.62rem', fontWeight: '700', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px', opacity: 0.8, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            <Mail size={10} /> {currentUser?.email}
                        </div>
                    </div>
                </div>
            </Section>

            {/* Session Management */}
            <Section title="Session" icon={Shield} color="#10b981">
                <ActionButton 
                    onClick={handleSwitchAccount}
                    icon={Zap} 
                    label="Switch Account" 
                    sublabel="Sign in with a different Google account"
                    color="#f59e0b"
                />
                <ActionButton 
                    onClick={() => setShowLogoutModal(true)}
                    icon={LogOut} 
                    label="Log Out" 
                    sublabel="End your current active session"
                    color="#dc2626"
                />
            </Section>

            {/* Guidelines & Policies */}
            <Section title="Guidelines & Policies" icon={ShieldCheck} color="#059669">
                <ActionButton 
                    onClick={() => navigate('/guidelines')}
                    icon={Shield} 
                    label="Community Guidelines" 
                    sublabel="Read our platform code of conduct"
                    color="#059669"
                />
                <ActionButton 
                    onClick={() => navigate('/privacy')}
                    icon={FileText} 
                    label="Privacy Policy" 
                    sublabel="Understand how we protect your data"
                    color="#3b82f6"
                />
            </Section>

            {/* Danger Zone */}
            <Section title="Danger Zone" icon={AlertTriangle} color="#dc2626">
                <ActionButton 
                    onClick={() => setShowDeleteModal(true)}
                    icon={Trash2} 
                    label="Delete Account" 
                    sublabel="Permanently remove your account and all data"
                    danger
                />
            </Section>

            <div style={{ textAlign: 'center', marginTop: '2rem', opacity: 0.4 }}>
                <p style={{ fontSize: '0.6rem', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '2px' }}>Noteground v2.0 • {new Date().getFullYear()}</p>
            </div>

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
