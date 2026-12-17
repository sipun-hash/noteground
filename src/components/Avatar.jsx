import React, { useState } from 'react';
import { User } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { resolveAvatarSrc } from '../utils/profileAvatars';

const Avatar = ({ src, name, size = '52px', borderSize = '2px', status, showBadge = false, flat = false, style }) => {
    const resolvedSrc = resolveAvatarSrc(src);
    const [isLoaded, setIsLoaded] = useState(false);
    const initials = name ? name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) : '';

    return (
        <div style={{
            position: 'relative',
            width: size,
            height: size,
            flexShrink: 0,
            ...style
        }}>
            <div style={{
                width: '100%',
                height: '100%',
                borderRadius: '50%', // Circular
                background: flat ? '#f8fafc' : 'linear-gradient(145deg, #ffffff, #d8dee1)',
                border: flat ? '1px solid rgba(15, 23, 42, 0.08)' : 'none',
                boxShadow: flat ? 'none' : '5px 5px 10px #c5cbce, -5px -5px 10px #ffffff',
                padding: flat ? 0 : borderSize,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transition: 'all 0.2s ease',
                position: 'relative',
                overflow: 'hidden'
            }}>
                <div style={{
                    width: '100%',
                    height: '100%',
                    borderRadius: '50%',
                    overflow: 'hidden',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: flat ? '#f1f5f9' : 'var(--bg-main)',
                    boxShadow: flat ? 'none' : 'inset 2px 2px 5px #c5cbce, inset -2px -2px 5px #ffffff',
                    position: 'relative'
                }}>
                    {resolvedSrc ? (
                        <>
                            <AnimatePresence>
                                {!isLoaded && (
                                    <motion.div 
                                        exit={{ opacity: 0 }}
                                        style={{ 
                                            position: 'absolute', inset: 0, 
                                            background: 'linear-gradient(90deg, #f0f0f0 25%, #e0e0e0 50%, #f0f0f0 75%)',
                                            backgroundSize: '200% 100%',
                                            animation: 'shimmer 1.5s infinite linear',
                                            zIndex: 1
                                        }} 
                                    />
                                )}
                            </AnimatePresence>
                            <motion.img 
                                key={resolvedSrc}
                                initial={{ opacity: 0 }}
                                animate={{ opacity: isLoaded ? 1 : 0 }}
                                transition={{ duration: 0.5, ease: "easeOut" }}
                                src={resolvedSrc} 
                                alt={name} 
                                onLoad={() => setIsLoaded(true)}
                                style={{ 
                                    width: '100%', 
                                    height: '100%', 
                                    objectFit: 'cover'
                                }} 
                            />
                        </>
                    ) : initials ? (
                        <span style={{ 
                            fontWeight: '800', 
                            fontSize: `calc(${size} * 0.35)`, 
                            color: 'var(--primary)',
                            opacity: 0.8
                        }}>
                            {initials}
                        </span>
                    ) : (
                        <User size={`calc(${size} * 0.5)`} color="var(--primary)" opacity={0.5} />
                    )}
                </div>
            </div>

            {/* Status Badge */}
            {showBadge && (
                <div style={{
                    position: 'absolute',
                    top: '-2px',
                    right: '-2px',
                    width: '14px',
                    height: '14px',
                    borderRadius: '50%',
                    background: status === 'unread' ? 'var(--primary-accent)' : (status === 'online' ? 'var(--success)' : 'var(--text-muted)'),
                    border: '2px solid #fff',
                    boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
                    zIndex: 2
                }} />
            )}
        </div>
    );
};

export default Avatar;
