import SEO from '../components/SEO';
import { SITE_SCHEMAS } from '../utils/seoSchemas';
import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
    ShieldCheck, Book, AlertTriangle, Scale, 
    Handshake, CheckCircle2, XCircle, Info,
    ArrowLeft, ScrollText, Flag, LifeBuoy, ChevronRight, ChevronLeft, ChevronDown
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { VERIFICATION_DEFINITION } from '../utils/verificationStatus';

const useIsMobile = (breakpoint = 768) => {
    const [isMobile, setIsMobile] = useState(() => window.innerWidth <= breakpoint);
    useEffect(() => {
        const mq = window.matchMedia(`(max-width: ${breakpoint}px)`);
        const handler = (e) => setIsMobile(e.matches);
        mq.addEventListener('change', handler);
        return () => mq.removeEventListener('change', handler);
    }, [breakpoint]);
    return isMobile;
};

const Guidelines = () => {
    
    const navigate = useNavigate();
    const isMobile = useIsMobile();
    // On mobile, first section open by default; on desktop null (all visible)
    const [openSection, setOpenSection] = useState(0);

    const toggleSection = (idx) => {
        if (!isMobile) return;
        setOpenSection(prev => prev === idx ? null : idx);
    };

    const sections = [
        {
            title: "Content Standards",
            icon: <Book size={16} />,
            color: "var(--primary)",
            items: [
                { type: 'do', text: "High-quality study materials", desc: "Ensure clear scans and legible handwriting." },
                { type: 'do', text: "Accurate meta-data", desc: "Use clear subjects, chapters, and topics." },
                { type: 'dont', text: "No Copyrighted Content", desc: "Only upload notes you created yourself." }
            ]
        },
        {
            title: "Community Conduct",
            icon: <Handshake size={16} />,
            color: "#6366f1",
            items: [
                { type: 'do', text: "Be Respectful", desc: "Collaborate positively with peers." },
                { type: 'dont', text: "No Harassment", desc: "Zero tolerance for hate speech." },
                { type: 'dont', text: "No Spamming", desc: "No repetitive or promotional content." }
            ]
        },
        {
            title: "Safety System",
            icon: <Scale size={16} />,
            color: "#ef4444",
            items: [
                { type: 'info', text: "5-Strike Rule", desc: "Automatic suspension after 5 strikes." },
                { type: 'info', text: "Report Review", desc: "Manual moderation for every report." },
                { type: 'info', text: "Appeal Rights", desc: "Submit a review if restricted." }
            ]
        }
    ];

    const renderItems = (items) => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', flex: 1 }}>
            {items.map((item, i) => (
                <div 
                    key={i} 
                    style={{ 
                        display: 'flex', gap: '0.75rem', padding: '0.85rem', 
                        background: item.type === 'do' ? 'rgba(16, 185, 129, 0.03)' : item.type === 'dont' ? 'rgba(239, 68, 68, 0.03)' : 'rgba(0,0,0,0.015)', 
                        borderRadius: '14px',
                        border: '1px solid rgba(0,0,0,0.03)',
                        transition: 'background 0.2s'
                    }}
                >
                    <div style={{ marginTop: '1px', flexShrink: 0 }}>
                        {item.type === 'do' && <CheckCircle2 size={15} color="#10b981" strokeWidth={2} />}
                        {item.type === 'dont' && <XCircle size={15} color="#ef4444" strokeWidth={2} />}
                        {item.type === 'info' && <Info size={15} color="var(--primary)" strokeWidth={2} />}
                    </div>
                    <div>
                        <h3 style={{ 
                            fontSize: '0.8rem', 
                            fontWeight: '550', 
                            margin: 0,
                            marginBottom: '2px',
                            color: item.type === 'dont' ? '#ef4444' : 'var(--text-main)',
                            letterSpacing: '-0.1px'
                        }}>
                            {item.text}
                        </h3>
                        <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: '400', lineHeight: 1.5, margin: 0 }}>
                            {item.desc}
                        </p>
                    </div>
                </div>
            ))}
        </div>
    );

    return (
        <div style={{ 
            minHeight: '100vh', 
            background: 'var(--bg-main)',
            fontFamily: "'Outfit', sans-serif"
        }}>
            <SEO
                title="Community Guidelines – Content Rules"
                description="Read the Noteground community guidelines: allowed academic materials, conduct standards, copyright rules, and our 5-strike safety system."
                canonicalPath="/guidelines"
                structuredData={[
                    ...SITE_SCHEMAS,
                    {
                        '@type': 'WebPage',
                        name: 'Community Guidelines – Content Rules | Noteground',
                        url: 'https://noteground.in/guidelines'
                    }
                ]}
            />
            
            <style>{`
                .guidelines-grid {
                    display: grid;
                    grid-template-columns: repeat(3, 1fr);
                    gap: 1.25rem;
                }
                .guidelines-footer-bar {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                }
                .guidelines-footer-text {
                    display: block;
                }

                @media (max-width: 768px) {
                    .guidelines-grid {
                        grid-template-columns: 1fr;
                        gap: 0.75rem;
                    }
                    .guidelines-footer-bar {
                        flex-direction: column;
                        gap: 1rem;
                        text-align: center;
                    }
                    .guidelines-footer-text {
                        display: flex;
                        flex-direction: column;
                        align-items: center;
                    }
                }
            `}</style>

            {/* Sticky Header */}
            <div style={{ 
                position: 'sticky', 
                top: 0, 
                zIndex: 100, 
                background: 'rgba(255, 255, 255, 0.85)', 
                backdropFilter: 'blur(20px)', 
                WebkitBackdropFilter: 'blur(20px)', 
                borderBottom: '1px solid rgba(0, 0, 0, 0.06)' 
            }}>
                <div style={{ 
                    maxWidth: '1100px', 
                    margin: '0 auto', 
                    padding: '12px 18px', 
                    display: 'flex', 
                    alignItems: 'center', 
                    gap: '10px' 
                }}>
                    <motion.button 
                        whileHover={{ x: -2 }}
                        whileTap={{ scale: 0.9 }}
                        onClick={() => navigate(-1)}
                        style={{ 
                            background: 'none', 
                            border: 'none', 
                            padding: '4px', 
                            cursor: 'pointer', 
                            color: 'var(--text-main)',
                            display: 'flex', 
                            alignItems: 'center', 
                            justifyContent: 'center',
                            flexShrink: 0
                        }}
                        title="Go Back"
                        aria-label="Go Back"
                    >
                        <ChevronLeft size={22} strokeWidth={2.4} />
                    </motion.button>
                    <h1 style={{ fontSize: '1.05rem', fontWeight: '600', margin: 0, color: 'var(--text-main)', letterSpacing: '-0.2px' }}>
                        Community Guidelines
                    </h1>
                </div>
            </div>

            <div style={{ maxWidth: '1100px', margin: '0 auto', padding: '1.5rem 1rem 3rem' }}>

                {/* Intro Hero Section */}
                <motion.div 
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    style={{ 
                        marginBottom: '2rem', 
                        textAlign: 'center',
                        padding: '1rem 1rem 0'
                    }}
                >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', justifyContent: 'center', marginBottom: '0.85rem' }}>
                        <span style={{ 
                            fontSize: '0.64rem', fontWeight: '600', 
                            background: 'linear-gradient(135deg, #ecfdf5, #d1fae5)', color: '#059669', 
                            padding: '5px 14px', borderRadius: '50px', 
                            letterSpacing: '0.5px', textTransform: 'uppercase',
                            border: '1px solid rgba(16, 185, 129, 0.2)',
                            boxShadow: '0 2px 8px rgba(16, 185, 129, 0.1)'
                        }}>Community Standards</span>
                        <span style={{ 
                            fontSize: '0.64rem', fontWeight: '600', 
                            background: 'linear-gradient(135deg, #f8fafc, #f1f5f9)', color: '#64748b', 
                            padding: '5px 14px', borderRadius: '50px',
                            border: '1px solid rgba(0,0,0,0.06)',
                            boxShadow: '0 2px 8px rgba(0,0,0,0.04)'
                        }}>Rev. 2026.05</span>
                    </div>
                    <p style={{ 
                        color: 'var(--text-muted)', fontWeight: '400', fontSize: '0.8rem', 
                        lineHeight: 1.65, maxWidth: '460px', margin: '0 auto'
                    }}>
                        Noteground is built on trust and academic integrity. These guidelines ensure 
                        a safe, productive environment for every student.
                    </p>
                </motion.div>

                {/* Content Grid / Accordion */}
                <div className="guidelines-grid">
                    {sections.map((section, idx) => {
                        const isOpen = !isMobile || openSection === idx;

                        return (
                            <motion.section 
                                key={section.title}
                                initial={{ opacity: 0, y: 15 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: idx * 0.1 }}
                                className="soft-card"
                                style={{ 
                                    padding: isMobile ? '0' : '1.5rem 1.25rem', 
                                    borderRadius: '20px', 
                                    display: 'flex', 
                                    flexDirection: 'column', 
                                    border: '1px solid rgba(0,0,0,0.04)', 
                                    cursor: isMobile ? 'pointer' : 'default',
                                    overflow: 'hidden',
                                    transition: 'box-shadow 0.25s ease'
                                }}
                            >
                                {/* Section Header — tappable on mobile */}
                                <div 
                                    onClick={() => toggleSection(idx)}
                                    style={{ 
                                        display: 'flex', 
                                        alignItems: 'center', 
                                        gap: '0.6rem', 
                                        marginBottom: isMobile ? 0 : '1.25rem',
                                        padding: isMobile ? '1rem 1.1rem' : 0,
                                        color: section.color,
                                        userSelect: 'none'
                                    }}
                                >
                                    <div style={{ display: 'flex' }}>
                                        {section.icon}
                                    </div>
                                    <h2 style={{ fontSize: '0.76rem', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '1.2px', margin: 0, flex: 1 }}>
                                        {section.title}
                                    </h2>
                                    {isMobile && (
                                        <motion.div
                                            animate={{ rotate: isOpen ? 180 : 0 }}
                                            transition={{ duration: 0.25, ease: 'easeInOut' }}
                                            style={{ display: 'flex', color: 'var(--text-muted)' }}
                                        >
                                            <ChevronDown size={16} strokeWidth={2} />
                                        </motion.div>
                                    )}
                                </div>

                                {/* Section Content */}
                                {isMobile ? (
                                    <AnimatePresence initial={false}>
                                        {isOpen && (
                                            <motion.div
                                                initial={{ height: 0, opacity: 0 }}
                                                animate={{ height: 'auto', opacity: 1 }}
                                                exit={{ height: 0, opacity: 0 }}
                                                transition={{ duration: 0.28, ease: [0.4, 0, 0.2, 1] }}
                                                style={{ overflow: 'hidden' }}
                                            >
                                                <div style={{ padding: '0 1.1rem 1.1rem' }}>
                                                    {renderItems(section.items)}
                                                </div>
                                            </motion.div>
                                        )}
                                    </AnimatePresence>
                                ) : (
                                    renderItems(section.items)
                                )}
                            </motion.section>
                        );
                    })}
                </div>

                {/* Clear Verification Definition Card */}
                <motion.section
                    id="verification"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.35 }}
                    className="soft-card"
                    style={{
                        marginTop: '1.5rem',
                        padding: '1.35rem 1.5rem',
                        borderRadius: '20px',
                        border: '1px solid rgba(16, 185, 129, 0.16)',
                        background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.04) 0%, #ffffff 100%)'
                    }}
                >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', marginBottom: '0.65rem', color: '#059669' }}>
                        <ShieldCheck size={17} />
                        <h2 style={{ fontSize: '0.82rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '1px', margin: 0 }}>
                            {VERIFICATION_DEFINITION.title}
                        </h2>
                    </div>
                    <p style={{ fontSize: '0.8rem', color: 'var(--text-main)', lineHeight: 1.6, margin: '0 0 0.85rem', fontWeight: '500' }}>
                        {VERIFICATION_DEFINITION.summary}
                    </p>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '0.85rem' }}>
                        <div style={{ background: 'rgba(16, 185, 129, 0.05)', padding: '0.85rem', borderRadius: '14px', border: '1px solid rgba(16, 185, 129, 0.12)' }}>
                            <div style={{ fontSize: '0.72rem', fontWeight: '700', color: '#047857', marginBottom: '0.4rem' }}>
                                Status: Verified (Moderator Checked)
                            </div>
                            <ul style={{ margin: 0, paddingLeft: '1.1rem', fontSize: '0.73rem', color: 'var(--text-muted)', lineHeight: 1.55 }}>
                                {VERIFICATION_DEFINITION.criteria.map((item) => (
                                    <li key={item}>{item}</li>
                                ))}
                            </ul>
                        </div>
                        <div style={{ background: 'rgba(245, 158, 11, 0.05)', padding: '0.85rem', borderRadius: '14px', border: '1px solid rgba(245, 158, 11, 0.16)' }}>
                            <div style={{ fontSize: '0.72rem', fontWeight: '700', color: '#b45309', marginBottom: '0.4rem' }}>
                                Status: Unreviewed &amp; Limitations
                            </div>
                            <p style={{ margin: '0 0 0.35rem', fontSize: '0.73rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                                Unreviewed notes are newly uploaded community PDFs awaiting moderator review.
                            </p>
                            <p style={{ margin: 0, fontSize: '0.72rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                                <strong style={{ color: 'var(--text-main)' }}>Important:</strong> {VERIFICATION_DEFINITION.disclaimer}
                            </p>
                        </div>
                    </div>
                </motion.section>

                {/* Help Footer */}
                <motion.div 
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.5 }}
                    className="guidelines-footer-bar"
                    style={{ 
                        marginTop: '2rem',
                        padding: '1.1rem 1.5rem', 
                        background: '#fff', 
                        borderRadius: '18px',
                        boxShadow: 'var(--shadow-dark), var(--shadow-light)'
                    }}
                >
                    <div className="guidelines-footer-text" style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                        <div style={{ 
                            width: '34px', height: '34px', borderRadius: '50%', 
                            background: 'rgba(var(--primary-rgb), 0.05)', color: 'var(--primary)',
                            display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                        }}>
                            <LifeBuoy size={18} />
                        </div>
                        <div>
                            <h2 style={{ fontSize: '0.85rem', fontWeight: '600', margin: 0, color: 'var(--text-main)' }}>Need Clarification?</h2>
                            <p style={{ color: 'var(--text-muted)', fontWeight: '400', fontSize: '0.73rem', margin: 0, lineHeight: 1.5 }}>
                                Reach out to our support team if you're unsure about a specific upload.
                            </p>
                        </div>
                    </div>
                    <motion.button 
                        whileHover={{ scale: 1.03 }}
                        whileTap={{ scale: 0.97 }}
                        onClick={() => navigate('/support')}
                        className="btn-pill btn-dark"
                        style={{ padding: '0.6rem 1.5rem', fontSize: '0.73rem', gap: '6px', boxShadow: '0 6px 16px rgba(0,0,0,0.08)', flexShrink: 0 }}
                    >
                        Contact Support <ChevronRight size={13} />
                    </motion.button>
                </motion.div>
            </div>
        </div>
    );
};

export default Guidelines;
