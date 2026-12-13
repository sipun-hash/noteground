import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence, useScroll, useMotionValueEvent } from 'framer-motion';
import { useNavigate, useLocation } from 'react-router-dom';
import { HelpCircle } from 'lucide-react';

const HelpButton = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const [hidden, setHidden] = useState(false);
    const scrollTimeout = useRef(null);
    const { scrollY } = useScroll();

    useMotionValueEvent(scrollY, "change", (latest) => {
        const previous = scrollY.getPrevious();
        if (latest > previous && latest > 150) {
            setHidden(true);
        } else {
            setHidden(false);
        }

        if (scrollTimeout.current) clearTimeout(scrollTimeout.current);
        scrollTimeout.current = setTimeout(() => {
            setHidden(false);
        }, 800); // Show after 0.8s of no scrolling
    });

    useEffect(() => {
        return () => {
            if (scrollTimeout.current) clearTimeout(scrollTimeout.current);
        };
    }, []);

    const isAdminPage = location.pathname === '/admin';
    const isSupportPage = location.pathname === '/support';

    if (isAdminPage || isSupportPage) return null;

    return (
        <>
            <style>{`
                .floating-help-btn {
                    position: fixed;
                    right: 20px;
                    bottom: 95px;
                    width: 48px;
                    height: 48px;
                    border-radius: 50%;
                    background: #1e293b; /* Premium Dark Slate */
                    color: #fff;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    box-shadow: 0 10px 25px rgba(0,0,0,0.15);
                    border: 2px solid rgba(255,255,255,0.1);
                    cursor: pointer;
                    z-index: 2000;
                    opacity: 0.4;
                    backdrop-filter: blur(8px);
                    transition: opacity 0.3s ease, transform 0.3s cubic-bezier(0.4, 0, 0.2, 1);
                }
                .floating-help-btn:hover {
                    opacity: 1 !important;
                    transform: scale(1.1) rotate(5deg);
                    background: #0f172a;
                }
                @media (min-width: 769px) {
                    .floating-help-btn {
                        bottom: 30px;
                        opacity: 0.5;
                    }
                }
                @media (max-width: 480px) {
                    .floating-help-btn {
                        width: 36px;
                        height: 36px;
                        right: 12px;
                        left: auto;
                        bottom: 74px;
                        opacity: 0.35;
                    }
                    .floating-help-btn svg {
                        width: 18px;
                        height: 18px;
                    }
                }
            `}</style>
            <AnimatePresence>
                {!hidden && (
                    <motion.button
                        initial={{ scale: 0, opacity: 0, y: 20 }}
                        animate={{ scale: 1, opacity: 1, y: 0 }}
                        exit={{ scale: 0, opacity: 0, y: 20 }}
                        whileTap={{ scale: 0.9 }}
                        onClick={() => navigate('/support')}
                        className="floating-help-btn"
                        title="Support & Feedback"
                    >
                        <HelpCircle size={22} />
                    </motion.button>
                )}
            </AnimatePresence>
        </>
    );
};

export default HelpButton;




