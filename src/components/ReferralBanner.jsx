import React from 'react';
import { motion } from 'framer-motion';
import { useConfig } from '../context/ConfigContext';
import { BookOpen, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';

const ReferralBanner = () => {
    const { siteName } = useConfig();

    return (
        <footer className="site-footer" style={{
            background: '#ffffff',
            fontFamily: "var(--font-main)",
            borderTop: '1px solid #f1f5f9',
            marginTop: '1rem',
            position: 'relative',
            overflow: 'hidden'
        }}>
            {/* Background Decorative Mesh */}
            <div style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                opacity: 0.4,
                zIndex: 0,
                pointerEvents: 'none',
                background: 'radial-gradient(circle at 2px 2px, #f1f5f9 1px, transparent 0)',
                backgroundSize: '24px 24px'
            }} />

            <div className="footer-main-container">
                {/* Left Side: Content */}
                <div className="footer-info-section">
                    {/* Brand Logo with Glow */}
                    <motion.div
                        initial={{ opacity: 0, x: -10 }}
                        whileInView={{ opacity: 1, x: 0 }}
                        viewport={{ once: true }}
                        className="footer-logo-box"
                    >
                        <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.5rem',
                            position: 'relative'
                        }}>
                            <div style={{
                                position: 'absolute',
                                width: '32px',
                                height: '32px',
                                background: 'rgba(0, 186, 242, 0.1)',
                                borderRadius: '50%',
                                filter: 'blur(10px)',
                                left: '-6px'
                            }} />
                            <BookOpen size={22} color="#00BAF2" strokeWidth={3} style={{ position: 'relative' }} />
                            <span style={{
                                fontSize: '1.6rem',
                                fontWeight: '1000',
                                background: 'linear-gradient(135deg, #00BAF2 0%, #2876c0aa 100%)',
                                WebkitBackgroundClip: 'text',
                                WebkitTextFillColor: 'transparent',
                                letterSpacing: '-1.5px',
                                filter: 'drop-shadow(0 4px 12px rgba(0, 186, 242, 0.2))'
                            }}>{siteName}</span>
                        </div>
                    </motion.div>

                    {/* Trusted By - Detailed Typography */}
                    <motion.div
                        initial={{ opacity: 0, scale: 0.98 }}
                        whileInView={{ opacity: 1, scale: 1 }}
                        viewport={{ once: true }}
                        className="footer-trust-section"
                    >
                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                            <p className="trust-label">TRUSTED BY</p>
                            <h2 className="trust-number">10,000 +</h2>
                            <p className="trust-sub">STUDENTS</p>
                        </div>
                    </motion.div>

                    {/* Policies - Professional Links */}
                    <div className="footer-policies">
                        <p>
                            Terms & Conditions • <Link to="/privacy" className="footer-link-highlight">Privacy policy</Link> • Grievance • <span className="footer-link-accent">See all policies</span>
                        </p>
                    </div>

                    {/* Made by & Security Badge */}
                    <div className="footer-origin-row">
                        <div className="footer-origin">
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                MADE BY INDIA
                                <div style={{
                                    width: '20px',
                                    height: '14px',
                                    borderRadius: '3px',
                                    overflow: 'hidden',
                                    boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
                                    display: 'flex'
                                }}>
                                    <img src="https://upload.wikimedia.org/wikipedia/en/4/41/Flag_of_India.svg" alt="India Flag" style={{ width: '100%', height: '100%', objectFit: 'cover' }} loading="lazy" />
                                </div>
                            </div>
                            <p className="version-tag">v1.2.4</p>
                        </div>

                        <div style={{ height: '24px', width: '1px', background: '#f1f5f9' }} className="hide-mobile" />

                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#10b981', fontSize: '0.7rem', fontWeight: '800', letterSpacing: '0.5px' }} className="hide-mobile">
                            <ShieldCheck size={14} /> 100% SECURE
                        </div>
                    </div>
                </div>

                {/* Right Side: Illustration with Depth */}
                <div className="footer-visual-section">
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95 }}
                        whileInView={{ opacity: 1, scale: 1 }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.6 }}
                        style={{ position: 'relative' }}
                    >
                        <div style={{
                            position: 'absolute',
                            top: '50%',
                            left: '50%',
                            transform: 'translate(-50%, -50%)',
                            width: '80%',
                            height: '60%',
                            background: 'radial-gradient(circle, rgba(0, 186, 242, 0.05) 0%, transparent 70%)',
                            filter: 'blur(30px)',
                            zIndex: -1
                        }} />
                        <img
                            src="/student_motivation.png"
                            alt="Noteground Community"
                            className="footer-illustration"
                            style={{
                                opacity: 0.7,
                                filter: 'grayscale(0.1) brightness(1.05)',
                                transform: 'translateZ(0)' // GPU acceleration
                            }}
                            loading="lazy"
                        />
                    </motion.div>
                </div>
            </div>

            <style>{`
                .site-footer {
                    padding: 1.5rem 1.5rem 0.5rem;
                }
                .footer-main-container {
                    max-width: 1100px;
                    margin: 0 auto;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    text-align: center;
                    gap: 1.5rem;
                    position: relative;
                    z-index: 1;
                }
                .footer-info-section {
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    gap: 1.25rem;
                }
                .footer-logo-box {
                    margin-bottom: 0.25rem;
                }
                .footer-trust-section {
                    margin: 0.25rem 0;
                }
                .trust-label {
                    color: #94a3b8;
                    font-size: 0.6rem;
                    font-weight: 800;
                    letter-spacing: 3px;
                    margin-bottom: 0.4rem;
                    text-transform: uppercase;
                }
                .trust-number {
                    font-size: clamp(2.5rem, 8vw, 3.2rem);
                    font-weight: 1000;
                    background-color: #e3e3e3ff;
                    -webkit-background-clip: text;
                    -webkit-text-fill-color: transparent;
                    line-height: 1;
                    letter-spacing: -3px;
                    margin: 0.2rem 0;
                    filter: drop-shadow(0 10px 20px rgba(0,0,0,0.05));
                }
                .trust-sub {
                    color: #94a3b8;
                    font-size: 0.95rem;
                    font-weight: 900;
                    letter-spacing: 5px;
                    margin-top: 0.4rem;
                    text-transform: uppercase;
                }
                .footer-policies p {
                    font-size: 0.7rem;
                    color: #64748b;
                    line-height: 1.5;
                    font-weight: 600;
                }
                .footer-link {
                    color: inherit;
                    text-decoration: none;
                    transition: color 0.2s;
                }
                .footer-link:hover {
                    color: #00BAF2;
                    text-decoration: underline;
                    text-underline-offset: 3px;
                }
                .footer-link-highlight {
                    color: #00BAF2;
                    text-decoration: none;
                    font-weight: 800;
                    transition: all 0.2s;
                    border-bottom: 2px solid rgba(0, 186, 242, 0.2);
                }
                .footer-link-highlight:hover {
                    color: #0084ff;
                    border-bottom-color: #0084ff;
                }
                .footer-link-accent {
                    color: #00BAF2;
                    font-weight: 800;
                    cursor: pointer;
                    transition: opacity 0.2s;
                }
                .footer-link-accent:hover {
                    opacity: 0.8;
                }
                .footer-origin-row {
                    display: flex;
                    align-items: center;
                    gap: 1.5rem;
                }
                .footer-origin {
                    font-size: 0.8rem;
                    font-weight: 800;
                    color: #94a3b8;
                    letter-spacing: 0.5px;
                }
                .version-tag {
                    font-size: 0.65rem;
                    color: #cbd5e1;
                    margin-top: 4px;
                    font-weight: 600;
                    letter-spacing: 1px;
                }
                .footer-visual-section {
                    width: 100%;
                    max-width: 360px;
                    padding-bottom: 0.5rem;
                }
                .footer-illustration {
                    width: 100%;
                    height: auto;
                    display: block;
                    mix-blend-mode: multiply;
                }

                @media (max-width: 768px) {
                    .hide-mobile {
                        display: none !important;
                    }
                    .site-footer {
                        padding-bottom: 2rem !important;
                    }
                    .footer-visual-section {
                        max-width: 260px !important;
                        padding-bottom: 1rem !important;
                        margin-bottom: 0;
                        position: relative;
                        z-index: 10;
                    }
                    .footer-illustration {
                        opacity: 0.6 !important;
                    }
                }

                /* Desktop Adjustments */
                @media (min-width: 960px) {
                    .site-footer {
                        padding-top: 2rem;
                        padding-bottom: 0;
                    }
                    .footer-main-container {
                        flex-direction: row;
                        justify-content: space-between;
                        text-align: left;
                        align-items: center;
                        padding-bottom: 1.5rem;
                        gap: 2rem;
                    }
                    .footer-info-section {
                        align-items: flex-start;
                        flex: 1;
                        gap: 1.5rem;
                    }
                    .footer-visual-section {
                        flex: 0.7;
                        margin-bottom: -1rem; 
                    }
                    .trust-number {
                        font-size: 3.2rem;
                    }
                    .trust-sub {
                        font-size: 1.2rem;
                        letter-spacing: 7px;
                    }
                }
            `}</style>
        </footer>
    );
};

export default ReferralBanner;
