import SEO from '../components/SEO';
import React from 'react';
import { motion } from 'framer-motion';
import { 
    ShieldCheck, Book, AlertTriangle, Scale, 
    Handshake, CheckCircle2, XCircle, Info,
    ArrowLeft, ScrollText, Flag, LifeBuoy, ChevronRight
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const Guidelines = () => {
    
    const navigate = useNavigate();

    const sections = [
        {
            title: "Content Standards",
            icon: <Book size={18} />,
            color: "var(--primary)",
            items: [
                { type: 'do', text: "High-quality study materials", desc: "Ensure clear scans and legible handwriting." },
                { type: 'do', text: "Accurate meta-data", desc: "Use clear subjects, chapters, and topics." },
                { type: 'dont', text: "No Copyrighted Content", desc: "Only upload notes you created yourself." }
            ]
        },
        {
            title: "Community Conduct",
            icon: <Handshake size={18} />,
            color: "#6366f1",
            items: [
                { type: 'do', text: "Be Respectful", desc: "Collaborate positively with peers." },
                { type: 'dont', text: "No Harassment", desc: "Zero tolerance for hate speech." },
                { type: 'dont', text: "No Spamming", desc: "No repetitive or promotional content." }
            ]
        },
        {
            title: "Safety System",
            icon: <Scale size={18} />,
            color: "#ef4444",
            items: [
                { type: 'info', text: "5-Strike Rule", desc: "Automatic suspension after 5 strikes." },
                { type: 'info', text: "Report Review", desc: "Manual moderation for every report." },
                { type: 'info', text: "Appeal Rights", desc: "Submit a review if restricted." }
            ]
        }
    ];

    return (
        <div style={{ 
            minHeight: '100vh', 
            background: 'var(--bg-main)',
            padding: '1.5rem 1rem 4rem'
        }}>
            <SEO title="Community Guidelines – Content Rules" description="Understand the Noteground community guidelines. Learn what academic content is allowed, community conduct standards, and our 5-strike safety system for a trusted platform." />
            {/* Header: More Compact & Integrated */}
            <div style={{ maxWidth: '1100px', margin: '0 auto', marginBottom: '2.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <button 
                        onClick={() => navigate(-1)}
                        style={{ 
                            background: 'none', padding: '0.25rem 0', borderRadius: 0,
                            color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.5rem', 
                            fontWeight: '900', cursor: 'pointer', fontSize: '0.75rem',
                            boxShadow: 'none', border: 'none'
                        }}
                    >
                        <ArrowLeft size={14} /> BACK
                    </button>
                    
                    <div style={{ textAlign: 'right' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', justifyContent: 'flex-end', marginBottom: '0.5rem' }}>
                            <div style={{ 
                                width: '32px', height: '32px', borderRadius: '10px', 
                                background: 'var(--primary)', color: '#fff', 
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                boxShadow: '0 4px 12px rgba(67, 89, 233, 0.3)'
                            }}>
                                <ShieldCheck size={18} />
                            </div>
                            <h1 style={{ fontSize: '1.5rem', fontWeight: '1000', letterSpacing: '-0.5px', margin: 0, color: 'var(--text-main)' }}>
                                Community Guidelines
                            </h1>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', justifyContent: 'flex-end', marginBottom: '0.75rem' }}>
                            <span style={{ fontSize: '0.6rem', fontWeight: '900', background: '#ecfdf5', color: '#10b981', padding: '3px 10px', borderRadius: '50px', letterSpacing: '0.5px' }}>VERIFIED POLICY</span>
                            <span style={{ fontSize: '0.6rem', fontWeight: '900', background: 'rgba(0,0,0,0.03)', color: 'var(--text-muted)', padding: '3px 10px', borderRadius: '50px' }}>REV. 2026.05</span>
                        </div>
                        <p style={{ 
                            color: 'var(--text-muted)', fontWeight: '600', fontSize: '0.8rem', 
                            lineHeight: 1.5, maxWidth: '500px', margin: 0
                        }}>
                            Noteground is built on trust and academic integrity. These guidelines ensure 
                            a safe, productive environment for every student.
                        </p>
                    </div>
                </div>
            </div>

            {/* Content Grid: 3-Column Layout to save vertical space */}
            <div style={{ 
                maxWidth: '1100px', margin: '0 auto', 
                display: 'grid', 
                gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', 
                gap: '1.5rem' 
            }}>
                {sections.map((section, idx) => (
                    <motion.section 
                        key={section.title}
                        initial={{ opacity: 0, y: 15 }}
                        animate={{ opacity: 1, y: 0 }}
                        whileHover={{ y: -6, transition: { duration: 0.2 } }}
                        transition={{ delay: idx * 0.1 }}
                        className="soft-card"
                        style={{ padding: '1.75rem', borderRadius: '32px', display: 'flex', flexDirection: 'column', border: '1px solid rgba(255,255,255,0.4)', cursor: 'default' }}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.5rem', color: section.color }}>
                            <motion.div
                                animate={{ y: [0, -2, 0] }}
                                transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut', delay: idx * 0.3 }}
                                style={{ display: 'flex' }}
                            >
                                {section.icon}
                            </motion.div>
                            <h2 style={{ fontSize: '0.85rem', fontWeight: '950', textTransform: 'uppercase', letterSpacing: '2px' }}>
                                {section.title}
                            </h2>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', flex: 1 }}>
                            {section.items.map((item, i) => (
                                <motion.div 
                                    key={i} 
                                    whileHover={{ x: 4 }}
                                    style={{ 
                                        display: 'flex', gap: '0.85rem', padding: '1rem', 
                                        background: item.type === 'do' ? 'rgba(16, 185, 129, 0.03)' : item.type === 'dont' ? 'rgba(239, 68, 68, 0.03)' : 'rgba(0,0,0,0.02)', 
                                        borderRadius: '20px',
                                        border: '1px solid rgba(255,255,255,0.6)',
                                        transition: 'background 0.2s'
                                    }}
                                >
                                    <div style={{ marginTop: '0.15rem', flexShrink: 0 }}>
                                        {item.type === 'do' && <CheckCircle2 size={17} color="#10b981" />}
                                        {item.type === 'dont' && <XCircle size={17} color="#ef4444" />}
                                        {item.type === 'info' && <Info size={17} color="var(--primary)" />}
                                    </div>
                                    <div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                                            <h3 style={{ 
                                                fontSize: '0.82rem', 
                                                fontWeight: '900', 
                                                margin: 0,
                                                color: item.type === 'dont' ? '#ef4444' : 'var(--text-main)',
                                                letterSpacing: '-0.2px'
                                            }}>
                                                {item.text}
                                            </h3>
                                        </div>
                                        <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: '600', lineHeight: 1.5, margin: 0, opacity: 0.85 }}>
                                            {item.desc}
                                        </p>
                                    </div>
                                </motion.div>
                            ))}
                        </div>
                    </motion.section>
                ))}
            </div>

            {/* Help Footer: Compact Bar */}
            <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.5 }}
                style={{ 
                    maxWidth: '1100px', margin: '2rem auto 0',
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '1.25rem 2rem', 
                    background: '#fff', 
                    borderRadius: '24px',
                    boxShadow: 'var(--shadow-dark), var(--shadow-light)'
                }}
            >
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <div style={{ 
                        width: '36px', height: '36px', borderRadius: '50%', 
                        background: 'rgba(var(--primary-rgb), 0.05)', color: 'var(--primary)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}>
                        <LifeBuoy size={20} />
                    </div>
                    <div>
                        <h2 style={{ fontSize: '0.9rem', fontWeight: '900', margin: 0 }}>Need Clarification?</h2>
                        <p style={{ color: 'var(--text-muted)', fontWeight: '600', fontSize: '0.75rem', margin: 0 }}>
                            Reach out to our support team if you're unsure about a specific upload.
                        </p>
                    </div>
                </div>
                <motion.button 
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => navigate('/support')}
                    className="btn-pill btn-dark"
                    style={{ padding: '0.65rem 1.75rem', fontSize: '0.75rem', gap: '8px', boxShadow: '0 10px 20px rgba(0,0,0,0.1)' }}
                >
                    CONTACT SUPPORT <ChevronRight size={14} />
                </motion.button>
            </motion.div>
        </div>
    );
};

export default Guidelines;
