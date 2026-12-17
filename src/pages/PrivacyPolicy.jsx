import SEO from '../components/SEO';
import { SITE_SCHEMAS } from '../utils/seoSchemas';
import React from 'react';
import { Shield, Lock, Eye, Server, Mail, ArrowLeft, Trash2, Clock, CheckCircle2 } from 'lucide-react';
import { useConfig } from '../context/ConfigContext';
import { Link, useNavigate } from 'react-router-dom';
import ReferralBanner from '../components/ReferralBanner';

const LAST_UPDATED = 'December 14, 2026';

const SECTIONS = [
    {
        id: 'collect',
        icon: Eye,
        title: '1. Data We Collect',
        subtitle: 'What is sent to our servers vs. what stays on your device.',
        color: '#6366f1',
        rows: [
            {
                label: 'Account & Profile',
                text: 'When you create an account or sign in with Google, we store your name, email address, profile photo URL, optional bio, college, major, credit balance, downloaded note IDs, and notifications.'
            },
            {
                label: 'Uploads & Activity',
                text: 'We store PDF note titles, subjects, descriptions, page-anchored Q&A comments, bounty requests, support messages, safety reports, appeals, 2-person chat messages, and search queries (3+ characters).'
            },
            {
                label: 'Local-Only Tools',
                text: 'Browser PDF tools (Merge, Split, Compress, Watermark, Protect, Unlock, Viewer, Scanner) process files locally on your device without uploading them. Offline pinned PDFs (IndexedDB) and form drafts (localStorage) also remain on your device.'
            }
        ]
    },
    {
        id: 'storage',
        icon: Server,
        title: '2. Storage & Security',
        subtitle: 'Where information is hosted and how access is restricted.',
        color: '#10b981',
        rows: [
            {
                label: 'Cloud Infrastructure',
                text: 'Account records, note metadata, Q&A threads, bounties, and chat messages are stored in Google Cloud Firestore and managed via Firebase Authentication. Uploaded note PDFs and avatar images are stored and delivered through Cloudinary.'
            },
            {
                label: 'Transport & Access',
                text: 'All pages and API calls use HTTPS encryption with HTTP security protections. Server-side access rules limit profile updates, credit changes, bounty transactions, and private chat rooms to authorized participants.'
            },
            {
                label: 'Public Visibility',
                text: 'Published study notes, subject tags, contributor display names, and page Q&A doubts are publicly visible to help students study. Please do not upload sensitive personal or confidential files.'
            }
        ]
    },
    {
        id: 'retention',
        icon: Clock,
        title: '3. Data Retention',
        subtitle: 'How long different categories of data remain stored.',
        color: '#f59e0b',
        rows: [
            {
                label: 'Active Accounts & Notes',
                text: 'Profile information, credits, download history, chat transcripts, and uploaded PDFs are retained for as long as your account or published note stays active.'
            },
            {
                label: 'Safety & Operational Logs',
                text: 'Content reports, appeals, support inquiries, and search logs are retained as needed for moderation review, abuse prevention, and service troubleshooting.'
            },
            {
                label: 'Browser Cache',
                text: 'Offline pinned PDFs and local Firestore caches remain in your browser until you unpin saved files, sign out, or clear your browser site data.'
            }
        ]
    },
    {
        id: 'deletion',
        icon: Trash2,
        title: '4. Deletion & Your Rights',
        subtitle: 'How to edit your details, remove uploads, or delete your account.',
        color: '#f43f5e',
        rows: [
            {
                label: 'Delete Individual Notes',
                text: 'You can delete any PDF note you uploaded at any time from your Profile page, which removes its public listing and reconciles its upload credits.'
            },
            {
                label: 'Delete Account',
                text: 'Use Profile → Delete Account to permanently delete your Firebase Authentication login and remove your profile record (accounts with an active restriction must contact support for review).'
            },
            {
                label: 'Residual Records',
                text: 'Public Q&A posts, existing two-person chat threads, moderation records, or cached Cloudinary file URLs may persist after account removal. Email support@noteground.in to request manual removal of specific files or logs.'
            }
        ]
    },
    {
        id: 'third-party',
        icon: Shield,
        title: '5. Third-Party Services',
        subtitle: 'External infrastructure providers we use — zero selling to ad brokers.',
        color: '#8b5cf6',
        table: [
            {
                provider: 'Google Firebase (Auth & Google Cloud Firestore)',
                role: 'Authentication & Database',
                detail: 'Handles Email/Google sign-in, account profiles, notes metadata, Q&A, bounties, and chat rooms.'
            },
            {
                provider: 'Cloudinary',
                role: 'Media & PDF Hosting',
                detail: 'Stores and serves uploaded academic PDF documents and user profile avatar images.'
            },
            {
                provider: 'Cloudflare Pages',
                role: 'CDN & Edge Routing',
                detail: 'Delivers static assets, handles canonical redirects, and serves edge security headers.'
            },
            {
                provider: 'Google Fonts',
                role: 'Web Typography',
                detail: 'Serves the Outfit font family used across the site interface.'
            }
        ],
        note: 'We never sell student data to advertisers or third-party data brokers, and only disclose information when required by applicable law.'
    },
    {
        id: 'controls',
        icon: Mail,
        title: '6. Controls & Contact',
        subtitle: 'Manage preferences or reach us directly for privacy requests.',
        color: '#06b6d4',
        rows: [
            {
                label: 'Update Profile',
                text: 'Change your display name, bio, college, major, or avatar anytime under Profile → Edit Profile, and manage UI preferences in Settings.'
            },
            {
                label: 'Privacy Email',
                text: 'Email support@noteground.in for data questions, copyright takedowns, or manual file/record removal.'
            },
            {
                label: 'Support Center',
                text: 'Signed-in members can submit privacy or account inquiries directly through the Support page.'
            }
        ],
        ctaLink: { to: '/support', label: 'Open Support Center' }
    }
];

