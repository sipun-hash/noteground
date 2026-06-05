import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { motion } from 'framer-motion';

const VerifiedBadge = ({ size = 14, showText = false, style = {} }) => {
    return (
        <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            title="Verified Upload"
            style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: showText ? '0.2rem 0.6rem' : '3px',
                background: 'rgba(16, 185, 129, 0.1)',
                color: '#10b981',
                borderRadius: '50px',
                border: '1px solid rgba(16, 185, 129, 0.2)',
                backdropFilter: 'blur(4px)',
                fontWeight: '800',
                fontSize: '0.65rem',
                letterSpacing: '0.5px',
                position: 'relative',
                overflow: 'hidden',
                ...style
            }}
        >
            <motion.div
                animate={{
                    opacity: [0.4, 0.7, 0.4],
                    scale: [1, 1.1, 1],
                }}
                transition={{
                    duration: 2,
                    repeat: Infinity,
                    ease: "easeInOut"
                }}
                style={{
                    position: 'absolute',
                    inset: 0,
                    background: 'radial-gradient(circle, rgba(16, 185, 129, 0.2) 0%, transparent 70%)',
                    zIndex: 0
                }}
            />
            <ShieldCheck size={size} fill="currentColor" color="#fff" style={{ position: 'relative', zIndex: 1 }} />
            {showText && <span style={{ position: 'relative', zIndex: 1 }}>VERIFIED</span>}
        </motion.div>
    );
};

export default VerifiedBadge;
