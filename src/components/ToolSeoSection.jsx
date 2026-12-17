import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, ArrowRight, ChevronDown } from 'lucide-react';
import { TOOL_SEO_CONTENT } from '../data/toolSeoContent';

const TOOL_LABELS = {
    'pdf-viewer': 'PDF Viewer',
    'pdf-merge': 'Merge PDF',
    'pdf-split': 'Split PDF',
    'pdf-rearrange': 'Rearrange PDF',
    'pdf-to-img': 'PDF to Image',
    'img-to-pdf': 'Image to PDF',
    'scanner': 'Quick Scanner',
    'micro-pdf': 'Pages per Sheet',
    'img-compressor': 'Image Optimizer',
    'pdf-compressor': 'PDF Optimizer',
    'pdf-unlock': 'Unlock PDF',
    'pdf-protect': 'Protect PDF',
    'pdf-watermark': 'PDF Watermark'
};

const ToolSeoSection = ({ toolId, compact = false }) => {
    const info = TOOL_SEO_CONTENT[toolId];
    if (!info) return null;

    return (
        <section
            aria-label={`About ${info.name}`}
            style={{
                width: '100%',
                maxWidth: '680px',
                margin: compact ? '0.85rem auto 0' : '0.9rem auto 0.25rem',
                padding: '0.65rem 0.9rem',
                background: '#f8fafc',
                border: '1px solid rgba(15, 23, 42, 0.07)',
                borderRadius: '14px',
                color: '#334155',
                textAlign: 'left',
                boxSizing: 'border-box'
            }}
        >
            {/* Compact single-row toggle keeps tool upload screens clean while retaining semantic SEO content */}
            <details>
                <summary
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.5rem',
                        flexWrap: 'wrap',
                        cursor: 'pointer',
                        listStyle: 'none'
                    }}
                >
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', minWidth: 0 }}>
                        <ShieldCheck size={14} style={{ color: '#047857', flexShrink: 0 }} />
                        <h2 style={{ margin: 0, fontSize: '0.82rem', fontWeight: 750, color: '#0f172a', letterSpacing: '-0.015em' }}>
                            {info.name}
                        </h2>
                        <span style={{ fontSize: '0.65rem', fontWeight: 700, color: '#047857', background: '#ecfdf5', padding: '0.12rem 0.48rem', borderRadius: '999px', whiteSpace: 'nowrap' }}>
                            100% Client-Side
                        </span>
                    </div>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.72rem', fontWeight: 700, color: '#475569' }}>
                        Guide &amp; FAQs <ChevronDown size={13} />
                    </span>
                </summary>

                <div style={{ paddingTop: '0.7rem', marginTop: '0.55rem', borderTop: '1px solid rgba(15, 23, 42, 0.06)' }}>
                    <p style={{ margin: '0 0 0.65rem', fontSize: '0.78rem', lineHeight: 1.5, color: '#475569' }}>
                        {info.summary}
                    </p>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.65rem', marginBottom: '0.65rem' }}>
                        <div style={{ background: '#ffffff', borderRadius: '10px', padding: '0.65rem 0.8rem', border: '1px solid rgba(15, 23, 42, 0.05)' }}>
                            <h3 style={{ margin: '0 0 0.3rem', fontSize: '0.72rem', fontWeight: 800, color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                                Key Features
                            </h3>
                            <ul style={{ margin: 0, paddingLeft: '1rem', display: 'grid', gap: '0.25rem', fontSize: '0.74rem', lineHeight: 1.45, color: '#475569' }}>
                                {info.features.map((feat, i) => (
                                    <li key={i}>{feat}</li>
                                ))}
                            </ul>
                        </div>

                        <div style={{ background: '#ffffff', borderRadius: '10px', padding: '0.65rem 0.8rem', border: '1px solid rgba(15, 23, 42, 0.05)' }}>
                            <h3 style={{ margin: '0 0 0.3rem', fontSize: '0.72rem', fontWeight: 800, color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                                How It Works
                            </h3>
                            <ol style={{ margin: 0, paddingLeft: '1rem', display: 'grid', gap: '0.25rem', fontSize: '0.74rem', lineHeight: 1.45, color: '#475569' }}>
                                {info.steps.map((step, i) => (
                                    <li key={i}>{step}</li>
                                ))}
                            </ol>
                        </div>
                    </div>

                    {info.faqs?.length > 0 && (
                        <div style={{ display: 'grid', gap: '0.35rem' }}>
                            <h3 style={{ margin: '0 0 0.08rem', fontSize: '0.72rem', fontWeight: 800, color: '#0f172a', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                                Frequently Asked Questions
                            </h3>
                            {info.faqs.map((faq, i) => (
                                <details key={i} style={{ background: '#ffffff', borderRadius: '8px', padding: '0.42rem 0.65rem', border: '1px solid rgba(15, 23, 42, 0.05)' }}>
                                    <summary style={{ fontSize: '0.74rem', fontWeight: 700, color: '#0f172a', cursor: 'pointer' }}>
                                        {faq.q}
                                    </summary>
                                    <p style={{ margin: '0.32rem 0 0.05rem', fontSize: '0.73rem', lineHeight: 1.5, color: '#475569' }}>
                                        {faq.a}
                                    </p>
                                </details>
                            ))}
                        </div>
                    )}
                </div>
            </details>

            <nav aria-label="Related PDF Tools" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.35rem', marginTop: '0.5rem', paddingTop: '0.48rem', borderTop: '1px solid rgba(15, 23, 42, 0.06)' }}>
                <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#64748b' }}>More:</span>
                {info.related.map((relId) => (
                    <Link
                        key={relId}
                        to={`/workspace/${relId}`}
                        style={{
                            fontSize: '0.68rem',
                            fontWeight: 700,
                            color: '#4338ca',
                            background: '#eef2ff',
                            padding: '0.16rem 0.52rem',
                            borderRadius: '999px',
                            textDecoration: 'none'
                        }}
                    >
                        {TOOL_LABELS[relId] || relId}
                    </Link>
                ))}
                <Link
                    to="/workspace"
                    style={{
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        color: '#0f172a',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.2rem',
                        marginLeft: 'auto',
                        textDecoration: 'none'
                    }}
                >
                    All Tools <ArrowRight size={11} />
                </Link>
            </nav>
        </section>
    );
};

export default ToolSeoSection;
