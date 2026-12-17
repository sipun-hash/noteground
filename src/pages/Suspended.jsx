import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Octagon, LogOut, ShieldAlert, Send, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { db } from '../services/firebase';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import SEO from '../components/SEO';

const Suspended = () => {
    const { currentUser, logout, userProfile } = useAuth();
    const [isAppealing, setIsAppealing] = useState(false);
    const [appealText, setAppealText] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [hasSubmitted, setHasSubmitted] = useState(false);

    const handleAppeal = async (e) => {
        e.preventDefault();
        if (!appealText.trim() || isSubmitting) return;

        setIsSubmitting(true);
        try {
            await addDoc(collection(db, 'appeals'), {
                userId: currentUser.uid,
                userName: currentUser.displayName || userProfile?.name || 'Student',
                userEmail: currentUser.email,
                reason: appealText.trim(),
                timestamp: serverTimestamp(),
                status: 'pending',
                strikes: userProfile?.reports || 5
            });
            setHasSubmitted(true);
        } catch (err) {
            console.error("Appeal failed:", err);
            alert("Failed to submit request. Please try again.");
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div style={{ 
            display: 'flex', 
            flexDirection: 'column', 
            alignItems: 'center', 
            justifyContent: 'center', 
            minHeight: '100dvh',
            background: 'var(--bg-main)', 
            textAlign: 'center', 
            padding: '2rem' 
        }}>
            <SEO
                title="Account Suspended"
                description="Your Noteground account has been suspended due to community guideline violations."
                noindex={true}
            />
            <AnimatePresence mode="wait">
                {!isAppealing ? (
                    <motion.div 
                        key="main"
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.9 }}
                        style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}
                    >
                        <div style={{ 
                            width: '120px', 
                            height: '120px', 
                            borderRadius: '50%', 
                            background: 'rgba(220, 38, 38, 0.05)', 
                            display: 'flex', 
                            alignItems: 'center', 
                            justifyContent: 'center', 
                            marginBottom: '2.5rem',
                            boxShadow: 'var(--shadow-dark), var(--shadow-light)',
                            position: 'relative'
                        }}>
                            <div style={{
                                width: '60px',
                                height: '60px',
                                background: '#ef4444',
                                clipPath: 'polygon(30% 0%, 70% 0%, 100% 30%, 100% 70%, 70% 100%, 30% 100%, 0% 70%, 0% 30%)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                boxShadow: '0 8px 24px rgba(239, 68, 68, 0.4)'
                            }}>
                                <div style={{ width: '40px', height: '4px', background: 'white', borderRadius: '2px' }} />
                            </div>
                            <motion.div 
                                animate={{ scale: [1, 1.2, 1], opacity: [0.3, 0.6, 0.3] }}
                                transition={{ repeat: Infinity, duration: 2 }}
                                style={{ position: 'absolute', inset: 0, borderRadius: '50%', border: '2px solid #ef4444' }}
                            />
                        </div>

                        <h1 style={{ fontSize: '2.25rem', fontWeight: '900', color: '#ef4444', marginBottom: '1rem', letterSpacing: '-0.5px' }}>
                            Account Suspended
                        </h1>

                        <p style={{ color: 'var(--text-muted)', fontWeight: '600', maxWidth: '420px', lineHeight: 1.7, fontSize: '1.05rem', marginBottom: '3rem' }}>
                            Your account has received 5 community strikes and is permanently blocked from Noteground for violating safety guidelines.
                        </p>

                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', justifyContent: 'center' }}>
                            <button onClick={() => logout()} className="btn-pill" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.875rem 2rem' }}>
                                <LogOut size={18} /> Sign Out
                            </button>
                            <button 
                                onClick={() => setIsAppealing(true)} 
                                className="btn-pill" 
                                style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.875rem 2rem', background: 'var(--bg-main)', color: 'var(--text-main)', boxShadow: 'var(--shadow-dark), var(--shadow-light)' }}
                            >
                                <ShieldAlert size={18} color="#ef4444" /> Request Review
                            </button>
                        </div>
                    </motion.div>
                ) : (
                    <motion.div 
                        key="appeal"
                        initial={{ opacity: 0, scale: 0.9, y: 20 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 1.1 }}
                        className="soft-card"
                        style={{ width: '100%', maxWidth: '450px', padding: '2.5rem', textAlign: 'left' }}
                    >
                        {hasSubmitted ? (
                            <div style={{ textAlign: 'center', padding: '1rem 0' }}>
                                <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: 'rgba(16, 185, 129, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.5rem' }}>
                                    <CheckCircle2 size={32} color="#10b981" />
                                </div>
                                <h2 style={{ fontSize: '1.5rem', fontWeight: '900', marginBottom: '0.75rem' }}>Request Sent</h2>
                                <p style={{ color: 'var(--text-muted)', fontWeight: '600', fontSize: '0.9rem', marginBottom: '2rem' }}>
                                    Our trust and safety team will review your account. You will receive an update via email.
                                </p>
                                <button onClick={() => logout()} className="btn-pill btn-dark" style={{ width: '100%' }}>
                                    Close & Sign Out
                                </button>
                            </div>
                        ) : (
                            <>
                                <h2 style={{ fontSize: '1.75rem', fontWeight: '900', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '12px' }}>
                                    <ShieldAlert color="#ef4444" /> Recovery Request
                                </h2>
                                <p style={{ color: 'var(--text-muted)', fontWeight: '600', fontSize: '0.85rem', marginBottom: '2rem' }}>
                                    If you believe this suspension was a mistake, please explain why. Our team will review your case within 24-48 hours.
                                </p>

                                <form onSubmit={handleAppeal}>
                                    <textarea 
                                        required
                                        value={appealText}
                                        onChange={(e) => setAppealText(e.target.value)}
                                        placeholder="Explain your situation..."
                                        style={{
                                            width: '100%',
                                            height: '150px',
                                            padding: '1.25rem',
                                            borderRadius: '20px',
                                            background: 'var(--bg-main)',
                                            border: 'none',
                                            boxShadow: 'var(--shadow-inset)',
                                            fontSize: '0.95rem',
                                            fontWeight: '600',
                                            color: 'var(--text-main)',
                                            marginBottom: '2rem',
                                            outline: 'none',
                                            resize: 'none'
                                        }}
                                    />

                                    <div style={{ display: 'flex', gap: '1rem' }}>
                                        <button 
                                            type="button" 
                                            onClick={() => setIsAppealing(false)} 
                                            style={{ flex: 1, padding: '0.875rem', borderRadius: '50px', border: 'none', background: 'none', fontWeight: '800', color: 'var(--text-muted)', cursor: 'pointer' }}
                                        >
                                            Back
                                        </button>
                                        <button 
                                            type="submit" 
                                            disabled={isSubmitting || !appealText.trim()}
                                            className="btn-pill btn-dark"
                                            style={{ flex: 2, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px' }}
                                        >
                                            {isSubmitting ? 'Sending...' : <><Send size={18} /> Submit Request</>}
                                        </button>
                                    </div>
                                </form>
                            </>
                        )}
                    </motion.div>
                )}
            </AnimatePresence>

            <motion.button 
                initial={{ opacity: 0 }}
                animate={{ opacity: 0.7 }}
                whileHover={{ opacity: 1, y: -2 }}
                onClick={() => window.open('/guidelines', '_blank')}
                style={{ 
                    position: 'fixed', bottom: '5rem', background: 'rgba(var(--primary-rgb), 0.05)', 
                    border: '1px solid var(--primary)', color: 'var(--primary)', 
                    padding: '0.5rem 1.25rem', borderRadius: '50px', fontSize: '0.7rem', 
                    fontWeight: '950', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' 
                }}
            >
                <ShieldAlert size={14} /> REVIEW COMMUNITY GUIDELINES
            </motion.button>

            <div style={{ position: 'fixed', bottom: '2rem', fontSize: '0.75rem', fontWeight: '800', color: 'var(--text-muted)', opacity: 0.5, textTransform: 'uppercase', letterSpacing: '2px' }}>
                Noteground Security System
            </div>
        </div>
    );
};

export default Suspended;
