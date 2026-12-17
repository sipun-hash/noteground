import React from 'react';
import { ShieldCheck, Clock } from 'lucide-react';
import { motion } from 'framer-motion';
import { getNoteReviewStatus } from '../utils/verificationStatus';

const VerifiedBadge = ({
    verified = true,
    size = 14,
    showText = false,
    title: customTitle = '',
    onClick = null,
    style = {}
}) => {
    const status = getNoteReviewStatus({ verified });
    const isVerified = status.verified;
    const palette = isVerified
        ? {
            bg: 'rgba(16, 185, 129, 0.1)',
            color: '#059669',
            border: 'rgba(16, 185, 129, 0.24)',
            glow: 'rgba(16, 185, 129, 0.2)'
        }
        : {
            bg: 'rgba(245, 158, 11, 0.1)',
            color: '#b45309',
            border: 'rgba(245, 158, 11, 0.25)',
            glow: 'rgba(245, 158, 11, 0.16)'
        };

    const Component = onClick ? motion.button : motion.div;

    return (
        <Component
            {...(onClick ? { type: 'button', onClick } : {})}
            initial={{ opacity: 0, scale: 0.88 }}
            animate={{ opacity: 1, scale: 1 }}
            title={customTitle || status.tooltip}
            aria-label={customTitle || status.tooltip}
            style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '4px',
                width: showText ? 'auto' : `${size + 10}px`,
                height: showText ? 'auto' : `${size + 10}px`,
                padding: showText ? '0.18rem 0.52rem' : '0',
                background: palette.bg,
                color: palette.color,
                borderRadius: '50px',
                border: `1px solid ${palette.border}`,
                backdropFilter: 'blur(4px)',
                fontWeight: '800',
                fontSize: '0.58rem',
                letterSpacing: '0.4px',
                lineHeight: 1,
                position: 'relative',
                overflow: 'hidden',
                cursor: onClick ? 'pointer' : 'default',
                flexShrink: 0,
                ...style
            }}
        >
            {isVerified && (
                <motion.div
                    animate={{
                        opacity: [0.4, 0.7, 0.4],
                        scale: [1, 1.1, 1],
                    }}
                    transition={{
                        duration: 2,
                        repeat: Infinity,
                        ease: 'easeInOut'
                    }}
                    style={{
                        position: 'absolute',
                        inset: 0,
                        background: `radial-gradient(circle, ${palette.glow} 0%, transparent 70%)`,
                        zIndex: 0
                    }}
                />
            )}
            {isVerified ? (
                <ShieldCheck size={size} fill="currentColor" color="#fff" style={{ position: 'relative', zIndex: 1, flexShrink: 0 }} />
            ) : (
                <Clock size={size} strokeWidth={2.5} style={{ position: 'relative', zIndex: 1, flexShrink: 0 }} />
            )}
            {showText && <span style={{ position: 'relative', zIndex: 1 }}>{status.badgeText}</span>}
        </Component>
    );
};

export default VerifiedBadge;
