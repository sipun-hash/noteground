import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle, MessageSquare, Eye, EyeOff, Trash2, Loader2, X, ChevronRight, ChevronLeft, Check } from 'lucide-react';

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
        "Privacy or security concerns",
        "Technical issues or bugs",
        "Too many notifications",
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
            setError('Please briefly describe your reason');
            return;
        }
        setError('');
        setStep(2);
    };

    const handleConfirm = async (e) => {
        if (e) e.preventDefault();
        if (confirmText.trim().toUpperCase() !== 'DELETE') {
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
            await onConfirm(password, { reason: reason === 'Other' ? customReason : reason });
        } catch (err) {
            console.error("Account deletion error:", err);
            let msg = 'Deletion failed. ';
            if (err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential') msg += 'Incorrect password.';
            else if (err.code === 'auth/requires-recent-login') msg += 'Please log out and log back in to perform this sensitive action.';
            else if (err.code === 'auth/popup-closed-by-user') msg += 'Google verification popup was closed. Please try again.';
            else if (err.code === 'auth/user-mismatch') msg += 'Please verify with the same Google account that owns this profile.';
            else msg += err.message || 'Please try again.';
            
            setError(msg);
            setLoading(false);
        }
    };

    if (typeof document === 'undefined') return null;

    const isDeleteReady = confirmText.trim().toUpperCase() === 'DELETE' && (isGoogleUser || password.length > 0);
    const isStep1Ready = reason.length > 0 && (reason !== 'Other' || customReason.trim().length > 0);

    return createPortal(
        <AnimatePresence onExitComplete={resetModal}>
            {isOpen && (
                <div style={{
                    position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                    zIndex: 100005, display: 'flex', alignItems: 'center', justifyContent: 'center',
                    padding: '16px', fontFamily: "'Outfit', sans-serif"
                }}>
                    <style>{`
                        .del-modal-input {
                            width: 100%;
                            background: #f8f9fa;
                            border-radius: 10px;
                            padding: 10px 14px;
                            font-size: 0.85rem;
                            font-weight: 450;
                            color: var(--text-main);
                            outline: none;
                            border: 1px solid rgba(0, 0, 0, 0.05);
                            box-shadow: inset 2px 2px 4px #e5e8ec, inset -2px -2px 4px #ffffff;
                            transition: all 0.2s ease;
                            font-family: 'Outfit', sans-serif;
                            box-sizing: border-box;
                        }
                        .del-modal-input:focus {
                            background: #ffffff;
                            border-color: #ef4444;
                            box-shadow: inset 1px 1px 3px #dee0e3, inset -1px -1px 3px #ffffff, 0 0 0 3px rgba(239, 68, 68, 0.12);
                        }
                        .del-modal-input::placeholder {
                            color: var(--text-muted);
                            opacity: 0.6;
                            font-weight: 400;
                        }
                        .reason-option {
                            width: 100%;
                            padding: 9px 12px;
                            border-radius: 9px;
                            font-size: 0.82rem;
                            cursor: pointer;
                            transition: all 0.2s ease;
                            display: flex;
                            align-items: center;
                            justify-content: space-between;
                            text-align: left;
                            font-family: 'Outfit', sans-serif;
                            box-sizing: border-box;
                        }
                    `}</style>

                    {/* Backdrop */}
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={handleCancel}
                        style={{
                            position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
                            background: 'rgba(15, 23, 42, 0.45)',
                            backdropFilter: 'blur(8px)',
                            WebkitBackdropFilter: 'blur(8px)'
                        }}
                    />

                    {/* Modal Card */}
                    <motion.div
                        initial={{ scale: 0.94, opacity: 0, y: 15 }}
                        animate={{ scale: 1, opacity: 1, y: 0 }}
                        exit={{ scale: 0.94, opacity: 0, y: 15 }}
                        transition={{ type: 'spring', damping: 26, stiffness: 320 }}
                        onClick={e => e.stopPropagation()}
                        style={{
                            position: 'relative',
                            width: '100%',
                            maxWidth: '430px',
                            background: '#ffffff',
                            borderRadius: '18px',
                            padding: '22px 24px',
                            boxShadow: '0 20px 45px rgba(15, 23, 42, 0.15), 0 2px 6px rgba(15, 23, 42, 0.05)',
                            border: '1px solid rgba(255, 255, 255, 0.9)',
                            zIndex: 1
                        }}
                    >
                        {/* Close Icon Button */}
                        <button
                            onClick={handleCancel}
                            style={{
                                position: 'absolute', top: '16px', right: '16px',
                                background: 'none', border: 'none', color: 'var(--text-muted)',
                                cursor: 'pointer', padding: '4px', borderRadius: '6px',
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                opacity: 0.7, transition: 'opacity 0.2s'
                            }}
                            onMouseEnter={e => { e.currentTarget.style.opacity = '1'; }}
                            onMouseLeave={e => { e.currentTarget.style.opacity = '0.7'; }}
                            title="Close"
                        >
                            <X size={18} />
                        </button>

                        {/* Step Progress Indicators */}
                        <div style={{ display: 'flex', gap: '6px', justifyContent: 'center', marginBottom: '16px' }}>
                            <div style={{
                                width: '28px', height: '3px', borderRadius: '2px',
                                background: step === 1 ? 'var(--primary-accent)' : '#10b981',
                                transition: 'all 0.3s ease'
                            }} />
                            <div style={{
                                width: '28px', height: '3px', borderRadius: '2px',
                                background: step === 2 ? '#ef4444' : 'rgba(0, 0, 0, 0.08)',
                                transition: 'all 0.3s ease'
                            }} />
                        </div>

                        <AnimatePresence mode="wait">
                            {step === 1 ? (
                                /* ── STEP 1: SELECT REASON ── */
                                <motion.div
                                    key="step1"
                                    initial={{ x: -16, opacity: 0 }}
                                    animate={{ x: 0, opacity: 1 }}
                                    exit={{ x: -16, opacity: 0 }}
                                    transition={{ duration: 0.2 }}
                                >
                                    <div style={{ textAlign: 'center', marginBottom: '14px' }}>
                                        <div style={{
                                            width: '42px', height: '42px', borderRadius: '12px',
                                            background: 'rgba(99, 102, 241, 0.08)', color: 'var(--primary-accent)',
                                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                                            margin: '0 auto 10px'
                                        }}>
                                            <MessageSquare size={20} strokeWidth={2.2} />
                                        </div>
                                        <h2 style={{ fontSize: '1.1rem', fontWeight: '600', color: 'var(--text-main)', margin: '0 0 3px', letterSpacing: '-0.2px' }}>
                                            Before you go...
                                        </h2>
                                        <p style={{ fontSize: '0.78rem', fontWeight: '400', color: 'var(--text-muted)', margin: 0 }}>
                                            Please tell us why you are deleting your account
                                        </p>
                                    </div>

                                    {/* Reasons List */}
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '12px' }}>
                                        {reasons.map(r => {
                                            const isSelected = reason === r;
                                            return (
                                                <button
                                                    key={r}
                                                    type="button"
                                                    onClick={() => { setReason(r); setError(''); }}
                                                    className="reason-option"
                                                    style={{
                                                        background: isSelected ? 'rgba(99, 102, 241, 0.06)' : '#f8f9fa',
                                                        border: isSelected ? '1.5px solid var(--primary-accent)' : '1px solid rgba(0, 0, 0, 0.04)',
                                                        color: isSelected ? 'var(--primary-accent)' : 'var(--text-main)',
                                                        fontWeight: isSelected ? '550' : '450',
                                                        boxShadow: isSelected 
                                                            ? 'inset 1px 1px 3px rgba(99, 102, 241, 0.1)' 
                                                            : 'inset 1px 1px 2px #eef0f3, inset -1px -1px 2px #ffffff'
                                                    }}
                                                >
                                                    <span>{r}</span>
                                                    {isSelected && <Check size={14} strokeWidth={2.5} />}
                                                </button>
                                            );
                                        })}
                                    </div>

                                    {reason === 'Other' && (
                                        <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} style={{ marginBottom: '12px' }}>
                                            <input
                                                type="text"
                                                value={customReason}
                                                onChange={e => { setCustomReason(e.target.value); setError(''); }}
                                                placeholder="Please tell us more..."
                                                className="del-modal-input"
                                                autoFocus
                                            />
                                        </motion.div>
                                    )}

                                    {error && (
                                        <div style={{
                                            background: 'rgba(239, 68, 68, 0.06)',
                                            border: '1px solid rgba(239, 68, 68, 0.15)',
                                            color: '#ef4444',
                                            padding: '7px 12px',
                                            borderRadius: '8px',
                                            fontSize: '0.74rem',
                                            fontWeight: '500',
                                            textAlign: 'center',
                                            marginBottom: '10px'
                                        }}>
                                            {error}
                                        </div>
                                    )}

                                    {/* Action Buttons for Step 1 */}
                                    <div style={{ display: 'flex', gap: '10px', marginTop: '4px' }}>
                                        <motion.button
                                            type="button"
                                            whileHover={{ y: -1 }}
                                            whileTap={{ y: 1, scale: 0.98 }}
                                            onClick={handleCancel}
                                            style={{
                                                flex: 1,
                                                background: '#ffffff',
                                                border: '1px solid rgba(0, 0, 0, 0.08)',
                                                color: 'var(--text-muted)',
                                                padding: '9px 16px',
                                                borderRadius: '10px',
                                                fontSize: '0.82rem',
                                                fontWeight: '500',
                                                cursor: 'pointer',
                                                boxShadow: '2px 2px 5px rgba(0, 0, 0, 0.03), -2px -2px 5px #ffffff, inset 0 1px 0 rgba(255, 255, 255, 0.8)',
                                                transition: 'all 0.2s ease'
                                            }}
                                        >
                                            Cancel
                                        </motion.button>
                                        <motion.button
                                            type="button"
                                            whileHover={isStep1Ready ? { y: -1, boxShadow: '0 6px 16px rgba(99, 102, 241, 0.35)' } : {}}
                                            whileTap={isStep1Ready ? { y: 1, scale: 0.98 } : {}}
                                            onClick={handleNextStep}
                                            disabled={!isStep1Ready}
                                            style={{
                                                flex: 1.2,
                                                background: isStep1Ready 
                                                    ? 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)' 
                                                    : '#f1f3f5',
                                                color: isStep1Ready ? '#ffffff' : 'var(--text-muted)',
                                                border: isStep1Ready ? '1px solid rgba(255, 255, 255, 0.25)' : '1px solid transparent',
                                                padding: '9px 18px',
                                                borderRadius: '10px',
                                                fontSize: '0.82rem',
                                                fontWeight: '600',
                                                cursor: isStep1Ready ? 'pointer' : 'not-allowed',
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                gap: '5px',
                                                boxShadow: isStep1Ready 
                                                    ? '0 4px 14px rgba(99, 102, 241, 0.3), inset 0 1px 1px rgba(255, 255, 255, 0.35), inset 0 -2px 3px rgba(0, 0, 0, 0.12)' 
                                                    : 'none',
                                                opacity: isStep1Ready ? 1 : 0.6,
                                                transition: 'all 0.2s ease'
                                            }}
                                        >
                                            <span>Next Step</span>
                                            <ChevronRight size={15} />
                                        </motion.button>
                                    </div>
                                </motion.div>
                            ) : (
                                /* ── STEP 2: TYPE DELETE CONFIRMATION ── */
                                <motion.div
                                    key="step2"
                                    initial={{ x: 16, opacity: 0 }}
                                    animate={{ x: 0, opacity: 1 }}
                                    exit={{ x: 16, opacity: 0 }}
                                    transition={{ duration: 0.2 }}
                                >
                                    <div style={{ textAlign: 'center', marginBottom: '16px' }}>
                                        <div style={{
                                            width: '42px', height: '42px', borderRadius: '12px',
                                            background: 'rgba(239, 68, 68, 0.08)', color: '#ef4444',
                                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                                            margin: '0 auto 10px'
                                        }}>
                                            <AlertTriangle size={22} strokeWidth={2.2} />
                                        </div>
                                        <h2 style={{ fontSize: '1.1rem', fontWeight: '600', color: '#ef4444', margin: '0 0 3px', letterSpacing: '-0.2px' }}>
                                            Final Confirmation
                                        </h2>
                                        <p style={{ fontSize: '0.78rem', fontWeight: '400', color: 'var(--text-muted)', margin: 0, lineHeight: 1.45 }}>
                                            All your profile data, uploaded notes, and credits will be permanently removed.
                                        </p>
                                    </div>

                                    <form onSubmit={handleConfirm} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                                        {/* Confirmation Input: Type DELETE */}
                                        <div>
                                            <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: '500', color: 'var(--text-muted)', marginBottom: '5px' }}>
                                                Type <span style={{ color: '#ef4444', fontWeight: '600' }}>DELETE</span> to confirm
                                            </label>
                                            <input
                                                type="text"
                                                value={confirmText}
                                                onChange={e => { setConfirmText(e.target.value); setError(''); }}
                                                placeholder="DELETE"
                                                className="del-modal-input"
                                                style={{ textAlign: 'center', letterSpacing: '2px', fontWeight: '600' }}
                                                disabled={loading}
                                                autoFocus
                                            />
                                        </div>

                                        {/* Password Verification for Non-Google Accounts, Popup Notice for Google Accounts */}
                                        {isGoogleUser ? (
                                            <div style={{
                                                background: '#f8fafc',
                                                border: '1px solid rgba(15, 23, 42, 0.08)',
                                                borderRadius: '10px',
                                                padding: '9px 12px',
                                                fontSize: '0.73rem',
                                                color: 'var(--text-muted)',
                                                lineHeight: 1.45,
                                                textAlign: 'center'
                                            }}>
                                                You will be prompted to confirm with your Google account before deletion completes.
                                            </div>
                                        ) : (
                                            <div style={{ position: 'relative' }}>
                                                <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: '500', color: 'var(--text-muted)', marginBottom: '5px' }}>
                                                    Account Password
                                                </label>
                                                <input
                                                    type={showPassword ? "text" : "password"}
                                                    value={password}
                                                    onChange={e => { setPassword(e.target.value); setError(''); }}
                                                    placeholder="Enter your password"
                                                    className="del-modal-input"
                                                    disabled={loading}
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => setShowPassword(!showPassword)}
                                                    style={{
                                                        position: 'absolute', right: '12px', top: '29px',
                                                        background: 'none', border: 'none', color: 'var(--text-muted)',
                                                        cursor: 'pointer', padding: 0
                                                    }}
                                                >
                                                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                                                </button>
                                            </div>
                                        )}

                                        {/* Error Alert */}
                                        {error && (
                                            <div style={{
                                                background: 'rgba(239, 68, 68, 0.06)',
                                                border: '1px solid rgba(239, 68, 68, 0.15)',
                                                color: '#ef4444',
                                                padding: '7px 12px',
                                                borderRadius: '8px',
                                                fontSize: '0.74rem',
                                                fontWeight: '500',
                                                textAlign: 'center'
                                            }}>
                                                {error}
                                            </div>
                                        )}

                                        {/* Action Buttons for Step 2 */}
                                        <div style={{ display: 'flex', gap: '10px', marginTop: '4px' }}>
                                            <motion.button
                                                type="button"
                                                whileHover={{ y: -1 }}
                                                whileTap={{ y: 1, scale: 0.98 }}
                                                onClick={() => { setStep(1); setError(''); }}
                                                disabled={loading}
                                                style={{
                                                    flex: 1,
                                                    background: '#ffffff',
                                                    border: '1px solid rgba(0, 0, 0, 0.08)',
                                                    color: 'var(--text-muted)',
                                                    padding: '9px 16px',
                                                    borderRadius: '10px',
                                                    fontSize: '0.82rem',
                                                    fontWeight: '500',
                                                    cursor: 'pointer',
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    gap: '4px',
                                                    boxShadow: '2px 2px 5px rgba(0, 0, 0, 0.03), -2px -2px 5px #ffffff, inset 0 1px 0 rgba(255, 255, 255, 0.8)',
                                                    transition: 'all 0.2s ease'
                                                }}
                                            >
                                                <ChevronLeft size={15} />
                                                <span>Back</span>
                                            </motion.button>
                                            <motion.button
                                                type="submit"
                                                whileHover={isDeleteReady && !loading ? { y: -1, boxShadow: '0 6px 18px rgba(220, 38, 38, 0.4)' } : {}}
                                                whileTap={isDeleteReady && !loading ? { y: 1, scale: 0.98 } : {}}
                                                disabled={loading || !isDeleteReady}
                                                style={{
                                                    flex: 1.3,
                                                    background: isDeleteReady 
                                                        ? 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)' 
                                                        : '#f1f3f5',
                                                    color: isDeleteReady ? '#ffffff' : 'var(--text-muted)',
                                                    border: isDeleteReady ? '1px solid rgba(255, 255, 255, 0.25)' : '1px solid transparent',
                                                    padding: '9px 18px',
                                                    borderRadius: '10px',
                                                    fontSize: '0.82rem',
                                                    fontWeight: '600',
                                                    cursor: isDeleteReady && !loading ? 'pointer' : 'not-allowed',
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    gap: '6px',
                                                    boxShadow: isDeleteReady 
                                                        ? '0 4px 14px rgba(220, 38, 38, 0.32), inset 0 1px 1px rgba(255, 255, 255, 0.35), inset 0 -2px 3px rgba(0, 0, 0, 0.12)' 
                                                        : 'none',
                                                    opacity: isDeleteReady ? 1 : 0.6,
                                                    transition: 'all 0.2s ease'
                                                }}
                                            >
                                                {loading ? (
                                                    <>
                                                        <Loader2 size={14} className="animate-spin" />
                                                        <span>Deleting...</span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <Trash2 size={14} />
                                                        <span>Permanently Delete</span>
                                                    </>
                                                )}
                                            </motion.button>
                                        </div>
                                    </form>
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </motion.div>
                </div>
            )}
        </AnimatePresence>,
        document.body
    );
};

export default DeleteAccountModal;
