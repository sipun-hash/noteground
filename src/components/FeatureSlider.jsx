import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronLeft, ChevronRight, Star, Coins, ShieldCheck, Cpu } from 'lucide-react';
import student1 from '../assets/student1.png';
import student2 from '../assets/student2.png';
import student3 from '../assets/student3.png';

const features = [
    {
        title: "Quality Notes",
        description: "Verified academic notes shared by top-performing students.",
        bg: "linear-gradient(135deg, #a6dbfdff 0%, #cde5f5ff 100%)",
        accent: "#3b82f6",
        widget: 'rating',
        image: "/Gemini_Generated_Image_177ts2177ts2177t(1).webp",
        size: 120
    },
    {
        title: "Earn Credits",
        description: "Upload your notes to earn credits for premium downloads.",
        bg: "linear-gradient(135deg, #fcefb8ff 0%, #fff9dfff 100%)",
        accent: "#f59e0b",
        widget: 'credits',
        image: "/Gemini_Generated_Image_1dw0yi1dw0yi1dw0-removebg-preview.webp",
        size: 100
    },
    {
        title: "Verified Content",
        description: "Every upload is reviewed to ensure academic integrity.",
        bg: "linear-gradient(135deg, #ccfbdcff 0%, #e2ffebff 100%)",
        accent: "#10b981",
        widget: 'verified',
        image: "/Gemini_Generated_Image_5unk25unk25unk25(1).webp",
        size: 120
    },
    {
        title: "Student Community",
        description: "Join thousands of students building the future of learning.",
        bg: "linear-gradient(135deg, #ecdbfeff 0%, #f2e5ffff 100%)",
        accent: "#a855f7",
        widget: 'avatars',
        image: "/ChatGPT_Image_May_5__2026__06_13_21_PM-removebg-preview.png",
        size: 100
    },
    {
        title: "Smart Learning",
        description: "Find simplified explanations for complex academic topics.",
        bg: "linear-gradient(135deg, #d3ddfdff 0%, #f8ddffff 100%)",
        accent: "#6366f1",
        widget: 'ai',
        image: "/Gemini_Generated_Image_60d75x60d75x60d7(1).webp",
        size: 120
    }
];

/* ── Premium Widgets ── */

