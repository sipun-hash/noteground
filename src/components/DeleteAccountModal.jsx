import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ShieldAlert, Eye, EyeOff, ChevronRight, MessageSquare, AlertTriangle } from 'lucide-react';
import { ButtonLoader } from './Feedback';

const DeleteAccountModal = ({ isOpen, onCancel, onConfirm, isGoogleUser }) => {
    const [step, setStep] = useState(1);
    const [reason, setReason] = useState('');
    const [customReason, setCustomReason] = useState('');
    const [confirmText, setConfirmText] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const reasons = [
        "No longer using the platform",
        "Found a better alternative",
        "Privacy concerns",
        "Technical issues",
        "Too many emails/notifications",
        "Other"
    ];

    const resetModal = () => {
        setStep(1);
        setReason('');
        setCustomReason('');
        setConfirmText('');
        setPassword('');
        setError('');
        setLoading(false);
    };

    const handleCancel = () => {
        resetModal();
        onCancel();
    };

    const handleNextStep = () => {
        if (!reason) {
            setError('Please select a reason for leaving');
            return;
        }
        if (reason === 'Other' && !customReason.trim()) {
            setError('Please specify your reason');
            return;
        }
        setError('');
        setStep(2);
    };

    const handleConfirm = async (e) => {
        if (e) e.preventDefault();
        if (confirmText !== 'DELETE') {
            setError('Please type DELETE to confirm');
            return;
        }
        if (!isGoogleUser && !password) {
            setError('Password is required for verification');
            return;
        }

        setLoading(true);
        setError('');
        try {
            // You could pass the reason to onConfirm if you want to log it
            await onConfirm(password, { reason: reason === 'Other' ? customReason : reason });
        } catch (err) {
            console.error("Account deletion error:", err);
            let msg = 'Deletion failed. ';
            if (err.code === 'auth/wrong-password') msg += 'Incorrect password.';
            else if (err.code === 'auth/requires-recent-login') msg += 'Please log out and log back in to perform this sensitive action.';
            else msg += err.message || 'Please try again.';
            
            setError(msg);
            setLoading(false);
        }
    };

    if (typeof document === 'undefined') return null;

    return createPortal(
        <AnimatePresence onExitComplete={resetModal}>
            {isOpen && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="modal-overlay"
                    style={{ zIndex: 100005 }}
                    onClick={handleCancel}
                >
                    <motion.div
                        initial={{ scale: 0.8, opacity: 0, y: 20 }}
                        animate={{ scale: 1, opacity: 1, y: 0 }}
                        exit={{ scale: 0.8, opacity: 0, y: 20 }}
                        className="modal-content"
                        onClick={e => e.stopPropagation()}
                        style={{ maxWidth: '500px', position: 'relative', overflow: 'hidden' }}
                    >
                        {/* Step Indicator */}
                        <div style={{ display: 'flex', gap: '6px', justifyContent: 'center', marginBottom: '24px' }}>
                            {[1, 2].map(i => (
                                <div key={i} style={{ 
                                    width: '30px', height: '4px', borderRadius: '2px',
                                    background: step >= i ? (step === 2 ? '#dc2626' : 'var(--primary-accent)') : 'rgba(0,0,0,0.05)',
                                    boxShadow: step >= i ? '0 0 10px rgba(0,0,0,0.1)' : 'inset 1px 1px 2px rgba(0,0,0,0.05)',
                                    transition: 'all 0.3s ease'
                                }} />
                            ))}
                        </div>

                        <AnimatePresence mode="wait">
                            {step === 1 ? (
                                <motion.div
                                    key="step1"
                                    initial={{ x: 50, opacity: 0 }}
                                    animate={{ x: 0, opacity: 1 }}
                                    exit={{ x: -50, opacity: 0 }}
                                >
                                    <div style={{
                                        width: '70px', height: '70px', borderRadius: '50%',
                                        background: 'var(--bg-main)', margin: '0 auto 1.25rem',
                                        boxShadow: 'var(--shadow-dark), var(--shadow-light)',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center'
                                    }}>
                                        <MessageSquare size={32} color="var(--primary-accent)" />
                                    </div>

                                    <h2 style={{ fontSize: '1.5rem', fontWeight: '900', marginBottom: '0.5rem', color: 'var(--text-main)' }}>Wait, before you go...</h2>
                                    <p style={{ color: 'var(--text-muted)', fontWeight: '600', marginBottom: '1.5rem', fontSize: '0.85rem' }}>
                                        We're sorry to see you leave. Could you tell us why you're deleting your account?
                                    </p>

                                    <div style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '1.5rem' }}>
                                        <label style={{ fontSize: '0.7rem', fontWeight: '900', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginLeft: '4px' }}>Select a reason</label>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                            {reasons.map(r => (
                                                <button
                                                    key={r}
                                                    onClick={() => { setReason(r); setError(''); }}
                                                    style={{
                                                        padding: '0.85rem 1.25rem', borderRadius: '16px',
                                                        background: 'var(--bg-main)', border: reason === r ? '2px solid var(--primary-accent)' : '2px solid transparent',
                                                        boxShadow: reason === r ? 'var(--shadow-inset)' : 'var(--shadow-dark), var(--shadow-light)',
                                                        color: reason === r ? 'var(--primary-accent)' : 'var(--text-main)',
                                                        fontSize: '0.85rem', fontWeight: '700', textAlign: 'left',
                                                        transition: 'all 0.2s', cursor: 'pointer'
                                                    }}
                                                >
                                                    {r}
                                                </button>
                                            ))}
                                        </div>

                                        {reason === 'Other' && (
                                            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}>
                                                <textarea
                                                    value={customReason}
                                                    onChange={e => setCustomReason(e.target.value)}
                                                    placeholder="Tell us more..."
                                                    className="soft-input"
                                                    style={{ minHeight: '100px', borderRadius: '16px', marginTop: '10px', resize: 'none' }}
                                                />
                                            </motion.div>
                                        )}
                                    </div>

                                    {error && <p style={{ color: '#dc2626', fontSize: '0.8rem', fontWeight: '700', marginBottom: '1rem' }}>{error}</p>}

                                    <div style={{ display: 'flex', gap: '1rem' }}>
                                        <button onClick={handleCancel} className="btn-pill" style={{ flex: 1, background: 'var(--bg-main)', color: 'var(--text-muted)' }}>Cancel</button>
                                        <button onClick={handleNextStep} className="btn-pill btn-dark" style={{ flex: 1 }}>
                                            Next Step <ChevronRight size={16} />
                                        </button>
                                    </div>
                                </motion.div>
                            ) : (
                                <motion.div
                                    key="step2"
                                    initial={{ x: 50, opacity: 0 }}
                                    animate={{ x: 0, opacity: 1 }}
                                    exit={{ x: -50, opacity: 0 }}
                                >
                                    <div style={{
                                        width: '70px', height: '70px', borderRadius: '50%',
                                        background: 'var(--bg-main)', margin: '0 auto 1.25rem',
                                        boxShadow: 'var(--shadow-dark), var(--shadow-light)',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center'
                                    }}>
                                        <ShieldAlert size={36} color="#dc2626" />
                                    </div>

                                    <h2 style={{ fontSize: '1.5rem', fontWeight: '900', marginBottom: '0.5rem', color: '#dc2626' }}>Final Confirmation</h2>
                                    <p style={{ color: 'var(--text-muted)', fontWeight: '600', lineHeight: 1.5, marginBottom: '1.5rem', fontSize: '0.85rem' }}>
                                        All your notes and data will be <strong>permanently erased</strong>. This action is irreversible.
                                    </p>

                                    <form onSubmit={handleConfirm} style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                                        <div>
                                            <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: '900', color: 'var(--text-muted)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                                                Type <span style={{ color: '#dc2626' }}>DELETE</span> to confirm
                                            </label>
                                            <input
                                                type="text"
                                                value={confirmText}
                                                onChange={e => setConfirmText(e.target.value)}
                                                placeholder="DELETE"
                                                className="soft-input"
                                                style={{ textAlign: 'center', letterSpacing: '2px', fontWeight: '900' }}
                                                disabled={loading}
                                                autoFocus
                                            />
                                        </div>

                                        {!isGoogleUser && (
                                            <div style={{ position: 'relative' }}>
                                                <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: '900', color: 'var(--text-muted)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                                                    Verify Password
                                                </label>
                                                <input
                                                    type={showPassword ? "text" : "password"}
                                                    value={password}
                                                    onChange={e => setPassword(e.target.value)}
                                                    placeholder="••••••••"
                                                    className="soft-input"
                                                    disabled={loading}
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => setShowPassword(!showPassword)}
                                                    style={{ position: 'absolute', right: '1.25rem', top: '2.4rem', color: 'var(--text-muted)' }}
                                                >
                                                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                                </button>
                                            </div>
                                        )}

                                        {error && (
                                            <p style={{ color: '#dc2626', fontSize: '0.8rem', fontWeight: '700', textAlign: 'center', margin: 0 }}>
                                                {error}
                                            </p>
                                        )}

                                        <div style={{ display: 'flex', gap: '1rem', marginTop: '0.5rem' }}>
                                            <button
                                                type="button"
                                                onClick={() => setStep(1)}
                                                className="btn-pill"
                                                style={{ flex: 1, background: 'var(--bg-main)', color: 'var(--text-muted)' }}
                                                disabled={loading}
                                            >
                                                Back
                                            </button>
                                            <button
                                                type="submit"
                                                disabled={loading || confirmText !== 'DELETE'}
                                                className="btn-pill"
                                                style={{
                                                    flex: 1, background: '#dc2626', color: '#fff',
                                                    opacity: (loading || confirmText !== 'DELETE') ? 0.6 : 1,
                                                    boxShadow: '0 10px 20px rgba(220, 38, 38, 0.2)'
                                                }}
                                            >
                                                {loading ? <ButtonLoader /> : 'Permanently Delete'}
                                            </button>
                                        </div>
                                    </form>
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>,
        document.body
    );
};

export default DeleteAccountModal;
