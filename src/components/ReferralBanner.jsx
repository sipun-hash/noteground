import React from 'react';
import { useConfig } from '../context/ConfigContext';
import { BookOpen, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';

const FOOTER_LINKS = [
    { to: '/search', label: 'Search Notes' },
    { to: '/workspace', label: 'PDF Workspace' },
    { to: '/bounties', label: 'Bounties' },
    { to: '/rank', label: 'Leaderboard' },
    { to: '/guidelines', label: 'Guidelines' },
    { to: '/support', label: 'Support' },
    { to: '/privacy', label: 'Privacy Policy', highlight: true }
];

const ReferralBanner = () => {
    const { siteName } = useConfig();

    return (
        <footer className="site-footer" aria-label="Site Footer">
            <div className="footer-main-container">
                {/* Left Column: Minimal Brand, Stats, Links & Origin */}
                <div className="footer-info-section">
                    <div className="footer-brand-row">
                        <div className="footer-brand-lockup">
                            <BookOpen size={20} strokeWidth={2.2} color="#6d28d9" />
                            <span className="footer-brand-name">{siteName || 'Noteground'}</span>
                        </div>
                        <p className="footer-brand-tagline">
                            Student-shared academic notes and browser PDF tools.
                        </p>
                    </div>

                    <p className="footer-trust-line">
                        <strong>10,000+</strong> students learning together
                    </p>

                    {/* Navigation & Policies - Clean Crawlable Text Links */}
                    <nav className="footer-policies" aria-label="Footer navigation">
                        {FOOTER_LINKS.map((item) => (
                            <Link
                                key={item.to}
                                to={item.to}
                                className={item.highlight ? 'footer-link footer-link-highlight' : 'footer-link'}
                            >
                                {item.label}
                            </Link>
                        ))}
                    </nav>

                    {/* Origin & Trust Metadata */}
                    <div className="footer-meta-row">
                        <span className="footer-meta-item">
                            <span>Made in India</span>
                            <svg
                                width="16"
                                height="11"
                                viewBox="0 0 24 16"
                                aria-hidden="true"
                                style={{ borderRadius: '2px', flexShrink: 0 }}
                            >
                                <rect width="24" height="5.33" fill="#FF9933" />
                                <rect y="5.33" width="24" height="5.34" fill="#FFFFFF" />
                                <rect y="10.67" width="24" height="5.33" fill="#138808" />
                                <circle cx="12" cy="8" r="1.8" fill="none" stroke="#000080" strokeWidth="0.9" />
                            </svg>
                        </span>

                        <span className="footer-meta-sep" aria-hidden="true">·</span>

                        <span className="footer-meta-item is-secure">
                            <ShieldCheck size={13} strokeWidth={2.2} />
                            <span>100% Secure</span>
                        </span>

                        <span className="footer-meta-sep" aria-hidden="true">·</span>

                        <span className="footer-version">v1.2.4</span>
                    </div>
                </div>

                {/* Right Column: Clean Floating Artwork without Box/Container */}
                <div className="footer-visual-section">
                    <img
                        src="/student_motivation.png"
                        alt="Noteground Community"
                        width={290}
                        height={290}
                        decoding="async"
                        className="footer-illustration"
                        loading="lazy"
                    />
                </div>
            </div>

            <style>{`
                .site-footer {
                    width: 100%;
                    margin-top: 0.75rem;
                    padding: 2rem 0 0.75rem;
                    border-top: 1px solid rgba(15, 23, 42, 0.08);
                    font-family: var(--font-main);
                }
                .footer-main-container {
                    max-width: 1180px;
                    margin: 0 auto;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    text-align: center;
                    gap: 1.5rem;
                }
                .footer-info-section {
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    gap: 1rem;
                    min-width: 0;
                }
                .footer-brand-row {
                    display: flex;
                    flex-direction: column;
                    gap: 0.35rem;
                    align-items: center;
                }
                .footer-brand-lockup {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.45rem;
                }
                .footer-brand-name {
                    font-size: 1.32rem;
                    font-weight: 700;
                    letter-spacing: -0.025em;
                    color: #1e1b4b;
                }
                .footer-brand-tagline {
                    margin: 0;
                    font-size: 0.82rem;
                    font-weight: 450;
                    color: #64748b;
                    line-height: 1.5;
                }
                .footer-trust-line {
                    margin: 0;
                    font-size: 0.84rem;
                    font-weight: 450;
                    color: #64748b;
                }
                .footer-trust-line strong {
                    font-size: 0.96rem;
                    font-weight: 700;
                    color: #5b21b6;
                    margin-right: 0.25rem;
                }
                .footer-policies {
                    display: flex;
                    flex-wrap: wrap;
                    justify-content: center;
                    gap: 0.55rem 1.1rem;
                }
                .footer-link {
                    font-size: 0.78rem;
                    font-weight: 500;
                    color: #475569;
                    text-decoration: none;
                    transition: color 0.16s ease;
                }
                .footer-link:hover {
                    color: #6d28d9;
                    text-decoration: underline;
                    text-underline-offset: 4px;
                }
                .footer-link-highlight {
                    color: #6d28d9;
                    font-weight: 600;
                }
                .footer-meta-row {
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    flex-wrap: wrap;
                    gap: 0.55rem;
                    font-size: 0.74rem;
                    font-weight: 500;
                    color: #94a3b8;
                }
                .footer-meta-item {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.4rem;
                    color: #64748b;
                }
                .footer-meta-item.is-secure {
                    color: #059669;
                    font-weight: 600;
                }
                .footer-meta-sep {
                    color: #cbd5e1;
                }
                .footer-version {
                    color: #94a3b8;
                    font-size: 0.72rem;
                }
                .footer-visual-section {
                    width: 100%;
                    max-width: 270px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                }
                .footer-illustration {
                    width: 100%;
                    height: auto;
                    display: block;
                    mix-blend-mode: multiply;
                    opacity: 0.88;
                }

                @media (min-width: 900px) {
                    .footer-main-container {
                        flex-direction: row;
                        justify-content: space-between;
                        align-items: center;
                        text-align: left;
                        gap: 2.5rem;
                    }
                    .footer-info-section {
                        align-items: flex-start;
                        flex: 1;
                    }
                    .footer-brand-row {
                        align-items: flex-start;
                    }
                    .footer-policies {
                        justify-content: flex-start;
                    }
                    .footer-meta-row {
                        justify-content: flex-start;
                    }
                    .footer-visual-section {
                        max-width: 280px;
                        flex-shrink: 0;
                    }
                }

                @media (max-width: 768px) {
                    .site-footer {
                        padding: 1.5rem 0 0.5rem;
                    }
                    .footer-visual-section {
                        max-width: 205px;
                    }
                    .footer-policies {
                        gap: 0.5rem 0.9rem;
                    }
                }
            `}</style>
        </footer>
    );
};

export default ReferralBanner;
