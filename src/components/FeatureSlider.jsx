import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronLeft, ChevronRight, Star, Coins, ShieldCheck, Cpu } from 'lucide-react';
import student1 from '../assets/student1.png';
import student2 from '../assets/student2.png';
import student3 from '../assets/student3.png';

const features = [
    {
        title: "Quality Notes",
        tag: "TOP RATED",
        description: "Verified academic notes shared by top-performing students.",
        bg: "linear-gradient(135deg, #a6dbfdff 0%, #cde5f5ff 100%)",
        accent: "#3b82f6",
        widget: 'rating',
        image: "/Gemini_Generated_Image_177ts2177ts2177t(1).webp",
        size: 120
    },
    {
        title: "Earn Credits",
        tag: "REWARDS PROGRAM",
        description: "Upload your notes to earn credits for premium downloads.",
        bg: "linear-gradient(135deg, #fcefb8ff 0%, #fff9dfff 100%)",
        accent: "#f59e0b",
        widget: 'credits',
        image: "/Gemini_Generated_Image_1dw0yi1dw0yi1dw0-removebg-preview.webp",
        size: 100
    },
    {
        title: "Verified Content",
        tag: "ACADEMIC INTEGRITY",
        description: "Every upload is reviewed to ensure academic integrity.",
        bg: "linear-gradient(135deg, #ccfbdcff 0%, #e2ffebff 100%)",
        accent: "#10b981",
        widget: 'verified',
        image: "/Gemini_Generated_Image_5unk25unk25unk25(1).webp",
        size: 120
    },
    {
        title: "Student Community",
        tag: "PEER NETWORK",
        description: "Join thousands of students building the future of learning.",
        bg: "linear-gradient(135deg, #ecdbfeff 0%, #f2e5ffff 100%)",
        accent: "#a855f7",
        widget: 'avatars',
        image: "/ChatGPT_Image_May_5__2026__06_13_21_PM-removebg-preview.png",
        size: 100
    },
    {
        title: "Smart Learning",
        tag: "AI ASSISTED",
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
    <div className="widget-live-counter" style={{ position: 'relative', padding: '0.45rem 0.75rem', borderRadius: '12px', background: 'var(--white)', boxShadow: 'var(--shadow-inset)', overflow: 'hidden', minWidth: '115px' }}>
        <svg style={{ position: 'absolute', bottom: 0, left: 0, width: '100%', height: '22px', opacity: 0.1 }} viewBox="0 0 100 30" preserveAspectRatio="none">
            <motion.path
                d="M0 20 Q 25 10, 50 20 T 100 10"
                fill="none" stroke="#3b82f6" strokeWidth="2"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 2, repeat: Infinity }}
            />
        </svg>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '2px' }}>
            <span style={{ fontSize: '1.05rem', fontWeight: '1000', color: '#111' }}>12,540</span>
            <div style={{ display: 'flex', gap: '1.5px', color: '#f59e0b' }}>
                <Star size={9} fill="#f59e0b" />
                <Star size={9} fill="#f59e0b" />
            </div>
        </div>
        <span style={{ fontSize: '0.52rem', fontWeight: '900', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Total Downloads</span>
    </div>
);

const FloatingCredits = () => {
    const credits = Array.from({ length: 4 });
    return (
        <div className="widget-floating-credits" style={{ position: 'relative', width: '115px', height: '44px', background: 'linear-gradient(to right, #fff, #fefce8)', borderRadius: '12px', boxShadow: 'var(--shadow-inset)', border: '1px solid #fed2c7ff', padding: '0 0.75rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', overflow: 'hidden' }}>
            <motion.div animate={{ rotate: [0, 8, -8, 0] }} transition={{ duration: 3, repeat: Infinity }}>
                <Coins size={17} color="#f59e0b" />
            </motion.div>
            <div style={{ textAlign: 'right' }}>
                <span style={{ display: 'block', fontSize: '0.98rem', fontWeight: '1000', color: '#b45309', lineHeight: 1 }}>+50</span>
                <span style={{ fontSize: '0.48rem', fontWeight: '900', color: '#d97706' }}>/ UPLOAD</span>
            </div>
            {credits.map((_, i) => (
                <motion.div
                    key={i}
                    style={{ position: 'absolute', right: '35px', bottom: '-8px', width: '12px', height: '12px', borderRadius: '50%', background: '#f59e0b', color: '#fff', fontSize: '6px', fontWeight: '900', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1 }}
                    animate={{
                        y: [-15, -55],
                        x: [0, (i % 2 === 0 ? 12 : -12)],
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
    <div className="widget-animated-scan" style={{ position: 'relative', width: '125px', height: '44px', background: 'var(--white)', borderRadius: '12px', boxShadow: 'var(--shadow-inset)', border: '1px solid #dcfce7', padding: '0.35rem 0.65rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
        <div style={{ position: 'relative', width: '26px', height: '26px', background: '#f0fdf4', borderRadius: '7px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <ShieldCheck size={15} color="#10b981" />
            <motion.div
                style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '2px', background: '#10b981', zIndex: 2 }}
                animate={{ top: ['0%', '100%', '0%'] }}
                transition={{ duration: 2, repeat: Infinity }}
            />
        </div>
        <div>
            <div style={{ width: '50px', height: '3px', background: '#e2e8f0', borderRadius: '10px', marginBottom: '3px', overflow: 'hidden' }}>
                <motion.div style={{ height: '100%', background: '#10b981', width: '70%', borderRadius: '10px' }} animate={{ width: ['20%', '100%', '20%'] }} transition={{ duration: 3, repeat: Infinity }} />
            </div>
            <span style={{ fontSize: '0.52rem', fontWeight: '900', color: '#059669', opacity: 0.8 }}>SECURITY SCAN</span>
        </div>
    </div>
);

const AnimatedCommunity = () => (
    <div className="widget-animated-community" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        <div style={{ display: 'flex' }}>
            {[student1, student2, student3].map((s, i) => (
                <div key={i} style={{ position: 'relative', marginLeft: i === 0 ? 0 : -12 }}>
                    <div style={{ width: '34px', height: '34px', borderRadius: '50%', border: '2.5px solid var(--white)', background: '#eee', overflow: 'hidden', boxShadow: '0 3px 8px rgba(0,0,0,0.1)' }}>
                        <img src={s} alt={`Student ${i + 1} profile`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} loading="lazy" />
                    </div>
                    {i === 2 && (
                        <div style={{ position: 'absolute', top: 0, right: -2 }}>
                            <div style={{ width: '9px', height: '9px', background: '#10b981', borderRadius: '50%', border: '1.5px solid var(--white)', boxShadow: '0 0 0 2px #a7f3d0' }} />
                        </div>
                    )}
                </div>
            ))}
        </div>
        <div style={{ background: 'rgba(245, 243, 255, 0.4)', backdropFilter: 'blur(8px)', border: '1px solid rgba(139, 92, 246, 0.2)', padding: '0.35rem 0.8rem', borderRadius: '50px', boxShadow: 'inset 2px 2px 6px rgba(139, 92, 246, 0.12), inset -2px -2px 6px rgba(255, 255, 255, 0.9)' }}>
            <span style={{ fontSize: '0.64rem', fontWeight: '800', color: '#6d28d9', letterSpacing: '0.2px' }}>+120 Online</span>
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
        <div className="widget-processing-ai" style={{ position: 'relative', width: '215px', height: '46px', background: 'rgba(255, 255, 255, 0.3)', backdropFilter: 'blur(16px)', borderRadius: '13px', border: '1px solid rgba(255, 255, 255, 0.4)', boxShadow: 'inset 3px 3px 8px rgba(99, 102, 241, 0.12), inset -3px -3px 8px rgba(255, 255, 255, 0.9), 0 6px 20px rgba(99, 102, 241, 0.1)', padding: '0.4rem 0.75rem', display: 'flex', alignItems: 'center', gap: '10px', overflow: 'hidden' }}>
            {/* Core Icon */}
            <div style={{ position: 'relative', width: '28px', height: '28px', minWidth: '28px', background: 'rgba(99, 102, 241, 0.08)', borderRadius: '9px', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid rgba(99, 102, 241, 0.15)', boxShadow: 'inset 2px 2px 4px rgba(99, 102, 241, 0.1), inset -2px -2px 4px rgba(255, 255, 255, 0.7)' }}>
                <div>
                    <Cpu size={15} color="#6366f1" />
                </div>
            </div>

            <div style={{ flex: 1, zIndex: 2 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '1px' }}>
                    <div style={{ width: '5px', height: '5px', borderRadius: '50%', background: '#4f46e5', boxShadow: '0 0 6px rgba(79, 70, 229, 0.6)' }} />
                    <span style={{ fontSize: '0.56rem', fontWeight: '900', color: '#4338ca', letterSpacing: '0.8px' }}>AI ENGINE ACTIVE</span>
                </div>
                <div style={{ position: 'relative', height: '14px' }}>
                    <AnimatePresence mode="wait">
                        <motion.span
                            key={msgIndex}
                            initial={{ opacity: 0, y: 4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            transition={{ duration: 0.25 }}
                            style={{ position: 'absolute', top: 0, left: 0, fontSize: '0.62rem', fontWeight: '700', color: '#475569', whiteSpace: 'nowrap' }}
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
            {/* Dynamic Ambient Backlight (Hidden on mobile) */}
            <div 
                className="feature-ambient-glow"
                style={{
                    position: 'absolute',
                    top: '48%',
                    left: '50%',
                    transform: 'translate(-50%, -50%)',
                    width: '94%',
                    height: '86%',
                    background: features[index].accent,
                    opacity: 0.18,
                    filter: 'blur(55px)',
                    borderRadius: '40px',
                    transition: 'background 0.8s ease, opacity 0.8s ease',
                    pointerEvents: 'none',
                    zIndex: 0
                }}
            />

            <style>{`
                .feature-slider-wrapper {
                    width: 100%;
                    max-width: 580px;
                    margin: 0 auto;
                    position: relative;
                    z-index: 1;
                }
                .feature-slider-inner {
                    position: relative;
                    width: 100%;
                }
                .feature-slider-main {
                    position: relative; 
                    min-height: 195px;
                    border-radius: 22px; 
                    background: #ffffff; 
                    box-shadow: 0 20px 45px -15px rgba(15, 23, 42, 0.08), 0 0 0 1px rgba(0, 0, 0, 0.04), var(--shadow-dark); 
                    border: 1px solid rgba(255, 255, 255, 0.95); 
                    overflow: hidden;
                    display: flex;
                    flex-direction: column;
                }
                .feature-slide {
                    position: absolute;
                    inset: 0;
                    display: flex;
                    flex-direction: column;
                    padding: 0.95rem 1.4rem;
                    cursor: grab;
                }
                .feature-slide-header {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    margin-bottom: 0.45rem;
                    width: 100%;
                }
                .feature-slide-body {
                    display: flex;
                    align-items: center;
                    gap: 1.25rem;
                    flex: 1;
                }
                .feature-image-container {
                    position: relative;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    flex-shrink: 0;
                    width: 82px !important;
                    height: 82px !important;
                    min-width: 82px !important;
                }
                .feature-info {
                    flex: 1;
                    text-align: left;
                }
                .feature-mobile-tag {
                    display: none;
                }
                .feature-nav-btn {
                    position: absolute;
                    top: 50%;
                    transform: translateY(-50%);
                    z-index: 10;
                    width: 28px;
                    height: 28px;
                    border-radius: 50%;
                    background: rgba(255, 255, 255, 0.88);
                    backdrop-filter: blur(8px);
                    border: 1px solid rgba(255, 255, 255, 0.9);
                    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    color: #1e293b;
                    transition: all 0.25s ease;
                }
                .feature-nav-btn:hover {
                    background: #ffffff;
                    transform: translateY(-50%) scale(1.08);
                    box-shadow: 0 6px 16px rgba(0, 0, 0, 0.12);
                }
                .feature-slider-dots {
                    display: flex;
                    justify-content: center;
                    align-items: center;
                    gap: 5px;
                    margin-top: 0.65rem;
                }

                @media (max-width: 768px) {
                    .feature-slider-wrapper {
                        display: none !important;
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
                            {/* Slide Top Header with Category Badge & Counter */}
                            <div className="feature-slide-header">
                                <div style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '5px',
                                    background: 'rgba(255, 255, 255, 0.85)',
                                    backdropFilter: 'blur(8px)',
                                    padding: '2px 9px',
                                    borderRadius: '100px',
                                    border: '1px solid rgba(255, 255, 255, 0.9)',
                                    boxShadow: '0 2px 6px rgba(0, 0, 0, 0.03)'
                                }}>
                                    <span style={{
                                        width: '5px',
                                        height: '5px',
                                        borderRadius: '50%',
                                        background: features[index].accent,
                                        boxShadow: `0 0 8px ${features[index].accent}`
                                    }} />
                                    <span style={{
                                        fontSize: '0.58rem',
                                        fontWeight: '800',
                                        letterSpacing: '0.7px',
                                        color: '#1e293b'
                                    }}>
                                        {features[index].tag}
                                    </span>
                                </div>

                                <span style={{
                                    fontSize: '0.64rem',
                                    fontWeight: '700',
                                    letterSpacing: '1px',
                                    color: 'rgba(30, 41, 59, 0.55)'
                                }}>
                                    0{index + 1} / 0{features.length}
                                </span>
                            </div>

                            {/* Slide Body: 3D Image & Info Column */}
                            <div className="feature-slide-body">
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
                                        initial={{ scale: 0.85, opacity: 0, y: 5 }}
                                        animate={{
                                            scale: imageLoading ? 0.85 : 1,
                                            opacity: imageLoading ? 0 : 1,
                                            y: [0, -5, 0]
                                        }}
                                        transition={{
                                            scale: { duration: 0.5, ease: "easeOut" },
                                            opacity: { duration: 0.4 },
                                            y: { duration: 3.5, repeat: Infinity, ease: "easeInOut" }
                                        }}
                                        onLoad={() => {
                                            setLoadedImages(prev => ({ ...prev, [features[index].image]: true }));
                                            setImageLoading(false);
                                        }}
                                        style={{
                                            width: '100%',
                                            height: '100%',
                                            objectFit: 'contain',
                                            display: 'block',
                                            filter: 'drop-shadow(0 12px 20px rgba(0,0,0,0.1))',
                                            position: 'relative',
                                            zIndex: 2
                                        }}
                                        loading="lazy"
                                    />
                                </div>

                                <div className="feature-info">
                                    {/* Mobile-Only Category Tag */}
                                    <div className="feature-mobile-tag">
                                        <span style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '4px',
                                            fontSize: '0.55rem',
                                            fontWeight: '800',
                                            color: features[index].accent,
                                            letterSpacing: '0.6px',
                                            marginBottom: '2px',
                                            textTransform: 'uppercase'
                                        }}>
                                            <span style={{ width: '4px', height: '4px', borderRadius: '50%', background: features[index].accent }} />
                                            {features[index].tag}
                                        </span>
                                    </div>

                                    <motion.h3 style={{
                                        fontSize: '1.12rem',
                                        fontWeight: '800',
                                        marginBottom: '0.15rem',
                                        color: '#0f172a',
                                        letterSpacing: '-0.3px',
                                        textShadow: '0 2px 10px rgba(0,0,0,0.06)'
                                    }}>
                                        {features[index].title}
                                    </motion.h3>
                                    <motion.p style={{
                                        fontSize: '0.74rem',
                                        color: '#475569',
                                        fontWeight: '500',
                                        lineHeight: '1.35',
                                        display: '-webkit-box',
                                        WebkitLineClamp: 2,
                                        WebkitBoxOrient: 'vertical',
                                        overflow: 'hidden',
                                        marginBottom: '0.45rem',
                                        textShadow: '0 1px 4px rgba(0,0,0,0.04)'
                                    }}>
                                        {features[index].description}
                                    </motion.p>

                                    {renderWidget(features[index].widget)}
                                </div>
                            </div>
                        </motion.div>
                    </AnimatePresence>

                    {/* Navigation Chevrons */}
                    <button 
                        onClick={() => paginate(-1)} 
                        className="feature-nav-btn"
                        style={{ left: '10px', opacity: isHovered ? 1 : 0 }}
                        aria-label="Previous slide"
                    >
                        <ChevronLeft size={14} />
                    </button>
                    <button 
                        onClick={() => paginate(1)} 
                        className="feature-nav-btn"
                        style={{ right: '10px', opacity: isHovered ? 1 : 0 }}
                        aria-label="Next slide"
                    >
                        <ChevronRight size={14} />
                    </button>
                </div>

                {/* Interactive Segmented Dots */}
                <div className="feature-slider-dots">
                    {features.map((_, i) => (
                        <button 
                            key={i} 
                            onClick={() => {
                                setDirection(i > index ? 1 : -1);
                                setIndex(i);
                                resetTimer();
                            }} 
                            aria-label={`Go to slide ${i + 1}`}
                            style={{ 
                                border: 'none',
                                padding: 0,
                                cursor: 'pointer',
                                width: i === index ? '22px' : '6px', 
                                height: '5px', 
                                borderRadius: '10px', 
                                background: i === index ? features[index].accent : '#cbd5e1', 
                                transition: 'all 0.35s cubic-bezier(0.4, 0, 0.2, 1)',
                                boxShadow: i === index ? `0 2px 8px -1px ${features[index].accent}66` : 'none'
                            }} 
                        />
                    ))}
                </div>
            </div>
        </div>
    );
};

export default FeatureSlider;

