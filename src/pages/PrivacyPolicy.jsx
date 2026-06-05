import SEO from '../components/SEO';
import React from 'react';
import { motion } from 'framer-motion';
import { Shield, Lock, Eye, Server, UserCheck, Mail, ArrowLeft, ShieldCheck } from 'lucide-react';
import { useConfig } from '../context/ConfigContext';
import { useNavigate } from 'react-router-dom';
import ReferralBanner from '../components/ReferralBanner';

const PrivacyPolicy = () => {
    
    const { siteName } = useConfig();
    const navigate = useNavigate();
    const lastUpdated = "May 5, 2026";

    const sections = [
        { icon: Eye, title: "Information We Collect", content: "Personal Info: Name, email, profile pic.\nContent: Academic notes & messages.\nUsage: Search queries & views.", color: "#6366f1" },
        { icon: Server, title: "Usage & Purpose", content: "To provide & improve services.\nTo process uploads & sharing.\nTo facilitate user communication.", color: "#f43f5e" },
        { icon: Lock, title: "Data Security", content: "Encryption at rest & in transit.\nRegular security audits.\nRestricted internal access.", color: "#10b981" },
        { icon: Shield, title: "Sharing Policy", content: "No selling to third parties.\nSharing only with your consent.\nLegal compliance disclosure.", color: "#f59e0b" },
        { icon: UserCheck, title: "Your Rights", content: "Update or correct profile info.\nDelete account or uploads.\nManage notification settings.", color: "#8b5cf6" },
        { icon: Mail, title: "Contact Us", content: "support@noteground.in\nVisit our Support page.", color: "#06b6d4" }
    ];

    return (
        <main style={{
            minHeight: '100vh',
            background: '#ffffff',
            padding: '1.5rem 1rem 4rem',
            position: 'relative',
            fontFamily: "var(--font-main)"
        }}>
            <SEO title="Privacy Policy – Your Data & Security" description="Read the Noteground privacy policy. We are committed to protecting your data with encryption, restricted access, and transparent policies. No selling of personal data." />
            {/* Header: Integrated Top Bar */}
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
                        <ArrowLeft size={16} /> BACK
                    </button>

                    <div style={{ textAlign: 'right' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', justifyContent: 'flex-end', marginBottom: '0.5rem' }}>
                            <div style={{
                                width: '32px', height: '32px', borderRadius: '10px',
                                background: 'rgba(99, 102, 241, 0.1)', color: '#6366f1',
                                display: 'flex', alignItems: 'center', justifyContent: 'center'
                            }}>
                                <Lock size={18} />
                            </div>
                            <h1 style={{ fontSize: '1.5rem', fontWeight: '1000', color: 'var(--text-main)', letterSpacing: '-0.5px', margin: 0 }}>
                                Privacy Policy
                            </h1>
                        </div>
                        <p style={{
                            color: 'var(--text-muted)', fontWeight: '600', fontSize: '0.8rem',
                            lineHeight: 1.5, maxWidth: '500px', margin: 0
                        }}>
                            Your data security is our top priority. We are committed to protecting
                            the privacy and integrity of the {siteName} community.
                        </p>
                    </div>
                </div>
            </div>

            {/* Grid Content: 3-Column Layout */}
            <div style={{
                maxWidth: '1100px',
                margin: '0 auto',
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
                gap: '1.5rem'
            }}>
                {sections.map((section, index) => (
                    <motion.div
                        key={index}
                        initial={{ opacity: 0, y: 15 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        transition={{ delay: index * 0.05 }}
                        style={{
                            padding: '2rem',
                            borderRadius: '28px',
                            background: 'linear-gradient(145deg, #ffffff, #fcfdfe)',
                            boxShadow: 'var(--shadow-dark), var(--shadow-light)',
                            border: '1px solid rgba(255,255,255,1)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '1.25rem',
                            position: 'relative',
                            overflow: 'hidden',
                            transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)'
                        }}
                    >
                        {/* Premium Micro-Details */}
                        <div style={{
                            position: 'absolute', top: 0, right: 0, width: '40px', height: '40px',
                            background: `linear-gradient(225deg, ${section.color}15 50%, transparent 50%)`,
                            zIndex: 0
                        }} />

                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', zIndex: 1 }}>
                            <div style={{
                                width: '46px', height: '46px', borderRadius: '14px',
                                background: '#fff', display: 'flex',
                                alignItems: 'center', justifyContent: 'center', color: section.color,
                                boxShadow: 'var(--shadow-dark), var(--shadow-light)',
                                border: '1px solid rgba(0,0,0,0.02)'
                            }}>
                                <section.icon size={22} />
                            </div>

                            <div style={{
                                display: 'flex', alignItems: 'center', gap: '4px',
                                padding: '4px 8px', borderRadius: '8px', background: 'rgba(0,0,0,0.02)',
                                border: '1px solid rgba(0,0,0,0.02)'
                            }}>
                                <ShieldCheck size={10} color={section.color} />
                                <span style={{ fontSize: '0.55rem', fontWeight: '900', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Verified</span>
                            </div>
                        </div>

                        <div style={{ zIndex: 1 }}>
                            <h2 style={{ fontSize: '1.1rem', fontWeight: '1000', color: 'var(--text-main)', marginBottom: '1.25rem', letterSpacing: '-0.3px' }}>
                                {section.title}
                            </h2>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                                {section.content.split('\n').map((line, lIdx) => {
                                    const [label, ...rest] = line.split(':');
                                    return (
                                        <div key={lIdx} style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start' }}>
                                            <div style={{
                                                marginTop: '0.45rem', width: '12px', height: '4px',
                                                borderRadius: '10px',
                                                background: `linear-gradient(90deg, ${section.color}, ${section.color}40)`,
                                                boxShadow: `0 2px 4px ${section.color}30`
                                            }} />
                                            <p style={{
                                                color: 'var(--text-muted)', lineHeight: '1.4', fontSize: '0.8rem',
                                                fontWeight: '700', margin: 0
                                            }}>
                                                <span style={{ color: 'var(--text-main)', fontWeight: '950' }}>{label}:</span>
                                                {rest.join(':')}
                                            </p>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Footer Micro-Detail: Security Indicator */}
                        <div style={{
                            marginTop: 'auto', paddingTop: '1rem',
                            borderTop: '1px solid rgba(0,0,0,0.03)',
                            display: 'flex', alignItems: 'center', gap: '8px', zIndex: 1
                        }}>
                            <div style={{ width: '4px', height: '4px', borderRadius: '50%', background: section.color }}></div>
                            <span style={{ fontSize: '0.65rem', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                                Encrypted & Secure
                            </span>
                        </div>
                    </motion.div>
                ))}
            </div>

            {/* Referral Banner replacement for Trust Footer */}
            <div style={{ marginTop: '4rem' }}>
                <ReferralBanner />
            </div>
        </main>
    );
};

export default PrivacyPolicy;
