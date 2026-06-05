import React from 'react';
import { useConfig } from '../context/ConfigContext';
import { motion, AnimatePresence } from 'framer-motion';
import { Megaphone, X } from 'lucide-react';

const Banner = () => {
    const config = useConfig();

    if (!config.showBanner || !config.bannerMessage) return null;

    return (
        <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            style={{
                background: 'var(--primary)',
                color: '#fff',
                fontSize: '0.8rem',
                fontWeight: '700',
                textAlign: 'center',
                padding: '0.6rem 1rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.5rem',
                position: 'relative',
                zIndex: 1100,
                boxShadow: '0 2px 10px rgba(0,0,0,0.1)'
            }}
        >
            <Megaphone size={14} className="banner-icon" />
            <span>{config.bannerMessage}</span>
        </motion.div>
    );
};

export default Banner;