const QUICK_SUMMARY = [
    { label: 'On-Device PDF Tools', text: 'Files processed locally in browser' },
    { label: 'Cloud Hosting', text: 'Google Firebase & Cloudinary (HTTPS)' },
    { label: 'Self-Service Removal', text: 'Delete uploads or account in Profile' },
    { label: 'No Data Selling', text: 'Zero ad-broker or tracking resale' }
];

const PrivacyPolicy = () => {
    const { siteName } = useConfig();
    const navigate = useNavigate();

    return (
        <main style={{
            minHeight: '100vh',
            width: '100%',
            background: '#ffffff',
            color: '#0f172a',
            fontFamily: 'var(--font-main)'
        }}>
            <SEO
                title="Privacy Policy – Data Collection, Storage & Deletion"
                description="Plain-language Noteground privacy policy explaining data collection, Firebase & Cloudinary storage, retention, account deletion, local-only PDF tools, and third-party services."
                canonicalPath="/privacy"
                structuredData={[
                    ...SITE_SCHEMAS,
                    {
                        '@type': 'WebPage',
                        name: 'Privacy Policy – Data Collection, Storage & Deletion | Noteground',
                        url: 'https://noteground.in/privacy'
                    }
                ]}
            />

            <style>{`
                .pp-topbar {
                    position: sticky;
                    top: 0;
                    z-index: 50;
                    width: 100%;
                    background: rgba(255, 255, 255, 0.9);
                    backdrop-filter: blur(14px);
                    -webkit-backdrop-filter: blur(14px);
                    border-bottom: 1px solid #e2e8f0;
                }
                .pp-topbar-inner,
                .pp-hero-inner,
                .pp-body-inner {
                    width: 100%;
                    max-width: 1280px;
                    margin: 0 auto;
                    padding-left: clamp(1.25rem, 4vw, 3rem);
                    padding-right: clamp(1.25rem, 4vw, 3rem);
                    box-sizing: border-box;
                }
                .pp-topbar-inner {
                    height: 58px;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 1rem;
                }
                .pp-hero {
                    width: 100%;
                    background: linear-gradient(180deg, #f8fafc 0%, #ffffff 100%);
                    border-bottom: 1px solid #e2e8f0;
                    padding: 2.25rem 0 2rem;
                }
                .pp-summary-strip {
                    display: grid;
                    grid-template-columns: repeat(4, minmax(0, 1fr));
                    border-top: 1px solid #e2e8f0;
                    border-bottom: 1px solid #e2e8f0;
                    margin-top: 1.75rem;
                }
                .pp-summary-item {
                    padding: 0.9rem 1rem 0.9rem 0;
                    border-right: 1px solid #e2e8f0;
                    padding-left: 1rem;
                }
                .pp-summary-item:first-child {
                    padding-left: 0;
                }
                .pp-summary-item:last-child {
                    border-right: none;
                }
                .pp-layout {
                    display: grid;
                    grid-template-columns: 240px minmax(0, 1fr);
                    gap: 3rem;
                    padding-top: 2.5rem;
                    padding-bottom: 4rem;
                    align-items: start;
                }
                .pp-sidebar {
                    position: sticky;
                    top: 80px;
                    border-right: 1px solid #e2e8f0;
                    padding-right: 1.25rem;
                }
                .pp-toc-link {
                    display: flex;
                    align-items: center;
                    gap: 0.55rem;
                    padding: 0.5rem 0.6rem;
                    border-radius: 8px;
                    text-decoration: none;
                    font-size: 0.8rem;
                    font-weight: 600;
                    color: #475569;
                    transition: background 0.15s ease, color 0.15s ease;
                }
                .pp-toc-link:hover {
                    background: #f1f5f9;
                    color: #0f172a;
                }
                .pp-mobile-toc {
                    display: none;
                }
                .pp-section {
                    padding: 2rem 0;
                    border-bottom: 1px solid #e2e8f0;
                    scroll-margin-top: 76px;
                }
                .pp-section:first-child {
                    padding-top: 0;
                }
                .pp-section:last-child {
                    border-bottom: none;
                }
                .pp-row {
                    display: grid;
                    grid-template-columns: 200px minmax(0, 1fr);
                    gap: 1.5rem;
                    padding: 0.85rem 0;
                    border-top: 1px solid #f1f5f9;
                    align-items: baseline;
                }
                .pp-row:first-child {
                    border-top: none;
                    padding-top: 0.25rem;
                }
                .pp-table {
                    width: 100%;
                    border-collapse: collapse;
                    margin-top: 0.5rem;
                    font-size: 0.84rem;
                }
                .pp-table th {
                    text-align: left;
                    padding: 0.65rem 0.75rem;
                    font-size: 0.72rem;
                    text-transform: uppercase;
                    letter-spacing: 0.05em;
                    color: #64748b;
                    border-bottom: 1px solid #cbd5e1;
                    background: #f8fafc;
                }
                .pp-table td {
                    padding: 0.8rem 0.75rem;
                    border-bottom: 1px solid #f1f5f9;
                    vertical-align: top;
                    line-height: 1.55;
                    color: #334155;
                }

                @media (max-width: 900px) {
                    .pp-summary-strip {
                        grid-template-columns: repeat(2, minmax(0, 1fr));
                    }
                    .pp-summary-item:nth-child(2n) {
                        border-right: none;
                    }
                    .pp-summary-item:nth-child(3) {
                        padding-left: 0;
                        border-top: 1px solid #e2e8f0;
                    }
                    .pp-summary-item:nth-child(4) {
                        border-top: 1px solid #e2e8f0;
                    }
                    .pp-layout {
                        grid-template-columns: 1fr;
                        gap: 1.25rem;
                        padding-top: 1.25rem;
                    }
                    .pp-sidebar {
                        display: none;
                    }
                    .pp-mobile-toc {
                        display: flex;
                        gap: 0.5rem;
                        overflow-x: auto;
                        padding-bottom: 0.5rem;
                        border-bottom: 1px solid #e2e8f0;
                    }
                    .pp-mobile-pill {
                        white-space: nowrap;
                        padding: 0.4rem 0.75rem;
                        border-radius: 999px;
                        background: #f1f5f9;
                        color: #334155;
                        font-size: 0.74rem;
                        font-weight: 700;
                        text-decoration: none;
                    }
                    .pp-row {
                        grid-template-columns: 1fr;
                        gap: 0.25rem;
                    }
                }
            `}</style>

            {/* Full-Width Top Navigation Bar */}
            <header className="pp-topbar">
                <div className="pp-topbar-inner">
                    <button
                        type="button"
                        onClick={() => navigate(-1)}
                        style={{
                            background: 'none',
                            border: 'none',
                            padding: 0,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.45rem',
                            fontSize: '0.8rem',
                            fontWeight: 700,
                            color: '#475569',
                            cursor: 'pointer'
                        }}
                    >
                        <ArrowLeft size={16} /> Back
                    </button>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <span style={{
                            fontSize: '0.7rem',
                            fontWeight: 700,
                            color: '#475569',
                            background: '#f1f5f9',
                            padding: '0.25rem 0.65rem',
                            borderRadius: '999px'
                        }}>
                            Updated {LAST_UPDATED}
                        </span>
                        <Link
                            to="/support"
                            style={{
                                fontSize: '0.76rem',
                                fontWeight: 700,
                                color: '#4338ca',
                                textDecoration: 'none'
                            }}
                        >
                            Contact Support
                        </Link>
                    </div>
                </div>
            </header>

            {/* Full-Width Hero Section */}
            <section className="pp-hero">
                <div className="pp-hero-inner">
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', color: '#4f46e5', fontSize: '0.76rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.6rem' }}>
                        <Lock size={14} /> Legal &amp; Privacy
                    </div>
                    <h1 style={{ fontSize: 'clamp(1.75rem, 3.2vw, 2.35rem)', fontWeight: 900, letterSpacing: '-0.03em', margin: '0 0 0.6rem', color: '#0f172a' }}>
                        Privacy Policy
                    </h1>
                    <p style={{ maxWidth: '720px', fontSize: '0.96rem', lineHeight: 1.65, color: '#475569', margin: 0, fontWeight: 500 }}>
                        Plain-language explanation of how {siteName} collects, stores, retains, and deletes data — including which PDF workspace tools run entirely inside your browser.
                    </p>

                    <div className="pp-summary-strip">
                        {QUICK_SUMMARY.map((item) => (
                            <div key={item.label} className="pp-summary-item">
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.76rem', fontWeight: 800, color: '#0f172a', marginBottom: '0.2rem' }}>
                                    <CheckCircle2 size={13} color="#10b981" />
                                    {item.label}
                                </div>
                                <div style={{ fontSize: '0.74rem', color: '#64748b', fontWeight: 500 }}>
                                    {item.text}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* Full-Width Two-Column Document Body */}
            <div className="pp-body-inner">
                <div className="pp-layout">
                    {/* Desktop Sticky Outline */}
                    <aside className="pp-sidebar" aria-label="Privacy policy sections">
                        <div style={{ fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#94a3b8', padding: '0 0.6rem 0.5rem' }}>
                            On This Page
                        </div>
                        <nav style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                            {SECTIONS.map((section) => (
                                <a key={section.id} href={`#${section.id}`} className="pp-toc-link">
                                    <section.icon size={14} color={section.color} />
                                    <span>{section.title}</span>
                                </a>
                            ))}
                        </nav>
                    </aside>

                    {/* Mobile Horizontal Jump Links */}
                    <nav className="pp-mobile-toc" aria-label="Privacy sections mobile">
                        {SECTIONS.map((section) => (
                            <a key={section.id} href={`#${section.id}`} className="pp-mobile-pill">
                                {section.title}
                            </a>
                        ))}
                    </nav>

                    {/* Editorial Sections */}
                    <div>
                        {SECTIONS.map((section) => (
                            <section key={section.id} id={section.id} className="pp-section">
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.35rem' }}>
                                    <section.icon size={18} color={section.color} />
                                    <h2 style={{ fontSize: '1.2rem', fontWeight: 850, letterSpacing: '-0.02em', margin: 0, color: '#0f172a' }}>
                                        {section.title}
                                    </h2>
                                </div>
                                <p style={{ fontSize: '0.84rem', color: '#64748b', margin: '0 0 1rem', fontWeight: 500 }}>
                                    {section.subtitle}
                                </p>

                                {section.rows && (
                                    <div>
                                        {section.rows.map((row) => (
                                            <div key={row.label} className="pp-row">
                                                <div style={{ fontSize: '0.82rem', fontWeight: 800, color: '#0f172a' }}>
                                                    {row.label}
                                                </div>
                                                <p style={{ margin: 0, fontSize: '0.85rem', lineHeight: 1.65, color: '#334155', fontWeight: 450 }}>
                                                    {row.text}
                                                </p>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {section.table && (
                                    <>
                                        <div style={{ overflowX: 'auto' }}>
                                            <table className="pp-table">
                                                <thead>
                                                    <tr>
                                                        <th>Service Provider</th>
                                                        <th>Purpose</th>
                                                        <th>Data Handled</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {section.table.map((entry) => (
                                                        <tr key={entry.provider}>
                                                            <td style={{ fontWeight: 700, color: '#0f172a' }}>{entry.provider}</td>
                                                            <td style={{ whiteSpace: 'nowrap', fontWeight: 600, color: '#475569' }}>{entry.role}</td>
                                                            <td>{entry.detail}</td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                        {section.note && (
                                            <p style={{ margin: '0.9rem 0 0', fontSize: '0.82rem', color: '#475569', fontWeight: 600 }}>
                                                {section.note}
                                            </p>
                                        )}
                                    </>
                                )}

                                {section.ctaLink && (
                                    <div style={{ marginTop: '0.85rem' }}>
                                        <Link
                                            to={section.ctaLink.to}
                                            style={{
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                fontSize: '0.82rem',
                                                fontWeight: 700,
                                                color: '#4338ca',
                                                textDecoration: 'underline'
                                            }}
                                        >
                                            {section.ctaLink.label}
                                        </Link>
                                    </div>
                                )}
                            </section>
                        ))}
                    </div>
                </div>
            </div>

            <div style={{ borderTop: '1px solid #e2e8f0', background: '#f8fafc', padding: '2.5rem 1rem' }}>
                <div style={{ maxWidth: '1280px', margin: '0 auto' }}>
                    <ReferralBanner />
                </div>
            </div>
        </main>
    );
};

export default PrivacyPolicy;
