import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

const RotatingPlaceholder = ({ prefix = "Search for", items = [], active = true, left = "2.75rem" }) => {
    const [index, setIndex] = useState(0);

    useEffect(() => {
        if (!active || items.length === 0) return;
        
        const interval = setInterval(() => {
            setIndex((prev) => (prev + 1) % items.length);
        }, 3000);
        
        return () => clearInterval(interval);
    }, [items.length, active]);

    if (!active) return null;

    return (
        <div 
            className="rotating-placeholder-container"
            style={{
                position: 'absolute',
                left: left,
                top: '50%',
                transform: 'translateY(-50%)',
                pointerEvents: 'none',
                display: 'flex',
                alignItems: 'center',
                fontSize: '0.85rem',
                color: 'var(--text-muted)',
                opacity: 0.7,
                height: '24px',
                overflow: 'hidden',
                zIndex: 3
            }}
        >
            <span style={{ whiteSpace: 'nowrap' }}>{prefix}</span>
            <div style={{ position: 'relative', marginLeft: '5px', height: '24px', width: '200px' }}>
                <AnimatePresence mode="wait">
                    <motion.span
                        key={index}
                        initial={{ y: 15, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        exit={{ y: -15, opacity: 0 }}
                        transition={{ 
                            duration: 0.4,
                            ease: [0.23, 1, 0.32, 1]
                        }}
                        style={{ 
                            position: 'absolute', 
                            whiteSpace: 'nowrap',
                            left: 0,
                            top: 0,
                            height: '100%',
                            display: 'flex',
                            alignItems: 'center',
                            fontWeight: '500'
                        }}
                    >
                        {items[index]}
                    </motion.span>
                </AnimatePresence>
            </div>
        </div>
    );
};

export default RotatingPlaceholder;