const LiveCounter = () => (
    <div style={{ position: 'relative', padding: '0.75rem', borderRadius: '14px', background: 'var(--white)', boxShadow: 'var(--shadow-inset)', overflow: 'hidden', minWidth: '130px' }}>
        <svg style={{ position: 'absolute', bottom: 0, left: 0, width: '100%', height: '30px', opacity: 0.1 }} viewBox="0 0 100 30" preserveAspectRatio="none">
            <motion.path
                d="M0 20 Q 25 10, 50 20 T 100 10"
                fill="none" stroke="#3b82f6" strokeWidth="2"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 2, repeat: Infinity }}
            />
        </svg>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '4px' }}>
            <span style={{ fontSize: '1.25rem', fontWeight: '1000', color: '#111' }}>12,540</span>
            <div style={{ display: 'flex', gap: '1.5px', color: '#f59e0b' }}>
                <Star size={10} fill="#f59e0b" />
                <Star size={10} fill="#f59e0b" />
            </div>
        </div>
        <span style={{ fontSize: '0.55rem', fontWeight: '900', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Total Downloads</span>
    </div>
);

const FloatingCredits = () => {
    const credits = Array.from({ length: 4 });
    return (
        <div style={{ position: 'relative', width: '130px', height: '56px', background: 'linear-gradient(to right, #fff, #fefce8)', borderRadius: '14px', boxShadow: 'var(--shadow-inset)', border: '1px solid #fed2c7ff', padding: '0 1rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', overflow: 'hidden' }}>
            <motion.div animate={{ rotate: [0, 8, -8, 0] }} transition={{ duration: 3, repeat: Infinity }}>
                <Coins size={20} color="#f59e0b" />
            </motion.div>
            <div style={{ textAlign: 'right' }}>
                <span style={{ display: 'block', fontSize: '1.1rem', fontWeight: '1000', color: '#b45309', lineHeight: 1 }}>+50</span>
                <span style={{ fontSize: '0.52rem', fontWeight: '900', color: '#d97706' }}>/ UPLOAD</span>
            </div>
            {credits.map((_, i) => (
                <motion.div
                    key={i}
                    style={{ position: 'absolute', right: '40px', bottom: '-10px', width: '14px', height: '14px', borderRadius: '50%', background: '#f59e0b', color: '#fff', fontSize: '7px', fontWeight: '900', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1 }}
                    animate={{
                        y: [-20, -70],
                        x: [0, (i % 2 === 0 ? 15 : -15)],
                        opacity: [0, 1, 0],
                        scale: [0.5, 1, 0.8]
                    }}
                    transition={{ duration: 2, delay: i * 0.5, repeat: Infinity, ease: "easeOut" }}
                >
                    +5
                </motion.div>
            ))}
        </div>
    );
};

const AnimatedScan = () => (
    <div style={{ position: 'relative', width: '140px', height: '58px', background: 'var(--white)', borderRadius: '14px', boxShadow: 'var(--shadow-inset)', border: '1px solid #dcfce7', padding: '0.5rem 0.75rem', display: 'flex', alignItems: 'center', gap: '10px' }}>
        <div style={{ position: 'relative', width: '32px', height: '32px', background: '#f0fdf4', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <ShieldCheck size={18} color="#10b981" />
            <motion.div
                style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '2px', background: '#10b981', zIndex: 2 }}
                animate={{ top: ['0%', '100%', '0%'] }}
                transition={{ duration: 2, repeat: Infinity }}
            />
        </div>
        <div>
            <div style={{ width: '60px', height: '4px', background: '#e2e8f0', borderRadius: '10px', marginBottom: '4px', overflow: 'hidden' }}>
                <motion.div style={{ height: '100%', background: '#10b981', width: '70%', borderRadius: '10px' }} animate={{ width: ['20%', '100%', '20%'] }} transition={{ duration: 3, repeat: Infinity }} />
            </div>
            <span style={{ fontSize: '0.58rem', fontWeight: '900', color: '#059669', opacity: 0.8 }}>SECURITY SCAN</span>
        </div>
    </div>
);

const AnimatedCommunity = () => (
    <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
        <div style={{ display: 'flex' }}>
            {[student1, student2, student3].map((s, i) => (
                <div key={i} style={{ position: 'relative', marginLeft: i === 0 ? 0 : -16 }}>
                    <div style={{ width: '46px', height: '46px', borderRadius: '50%', border: '3px solid var(--white)', background: '#eee', overflow: 'hidden', boxShadow: '0 4px 10px rgba(0,0,0,0.1)' }}>
                        <img src={s} alt={`Student ${i + 1} profile`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    </div>
                    {i === 2 && (
                        <div style={{ position: 'absolute', top: 0, right: -2 }}>
                            <div style={{ width: '12px', height: '12px', background: '#10b981', borderRadius: '50%', border: '2px solid var(--white)', boxShadow: '0 0 0 3px #a7f3d0' }} />
                        </div>
                    )}
                </div>
            ))}
        </div>
        <div style={{ background: 'rgba(245, 243, 255, 0.4)', backdropFilter: 'blur(8px)', border: '1px solid rgba(139, 92, 246, 0.2)', padding: '0.45rem 1rem', borderRadius: '50px', boxShadow: 'inset 3px 3px 8px rgba(139, 92, 246, 0.15), inset -3px -3px 8px rgba(255, 255, 255, 0.9)' }}>
            <span style={{ fontSize: '0.7rem', fontWeight: '800', color: '#6d28d9', letterSpacing: '0.2px' }}>+120 Online</span>
        </div>
    </div>
);

const ProcessingAI = () => {
    const messages = [
        "Analyzing 'Quantum Physics'...",
        "Simplifying complex terms...",
        "Generating insight card...",
        "Optimizing explanation..."
    ];
    const [msgIndex, setMsgIndex] = useState(0);

    useEffect(() => {
        const interval = setInterval(() => {
            setMsgIndex(prev => (prev + 1) % messages.length);
        }, 3000);
        return () => clearInterval(interval);
    }, []);

    return (
        <div style={{ position: 'relative', width: '250px', height: '68px', background: 'rgba(255, 255, 255, 0.3)', backdropFilter: 'blur(16px)', borderRadius: '18px', border: '1px solid rgba(255, 255, 255, 0.4)', boxShadow: 'inset 4px 4px 12px rgba(99, 102, 241, 0.15), inset -4px -4px 12px rgba(255, 255, 255, 0.9), 0 8px 32px rgba(99, 102, 241, 0.12)', padding: '0.75rem 1rem', display: 'flex', alignItems: 'center', gap: '14px', overflow: 'hidden' }}>
            {/* Core Icon */}
            <div style={{ position: 'relative', width: '36px', height: '36px', minWidth: '36px', background: 'rgba(99, 102, 241, 0.08)', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid rgba(99, 102, 241, 0.15)', boxShadow: 'inset 2px 2px 5px rgba(99, 102, 241, 0.1), inset -2px -2px 5px rgba(255, 255, 255, 0.7)' }}>
                <div>
                    <Cpu size={18} color="#6366f1" />
                </div>
            </div>

            <div style={{ flex: 1, zIndex: 2 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '2px' }}>
                    <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#4f46e5', boxShadow: '0 0 8px rgba(79, 70, 229, 0.6)' }} />
                    <span style={{ fontSize: '0.65rem', fontWeight: '900', color: '#4338ca', letterSpacing: '0.8px' }}>AI ENGINE ACTIVE</span>
                </div>
                <div style={{ position: 'relative', height: '16px' }}>
                    <AnimatePresence mode="wait">
                        <motion.span
                            key={msgIndex}
                            initial={{ opacity: 0, y: 5 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -5 }}
                            transition={{ duration: 0.3 }}
                            style={{ position: 'absolute', top: 0, left: 0, fontSize: '0.65rem', fontWeight: '700', color: '#475569', whiteSpace: 'nowrap' }}
                        >
                            {messages[msgIndex]}
                        </motion.span>
                    </AnimatePresence>
                </div>
            </div>
        </div>
    );
};

const FeatureSlider = () => {
    const [index, setIndex] = useState(0);
    const [direction, setDirection] = useState(0);
    const [isHovered, setIsHovered] = useState(false);
    const [imageLoading, setImageLoading] = useState(true);
    const [loadedImages, setLoadedImages] = useState({});
    const timerRef = useRef(null);
    const isAnimating = useRef(false);

    useEffect(() => {
        if (loadedImages[features[index].image]) {
            setImageLoading(false);
        } else {
            setImageLoading(true);
        }
    }, [index, loadedImages]);

    const resetTimer = () => {
        if (timerRef.current) clearInterval(timerRef.current);
        timerRef.current = setInterval(() => {
            setDirection(1);
            setIndex((prev) => (prev + 1) % features.length);
        }, 6000);
    };

    useEffect(() => {
        resetTimer();
        
        // Prefetch all features images to cache them
        features.forEach((feature) => {
            const img = new Image();
            img.src = feature.image;
            img.onload = () => {
                setLoadedImages(prev => ({ ...prev, [feature.image]: true }));
            };
        });

        return () => clearInterval(timerRef.current);
    }, []);

    const paginate = (newDirection) => {
        if (isAnimating.current) return;
        isAnimating.current = true;
        setDirection(newDirection);
        setIndex((prev) => (prev + newDirection + features.length) % features.length);
        resetTimer();
    };

    const variants = {
        enter: (direction) => ({ x: direction > 0 ? 100 : -100, opacity: 0, scale: 0.98 }),
        center: { zIndex: 1, x: 0, opacity: 1, scale: 1, transition: { x: { type: "spring", stiffness: 300, damping: 30 }, opacity: { duration: 0.4 } } },
        exit: (direction) => ({ zIndex: 0, x: direction < 0 ? 100 : -100, opacity: 0, scale: 0.98, transition: { opacity: { duration: 0.3 } } })
    };

    const renderWidget = (type) => {
        switch (type) {
            case 'rating': return <LiveCounter />;
            case 'credits': return <FloatingCredits />;
            case 'verified': return <AnimatedScan />;
            case 'avatars': return <AnimatedCommunity />;
            case 'ai': return <ProcessingAI />;
            default: return null;
        }
    };

    return (
        <div
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
            className="feature-slider-wrapper"
        >
            <style>{`
                .feature-slider-wrapper {
                    width: 100%;
                    max-width: 600px;
                    margin: 1rem auto 1.5rem;
                    position: relative;
                }
                .feature-slider-inner {
                    padding: 0 12px;
                    width: 100%;
                }
                .feature-slider-main {
                    position: relative; 
                    aspect-ratio: 21/9; 
                    min-height: 140px; 
                    border-radius: 0; 
                    background: var(--surface); 
                    box-shadow: var(--shadow-dark), var(--shadow-light); 
                    border: 4px solid rgba(255, 255, 255, 0.2); 
                    overflow: hidden;
                }
                .feature-slide {
                    position: absolute;
                    inset: 0;
                    display: flex;
                    align-items: center;
                    padding: 1.25rem 1.75rem;
                    gap: 1.5rem;
                    cursor: grab;
                }
                .feature-image-container {
                    position: relative;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    margin-right: -0.5rem;
                }
                .feature-info {
                    flex: 1;
                    text-align: left;
                }
                .feature-slider-dots {
                    display: flex;
                    justify-content: center;
                    gap: 6px;
                    margin-top: 1.25rem;
                }

                @media (max-width: 640px) {
                    .feature-slider-wrapper {
                        max-width: none;
                        margin: 0.75rem -12px 1rem;
                        width: calc(100% + 24px);
                    }
                    .feature-slider-inner {
                        padding: 0;
                    }
                    .feature-slider-main {
                        border-width: 1.5px;
                        min-height: 120px;
                    }
                    .feature-slide {
                        padding: 0.75rem 1rem;
                        gap: 1rem;
                    }
                    .feature-info h3 {
                        font-size: 1rem !important;
                        margin-bottom: 0.1rem !important;
                    }
                    .feature-info p {
                        font-size: 0.72rem !important;
                        margin-bottom: 0.5rem !important;
                        line-height: 1.3 !important;
                    }
                    .feature-slider-dots {
                        margin-top: 0.75rem;
                    }
                }
            `}</style>
            <div className="feature-slider-inner">
                <div className="feature-slider-main">
                    <AnimatePresence mode="wait" custom={direction}>
                        <motion.div
                            key={index}
                            custom={direction}
                            variants={variants}
                            initial="enter"
                            animate="center"
                            exit="exit"
                            onAnimationComplete={() => { isAnimating.current = false; }}
                            drag="x"
                            dragConstraints={{ left: 0, right: 0 }}
                            dragElastic={0.15}
                            onDragEnd={(_, info) => {
                                const swipeThreshold = 50;
                                if (info.offset.x > swipeThreshold) {
                                    paginate(-1);
                                } else if (info.offset.x < -swipeThreshold) {
                                    paginate(1);
                                }
                            }}
                            className="feature-slide"
                            style={{ background: features[index].bg }}
                            whileTap={{ cursor: 'grabbing' }}
                        >
                            {/* Premium 3D Badge Image with Bottom Shadow */}
                            <div 
                                className="feature-image-container"
                                style={{ 
                                    width: `${features[index].size}px`, 
                                    height: `${features[index].size}px`, 
                                    minWidth: `${features[index].size}px` 
                                }}
                            >
                                <AnimatePresence>
                                    {imageLoading && (
                                        <motion.div
                                            initial={{ opacity: 0 }}
                                            animate={{ opacity: 1 }}
                                            exit={{ opacity: 0 }}
                                            style={{
                                                position: 'absolute',
                                                inset: '10px',
                                                borderRadius: '20px',
                                                background: 'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.6) 50%, rgba(255,255,255,0) 100%)',
                                                backgroundSize: '200% 100%',
                                                animation: 'shimmer 1.5s infinite linear',
                                                zIndex: 1,
                                                backdropFilter: 'blur(4px)'
                                            }}
                                        />
                                    )}
                                </AnimatePresence>
                                <motion.img
                                    key={features[index].image}
                                    src={features[index].image}
                                    alt={`${features[index]?.title || 'Feature'} illustration`}
                                    initial={{ scale: 0.8, opacity: 0, rotate: -12 }}
                                    animate={{
                                        scale: imageLoading ? 0.8 : 1,
                                        opacity: imageLoading ? 0 : 1,
                                        rotate: imageLoading ? -12 : 0
                                    }}
                                    onLoad={() => {
                                        setLoadedImages(prev => ({ ...prev, [features[index].image]: true }));
                                        setImageLoading(false);
                                    }}
                                    transition={{ duration: 0.6, ease: "easeOut" }}
                                    style={{
                                        width: '100%',
                                        height: '100%',
                                        objectFit: 'contain',
                                        display: 'block',
                                        filter: 'drop-shadow(0 8px 16px rgba(0,0,0,0.06))',
                                        position: 'relative',
                                        zIndex: 2
                                    }}
                                />
                            </div>

                            <div className="feature-info">
                                <motion.h3 style={{
                                    fontSize: '1.15rem',
                                    fontWeight: '1000',
                                    marginBottom: '0.2rem',
                                    color: '#0f172a',
                                    letterSpacing: '-0.3px',
                                    textShadow: '0 2px 10px rgba(0,0,0,0.08)'
                                }}>
                                    {features[index].title}
                                </motion.h3>
                                <motion.p style={{
                                    fontSize: '0.8rem',
                                    color: '#64748b',
                                    fontWeight: '600',
                                    lineHeight: '1.4',
                                    display: '-webkit-box',
                                    WebkitLineClamp: 2,
                                    WebkitBoxOrient: 'vertical',
                                    overflow: 'hidden',
                                    marginBottom: '0.75rem',
                                    textShadow: '0 1px 5px rgba(0,0,0,0.05)'
                                }}>
                                    {features[index].description}
                                </motion.p>

                                {renderWidget(features[index].widget)}
                            </div>
                        </motion.div>
                    </AnimatePresence>

                    <button onClick={() => paginate(-1)} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', zIndex: 10, width: '32px', height: '32px', borderRadius: '50%', background: 'var(--white)', opacity: isHovered ? 1 : 0, boxShadow: 'var(--shadow-dark)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><ChevronLeft size={18} /></button>
                    <button onClick={() => paginate(1)} style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', zIndex: 10, width: '32px', height: '32px', borderRadius: '50%', background: 'var(--white)', opacity: isHovered ? 1 : 0, boxShadow: 'var(--shadow-dark)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><ChevronRight size={18} /></button>
                </div>

                <div className="feature-slider-dots">
                    {features.map((_, i) => (
                        <div key={i} onClick={() => setIndex(i)} style={{ width: i === index ? '24px' : '6px', height: '6px', borderRadius: '10px', background: i === index ? features[index].accent : '#cbd5e1', transition: 'all 0.3s ease' }} />
                    ))}
                </div>
            </div>
        </div>
    );
};

export default FeatureSlider;

