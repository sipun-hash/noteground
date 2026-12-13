import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useConfig } from '../context/ConfigContext';
import { X, Bell, ExternalLink, ShieldCheck, Sparkles, Zap } from 'lucide-react';
import { throttle } from '../utils/throttle';

const BroadcastModal = ({ previewData = null, onPreviewClose = null }) => {
    const config = useConfig();
    const [isVisible, setIsVisible] = useState(false);
    const [isExpired, setIsExpired] = useState(false);
    
    // Use preview data if provided, otherwise fallback to global config
    const broadcast = previewData || config?.broadcast;
    const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' && window.innerWidth <= 768);

    useEffect(() => {
        const handleResize = throttle(() => setIsMobile(window.innerWidth <= 768), 150);
        window.addEventListener('resize', handleResize);
        return () => {
            window.removeEventListener('resize', handleResize);
            handleResize.cancel();
        };
    }, []);

    useEffect(() => {
        // Reset visibility when broadcast changes to ensure fresh entrance
        setIsVisible(false);

        if (previewData) {
            // Instant show for preview
            setIsVisible(true);
            setIsExpired(false);
            return;
        }

        if (broadcast?.active && broadcast?.id) {
            // Scheduling Check: Only show if scheduled time has passed
            if (broadcast.scheduledTime && Date.now() < broadcast.scheduledTime) {
                return;
            }

            // Expiration Check: Do not show if expiration time has passed
            if (broadcast.expiresAt && Date.now() > broadcast.expiresAt) {
                setIsExpired(true);
                return;
            }
            setIsExpired(false);

            const dismissedId = localStorage.getItem('dismissed_broadcast');
            const sessionDismissedId = sessionStorage.getItem('dismissed_broadcast_session');
            
            if (dismissedId !== broadcast.id && sessionDismissedId !== broadcast.id) {
                // Delay showing for better UX and to allow "Exit" animation of previous if any
                const timer = setTimeout(() => setIsVisible(true), 1000);
                return () => clearTimeout(timer);
            }
        }
    }, [broadcast?.id, broadcast?.active, !!previewData]);

    const handleDismiss = (permanent = false) => {
        if (previewData && onPreviewClose) {
            onPreviewClose();
            return;
        }
        
        setIsVisible(false);
        if (broadcast?.id) {
            if (permanent) {
                localStorage.setItem('dismissed_broadcast', broadcast.id);
            } else {
                // Professional UX: Don't show again in THIS session if closed
                sessionStorage.setItem('dismissed_broadcast_session', broadcast.id);
            }
        }
    };

    if (!broadcast || (!previewData && (!broadcast.active || isExpired))) return null;

    return (
        <AnimatePresence mode="wait">
            {isVisible && (
                <div 
                    key={broadcast.id} // Key here or on motion.div ensures real-time updates reset the view
                    style={{
                        position: 'fixed',
                        inset: 0,
                        zIndex: 10000,
                        display: 'flex',
                        alignItems: isMobile ? 'flex-end' : 'center',
                        justifyContent: 'center',
                        background: 'rgba(0, 0, 0, 0.4)',
                        padding: isMobile ? 0 : '2rem',
                        backdropFilter: 'blur(8px)'
                    }}
                >
                    <motion.div
                        drag={isMobile ? "y" : false}
                        dragConstraints={{ top: 0, bottom: 0 }}
                        dragElastic={0.15}
                        onDragEnd={(e, info) => {
                            if (info.offset.y > 120 || info.velocity.y > 600) {
                                handleDismiss(false);
                            }
                        }}
                        initial={isMobile ? { y: '100%' } : { scale: 0.9, opacity: 0, y: 20 }}
                        animate={{ y: 0, scale: 1, opacity: 1 }}
                        exit={isMobile ? { y: '100%' } : { scale: 0.9, opacity: 0, y: 20 }}
                        transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                        style={{
                            width: '100%',
                            maxWidth: '480px',
                            background: '#fff',
                            borderRadius: isMobile ? '32px 32px 0 0' : '32px',
                            overflow: 'hidden',
                            position: 'relative',
                            boxShadow: isMobile ? '0 -10px 40px rgba(0,0,0,0.1)' : '0 20px 60px rgba(0,0,0,0.15)',
                            display: 'flex',
                            flexDirection: 'column',
                            paddingBottom: isMobile ? 'env(safe-area-inset-bottom, 2rem)' : '0',
                            touchAction: 'none' // Important for drag
                        }}
                    >
                        {/* Top Handle */}
                        <div style={{
                            width: '100%',
                            height: '24px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            paddingTop: '8px'
                        }}>
                            <div style={{
                                width: '36px',
                                height: '4px',
                                background: '#e2e8f0',
                                borderRadius: '10px'
                            }} />
                        </div>

                        {/* Top Gradient Background Area */}
                        <div style={{
                            height: '160px',
                            background: 'radial-gradient(circle at top, #fdf2f2 0%, #fff 70%)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            position: 'relative'
                        }}>
                            {/* Hexagon Radar Pulse Rings */}
                            {[1, 2].map((ring) => (
                                <motion.div
                                    key={ring}
                                    animate={{ 
                                        scale: [1, 1.6],
                                        opacity: [0.4, 0]
                                    }}
                                    transition={{ 
                                        duration: 3, 
                                        repeat: Infinity, 
                                        delay: ring * 1.5,
                                        ease: "easeOut" 
                                    }}
                                    style={{
                                        position: 'absolute',
                                        width: '90px',
                                        height: '100px',
                                        border: '2px solid #f87171',
                                        clipPath: 'polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%)',
                                        zIndex: 0
                                    }}
                                />
                            ))}

                            {/* Hexagonal Badge Wrapper */}
                            <div style={{
                                width: '90px',
                                height: '100px',
                                background: 'linear-gradient(135deg, #fecaca, #f87171)',
                                clipPath: 'polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                boxShadow: '0 8px 24px rgba(239, 68, 68, 0.25)',
                                position: 'relative',
                                zIndex: 1
                            }}>
                                <div style={{
                                    textAlign: 'center',
                                    color: '#fff',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    alignItems: 'center'
                                }}>
                                    <span style={{ fontSize: '1.75rem', fontWeight: '950', lineHeight: 1 }}>{broadcast.id?.slice(-1) || '1'}</span>
                                    <span style={{ fontSize: '0.65rem', fontWeight: '950', opacity: 0.9, textTransform: 'uppercase', marginTop: '2px' }}>update</span>
                                </div>
                            </div>

                            {/* Close Button - Discrete */}
                            <button
                                onClick={() => handleDismiss(false)}
                                style={{
                                    position: 'absolute',
                                    top: '0.75rem',
                                    right: '1.25rem',
                                    color: 'var(--text-muted)',
                                    opacity: 0.4,
                                    cursor: 'pointer',
                                    background: 'none',
                                    border: 'none',
                                    padding: '8px'
                                }}
                            >
                                <X size={20} />
                            </button>
                        </div>

                        {/* Content Section */}
                        <div style={{ padding: '1.5rem 2rem 2.5rem', textAlign: 'center' }}>
                            <motion.p 
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: 0.3 }}
                                style={{
                                    fontSize: '0.65rem',
                                    fontWeight: '950',
                                    color: 'var(--text-muted)',
                                    textTransform: 'uppercase',
                                    letterSpacing: '1.5px',
                                    marginBottom: '0.6rem'
                                }}
                            >
                                Broadcast: {new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase()}
                            </motion.p>
                            
                            <motion.h2 
                                initial={{ opacity: 0, y: 15 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: 0.4 }}
                                style={{
                                    fontSize: '1.75rem',
                                    fontWeight: '950',
                                    color: 'var(--primary)',
                                    marginBottom: '1rem',
                                    lineHeight: 1.15,
                                    padding: '0 1rem'
                                }}
                            >
                                {broadcast.title || 'Official Update'}
                            </motion.h2>
                            
                            <motion.p 
                                initial={{ opacity: 0, y: 15 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: 0.5 }}
                                style={{
                                    fontSize: '0.98rem',
                                    color: 'var(--text-muted)',
                                    lineHeight: 1.6,
                                    marginBottom: '2.5rem',
                                    fontWeight: '600',
                                    padding: '0 1rem',
                                    opacity: 0.8
                                }}
                            >
                                {broadcast.message || 'We have important updates to share with you. Stay tuned!'}
                            </motion.p>

                            {/* Action Button - Dark Pill */}
                            <motion.button
                                whileHover={{ scale: 1.02, boxShadow: '0 15px 40px rgba(0,0,0,0.2)' }}
                                whileTap={{ scale: 0.98 }}
                                onClick={() => {
                                    if (broadcast.buttonLink) window.location.href = broadcast.buttonLink;
                                    handleDismiss(true);
                                }}
                                style={{
                                    width: '100%',
                                    height: '62px',
                                    background: '#121212',
                                    color: '#fff',
                                    border: 'none',
                                    borderRadius: '100px',
                                    fontSize: '1.05rem',
                                    fontWeight: '950',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: '0.75rem',
                                    boxShadow: '0 10px 30px rgba(0,0,0,0.15)',
                                    transition: 'background 0.2s'
                                }}
                            >
                                {broadcast.buttonText || 'Ok'}
                                {broadcast.buttonLink && <ExternalLink size={18} strokeWidth={2.5} />}
                            </motion.button>

                            {/* Discrete Dismissal */}
                            <motion.button
                                whileHover={{ opacity: 0.8, color: 'var(--primary)' }}
                                onClick={() => handleDismiss(true)}
                                style={{
                                    marginTop: '1.75rem',
                                    background: 'none',
                                    border: 'none',
                                    color: 'var(--text-muted)',
                                    fontSize: '0.8rem',
                                    fontWeight: '800',
                                    cursor: 'pointer',
                                    opacity: 0.5,
                                    textDecoration: 'underline',
                                    textUnderlineOffset: '4px',
                                    transition: 'all 0.2s'
                                }}
                            >
                                Don't show this again
                            </motion.button>
                        </div>
                    </motion.div>
                </div>
            )}
        </AnimatePresence>
    );
};

export default BroadcastModal;
