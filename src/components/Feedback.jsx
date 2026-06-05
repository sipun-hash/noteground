import React from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle, Check, X, Loader2 } from 'lucide-react';

/* ─── Eye-catching Orbiting Loader ─── */
export const UniqueLoader = ({ label = 'Loading...' }) => (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '2rem' }}>
        <div className="modern-circle-loader">
            <svg viewBox="25 25 50 50">
                <circle className="bg" cx="50" cy="50" r="20" />
                <circle className="animate" cx="50" cy="50" r="20" />
            </svg>
        </div>
        {label && (
            <p className="loader-label">
                {label}
            </p>
        )}
    </div>
);

/* ─── Compact Button Loader ─── */
export const ButtonLoader = () => (
    <div className="btn-circle-loader">
        <Loader2 className="btn-spin" size={16} />
    </div>
);


/* ─── Neumorphic Confirmation Modal ─── */
export const ConfirmModal = ({ isOpen, title, message, onConfirm, onCancel, confirmText = 'Confirm', cancelText = 'Cancel', type = 'warning' }) => {
    React.useEffect(() => {
        if (isOpen) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = 'unset';
        }
        return () => {
            document.body.style.overflow = 'unset';
        };
    }, [isOpen]);

    if (typeof document === 'undefined') return null;
    return createPortal(
        <AnimatePresence>
            {isOpen && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="modal-overlay"
                    onClick={onCancel}
                >
                    <motion.div
                        initial={{ scale: 0.8, opacity: 0, y: 20 }}
                        animate={{ scale: 1, opacity: 1, y: 0 }}
                        exit={{ scale: 0.8, opacity: 0, y: 20 }}
                        className="modal-content"
                        onClick={e => e.stopPropagation()}
                    >
                        <div style={{
                            width: '80px', height: '80px', borderRadius: '50%',
                            background: 'var(--bg-main)', margin: '0 auto 1.5rem',
                            boxShadow: 'var(--shadow-dark), var(--shadow-light)',
                            display: 'flex', alignItems: 'center', justifyContent: 'center'
                        }}>
                            {type === 'warning' ? <AlertTriangle size={40} color="#f59e0b" /> : <Check size={40} color="#10b981" />}
                        </div>

                        <h2 style={{ fontSize: '1.75rem', fontWeight: '900', marginBottom: '0.75rem' }}>{title}</h2>
                        <p style={{ color: 'var(--text-muted)', fontWeight: '600', lineHeight: 1.6, marginBottom: '2.5rem' }}>{message}</p>

                        <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center' }}>
                            <button
                                onClick={onCancel}
                                style={{
                                    flex: 1, padding: '1rem', borderRadius: '50px',
                                    fontWeight: '700', fontSize: '1rem',
                                    color: 'var(--text-muted)',
                                    boxShadow: 'var(--shadow-dark), var(--shadow-light)',
                                    transition: 'all 0.2s'
                                }}
                                onMouseOver={e => e.currentTarget.style.boxShadow = 'var(--shadow-inset)'}
                                onMouseOut={e => e.currentTarget.style.boxShadow = 'var(--shadow-dark), var(--shadow-light)'}
                            >
                                {cancelText}
                            </button>
                            <button
                                onClick={onConfirm}
                                className="btn-pill btn-dark"
                                style={{ flex: 1, padding: '1rem', fontSize: '1rem' }}
                            >
                                {confirmText}
                            </button>
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>,
        document.body
    );
};
/* ─── Neumorphic Alert Modal ─── */
export const AlertModal = ({ isOpen, title, message, onConfirm, buttonText = 'OK', type = 'success' }) => {
    React.useEffect(() => {
        if (isOpen) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = 'unset';
        }
        return () => {
            document.body.style.overflow = 'unset';
        };
    }, [isOpen]);

    if (typeof document === 'undefined') return null;
    return createPortal(
        <AnimatePresence>
            {isOpen && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="modal-overlay"
                    onClick={onConfirm}
                >
                    <motion.div
                        initial={{ scale: 0.8, opacity: 0, y: 20 }}
                        animate={{ scale: 1, opacity: 1, y: 0 }}
                        exit={{ scale: 0.8, opacity: 0, y: 20 }}
                        className="modal-content"
                        onClick={e => e.stopPropagation()}
                    >
                        <div style={{
                            width: '80px', height: '80px', borderRadius: '50%',
                            background: 'var(--bg-main)', margin: '0 auto 1.5rem',
                            boxShadow: 'var(--shadow-dark), var(--shadow-light)',
                            display: 'flex', alignItems: 'center', justifyContent: 'center'
                        }}>
                            {type === 'error' ? <X size={40} color="#dc2626" /> :
                                type === 'warning' ? <AlertTriangle size={40} color="#f59e0b" /> :
                                    <Check size={40} color="#10b981" />}
                        </div>

                        <h2 style={{ fontSize: '1.75rem', fontWeight: '900', marginBottom: '0.75rem', color: 'var(--text-main)' }}>{title}</h2>
                        <p style={{ color: 'var(--text-muted)', fontWeight: '600', lineHeight: 1.6, marginBottom: '2.5rem' }}>{message}</p>

                        <button
                            onClick={onConfirm}
                            className="btn-pill btn-dark"
                            style={{ width: '100%', padding: '1rem', fontSize: '1rem' }}
                        >
                            {buttonText}
                        </button>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>,
        document.body
    );
};
