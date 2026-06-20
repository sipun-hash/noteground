import SEO from '../components/SEO';
import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    FileUser, Camera, FileType, Calculator, Calendar,
    Scan, LayoutGrid, Search, ArrowRight, Sparkles,
    Briefcase, Image as ImageIcon, FileText, GraduationCap,
    Clock, Plus, CheckCircle2, CopyPlus, Scissors, ArrowUpDown, FileImage, Combine, Unlock, Lock, Type
} from 'lucide-react';
import { useNavigate, Link } from 'react-router-dom';

const Workspace = () => {
    
    const navigate = useNavigate();
    const [search, setSearch] = useState('');

    React.useEffect(() => {
        localStorage.setItem('noteground_has_visited_workspace', 'true');
        window.dispatchEvent(new Event('workspace_visited_change'));
    }, []);

    const tools = [
        {
            id: 'resume',
            title: 'Resume Builder',
            description: 'Craft professional, ATS-friendly resumes with modern templates.',
            icon: FileUser,
            color: '#ffffffff',
            bg: 'rgba(99, 101, 241, 1)',
            category: 'Career',
            status: 'Free',
            url: 'https://i-love-resume.netlify.app/',
            features: ['ATS-optimized', 'Premium themes']
        },
        {
            id: 'passphoto',
            title: 'Passphoto Gen',
            description: 'Generate perfectly sized passport photos for IDs and applications.',
            icon: Camera,
            color: '#ffffffff',
            bg: 'rgba(16, 185, 129, 1)',
            category: 'Utility',
            status: 'Free',
            url: 'https://passport-photo-maker.noteground.in/',
            features: ['Auto alignment', 'Instant sizing']
        },
        {
            id: 'pdf-merge',
            title: 'Merge PDF',
            description: 'Combine multiple PDF files into one single document.',
            icon: Combine,
            color: '#ffffffff',
            bg: 'rgba(239, 68, 68, 1)',
            category: 'Document',
            status: 'Free',
            features: ['Zero limits', 'Fast combine']
        },
        {
            id: 'pdf-split',
            title: 'Split PDF',
            description: 'Extract specific pages or split your PDF into separate files.',
            icon: Scissors,
            color: '#ffffffff',
            bg: 'rgba(249, 116, 22, 1)',
            category: 'Document',
            status: 'Free',
            features: ['ZIP extract', 'Custom ranges']
        },
        {
            id: 'pdf-rearrange',
            title: 'Rearrange PDF',
            description: 'Drag and drop to reorder pages in your PDF document.',
            icon: ArrowUpDown,
            color: '#ffffffff',
            bg: 'rgba(236, 72, 154, 1)',
            category: 'Document',
            status: 'Free',
            features: ['Visual sort', 'Page rotation']
        },
        {
            id: 'pdf-to-img',
            title: 'PDF to Image',
            description: 'Convert your PDF pages into high-quality JPEG/PNG images.',
            icon: ImageIcon,
            color: '#ffffffff',
            bg: 'rgba(138, 92, 246, 1)',
            category: 'Document',
            status: 'Free',
            features: ['High-res PNG', 'Page extraction']
        },
        {
            id: 'img-to-pdf',
            title: 'Image to PDF',
            description: 'Transform your photos and scans into a clean PDF document.',
            icon: FileImage,
            color: '#ffffffff',
            bg: 'rgba(16, 185, 129, 1)',
            category: 'Document',
            status: 'Free',
            features: ['Drag & Sort', 'Adjust margins']
        },
        {
            id: 'scanner',
            title: 'Quick Scanner',
            description: 'Convert physical notes into high-quality digital PDF scans.',
            icon: Scan,
            color: '#ffffffff',
            bg: 'rgba(6, 181, 212, 1)',
            category: 'Utility',
            status: 'Free',
            features: ['Magic enhance', 'Negative filter']
        },
        {
            id: 'micro-pdf',
            title: 'Micro PDF Xerox',
            description: 'Compress multiple pages onto a single sheet with custom N-up grids, zero-margin cropping, and folding guides.',
            icon: LayoutGrid,
            color: '#ffffffff',
            bg: 'rgba(244, 63, 94, 1)',
            category: 'Document',
            status: 'Free',
            features: ['Folding guides', 'N-up layouts']
        },
        {
            id: 'img-compressor',
            title: 'Image Size Optimizer',
            description: 'Customize image file sizes in KB or MB with a professional balance between dimensions, format, and quality.',
            icon: ImageIcon,
            color: '#ffffffff',
            bg: 'rgba(244, 63, 94, 1)',
            category: 'Utility',
            status: 'Free',
            features: ['Iterative fit', 'WebP/PNG/JPG']
        },
        {
            id: 'pdf-compressor',
            title: 'PDF Size Optimizer',
            description: 'Customize PDF file sizes in KB or MB completely client-side with smart layer rescaling, resource compression, and metadata stripping.',
            icon: FileText,
            color: '#ffffffff',
            bg: 'rgba(239, 68, 68, 1)',
            category: 'Document',
            status: 'Free',
            features: ['Layer scale', 'Client-side fit']
        },

        {
            id: 'pdf-unlock',
            title: 'Unlock PDF',
            description: 'Remove password, security, and owner restrictions from protected PDF files client-side.',
            icon: Unlock,
            color: '#ffffffff',
            bg: 'rgba(244, 63, 94, 1)',
            category: 'Document',
            status: 'Free',
            features: ['Instantly Decrypt', 'Batch Unlock']
        },
        {
            id: 'pdf-protect',
            title: 'Protect PDF',
            description: 'Apply user/owner passwords and rights restrictions to PDF documents client-side.',
            icon: Lock,
            color: '#ffffffff',
            bg: 'rgba(99, 102, 241, 1)',
            category: 'Document',
            status: 'Free',
            features: ['AES-256 Lock', 'Restrict Print']
        },
        {
            id: 'pdf-watermark',
            title: 'PDF Watermark',
            description: 'Add visual text/image watermarks and dynamic page numbers to PDFs client-side.',
            icon: Type,
            color: '#ffffffff',
            bg: 'rgba(139, 92, 246, 1)',
            category: 'Document',
            status: 'Free',
            features: ['Text/Image logo', 'Page Numbers']
        }
    ];

    const filteredTools = useMemo(() => {
        return tools.filter(t =>
            t.title.toLowerCase().includes(search.toLowerCase()) ||
            t.category.toLowerCase().includes(search.toLowerCase())
        );
    }, [search]);

    const containerVariants = {
        hidden: { opacity: 0 },
        visible: {
            opacity: 1,
            transition: { staggerChildren: 0.1 }
        }
    };

    const itemVariants = {
        hidden: { y: 20, opacity: 0 },
        visible: { y: 0, opacity: 1 }
    };

    return (
        <main className="container pop-in" style={{ paddingBottom: '6rem', paddingTop: '1.5rem' }}>
            <SEO title="Student Workspace – Free Academic Tools" description="Access free student tools on Noteground: merge, split, compress, watermark PDFs, convert images, build resumes, scan documents, and more — all in one workspace." />
            {/* ── Header ── */}
            <header style={{ marginBottom: '2.5rem' }}>
                <motion.div
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.5rem' }}
                >
                    <div style={{
                        background: 'var(--primary)',
                        color: 'white',
                        padding: '0.5rem',
                        borderRadius: '20px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        boxShadow: '0 4px 12px rgba(0,0,0,0.1)'
                    }}>
                        <LayoutGrid size={20} />
                    </div>
                    <h1 style={{ fontSize: '1.5rem', fontWeight: '900', letterSpacing: '-0.5px' }}>Student Workspace</h1>
                </motion.div>
                <motion.p
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.1 }}
                    style={{ color: 'var(--text-muted)', fontSize: '0.9rem', maxWidth: '500px', lineHeight: '1.5' }}
                >
                    A collection of professional tools designed to enhance your academic and career journey.
                </motion.p>
            </header>

            {/* ── Search Bar ── */}
            <div style={{ marginBottom: '2rem' }}>
                <div className="premium-border-wrapper" style={{ maxWidth: '400px' }}>
                    <Search size={18} color="var(--text-muted)" style={{ position: 'absolute', left: '1.25rem', zIndex: 2 }} />
                    <input
                        type="text"
                        placeholder="Search tools or categories..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="soft-input"
                        style={{ paddingLeft: '3rem', fontSize: '0.9rem' }}
                    />
                </div>
            </div>

            {/* ── Tools Grid ── */}
            <motion.div
                variants={containerVariants}
                initial="hidden"
                animate="visible"
                className="workspace-tools-grid"
            >
                {filteredTools.map((tool) => {
                    const isComingSoon = tool.status === 'Coming Soon';
                    const isExternal = !!tool.url;

                    // Shared card inner content
                    const cardInner = (
                        <>
                            {/* Status Badge */}
                            <div style={{
                                position: 'absolute',
                                top: '0.85rem',
                                right: '0.85rem',
                                fontSize: '0.6rem',
                                fontWeight: '800',
                                padding: '2px 8px',
                                borderRadius: '50px',
                                background: tool.status === 'Coming Soon' ? '#f3f4f6' : tool.status === 'New' ? '#ecfdf5' : 'rgba(0,0,0,0.03)',
                                color: tool.status === 'Coming Soon' ? '#9ca3af' : tool.status === 'New' ? '#10b981' : 'var(--text-muted)',
                                textTransform: 'uppercase',
                                letterSpacing: '0.5px'
                            }}>
                                {tool.status}
                            </div>

                            {/* Icon Box */}
                            <div className="soft-card-icon-box" style={{ background: tool.bg, color: tool.color }}>
                                <tool.icon size={18} />
                            </div>

                            <div>
                                <h3 className="soft-card-title">{tool.title}</h3>
                                <p className="soft-card-desc">{tool.description}</p>

                                {/* Micro-Features */}
                                <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', marginTop: '0.45rem' }}>
                                    {tool.features && tool.features.map((feat, fIdx) => (
                                        <span key={fIdx} className="soft-card-feature-pill">{feat}</span>
                                    ))}
                                </div>
                            </div>

                            <div className="soft-card-footer">
                                <span className="soft-card-category">
                                    <span className="soft-card-category-dot" style={{ background: tool.bg }} />
                                    {tool.category}
                                </span>
                                <div className="soft-card-action" style={{ color: isComingSoon ? '#cbd5e1' : 'var(--text-muted)' }}>
                                    <span style={{ fontSize: '0.7rem', fontWeight: '800' }}>
                                        {isComingSoon ? 'Soon' : 'Open'}
                                    </span>
                                    <ArrowRight size={12} className="soft-card-arrow" />
                                </div>
                            </div>
                        </>
                    );

                    const sharedMotionProps = {
                        variants: itemVariants,
                        whileHover: !isComingSoon ? { y: -4, transition: { duration: 0.2 } } : {},
                        className: 'soft-card',
                        style: { '--brand-color': tool.bg }
                    };

                    // Coming Soon: not clickable, no href
                    if (isComingSoon) {
                        return (
                            <motion.div key={tool.id} {...sharedMotionProps} style={{ ...sharedMotionProps.style, cursor: 'not-allowed', opacity: 0.7 }}>
                                {cardInner}
                            </motion.div>
                        );
                    }

                    // External tools (Resume Builder, Passphoto Gen): real <a> with target=_blank
                    if (isExternal) {
                        return (
                            <motion.a
                                key={tool.id}
                                href={tool.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                {...sharedMotionProps}
                                style={{ ...sharedMotionProps.style, textDecoration: 'none', color: 'inherit' }}
                            >
                                {cardInner}
                            </motion.a>
                        );
                    }

                    // Internal tools: <a href> for crawlability + SPA navigate() to avoid full reload
                    return (
                        <motion.a
                            key={tool.id}
                            href={`/workspace/${tool.id}`}
                            onClick={(e) => { e.preventDefault(); navigate(`/workspace/${tool.id}`); }}
                            {...sharedMotionProps}
                            style={{ ...sharedMotionProps.style, textDecoration: 'none', color: 'inherit' }}
                        >
                            {cardInner}
                        </motion.a>
                    );
                })}
            </motion.div>

            {/* ── Empty State ── */}
            {filteredTools.length === 0 && (
                <div style={{ textAlign: 'center', padding: '4rem 0' }}>
                    <div style={{ color: 'var(--text-muted)', marginBottom: '1rem' }}>
                        <Search size={48} strokeWidth={1} style={{ opacity: 0.3 }} />
                    </div>
                    <h3 style={{ fontWeight: '800' }}>No tools found</h3>
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>Try searching for "PDF" or "Resume".</p>
                </div>
            )}



            <style>{`
                .workspace-tools-grid {
                    display: grid;
                    grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
                    gap: 1.15rem;
                }

                .soft-card {
                    padding: 1.15rem;
                    cursor: pointer;
                    display: flex;
                    flex-direction: column;
                    gap: 0.75rem;
                    position: relative;
                    overflow: hidden;
                    border-radius: 0;
                    border: 1px solid rgba(0, 0, 0, 0.05);
                    background: white;
                    border-top: 3px solid var(--brand-color);
                    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
                }

                .soft-card:hover {
                    transform: translateY(-4px);
                    box-shadow: 0 12px 24px -10px var(--brand-color), 0 8px 16px -12px rgba(0,0,0,0.1);
                    border-color: rgba(0,0,0,0.08);
                }

                .soft-card-icon-box {
                    width: 36px;
                    height: 36px;
                    border-radius: 50%;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    margin-bottom: 0.1rem;
                    transition: all 0.3s ease;
                }

                .soft-card:hover .soft-card-icon-box {
                    transform: scale(1.08);
                    box-shadow: 0 4px 10px rgba(0, 0, 0, 0.08);
                }

                .soft-card-title {
                    font-size: 0.95rem;
                    font-weight: 800;
                    margin-bottom: 0.25rem;
                    color: var(--text-main);
                }

                .soft-card-desc {
                    font-size: 0.74rem;
                    color: var(--text-muted);
                    line-height: 1.4;
                    display: -webkit-box;
                    -webkit-line-clamp: 2;
                    -webkit-box-orient: vertical;
                    overflow: hidden;
                    height: 2.1rem;
                }

                .soft-card-feature-pill {
                    font-size: 0.62rem;
                    font-weight: 700;
                    padding: 2px 6px;
                    border-radius: 4px;
                    background: #f8fafc;
                    color: #64748b;
                    border: 1px solid #e2e8f0;
                }

                .soft-card-footer {
                    margin-top: auto;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    padding-top: 0.75rem;
                    border-top: 1px solid rgba(0, 0, 0, 0.05);
                }

                .soft-card-category {
                    font-size: 0.68rem;
                    font-weight: 800;
                    color: var(--text-muted);
                    text-transform: uppercase;
                    display: flex;
                    align-items: center;
                    gap: 5px;
                }

                .soft-card-category-dot {
                    width: 6px;
                    height: 6px;
                    border-radius: 50%;
                    display: inline-block;
                }

                .soft-card-action {
                    display: flex;
                    align-items: center;
                    gap: 4px;
                    transition: all 0.2s ease;
                }

                .soft-card:hover .soft-card-action {
                    color: var(--brand-color) !important;
                }

                .soft-card-arrow {
                    transition: transform 0.2s ease;
                }

                .soft-card:hover .soft-card-arrow {
                    transform: translateX(3px);
                }

                @media (max-width: 640px) {
                    .workspace-tools-grid {
                        grid-template-columns: repeat(2, 1fr) !important;
                        gap: 0.75rem !important;
                    }
                    .soft-card {
                        padding: 0.85rem !important;
                        border-radius: 0 !important;
                          gap: 0.6rem !important;
                    }
                    .soft-card-icon-box {
                        width: 32px !important;
                        height: 32px !important;
                    }
                    .soft-card-icon-box svg {
                        width: 16px !important;
                        height: 16px !important;
                    }
                    .soft-card-title {
                        font-size: 0.85rem !important;
                        font-weight: 850 !important;
                    }
                    .soft-card-desc {
                        font-size: 0.7rem !important;
                        height: 2rem !important;
                        -webkit-line-clamp: 2 !important;
                    }
                    .soft-card-feature-pill {
                        display: none; /* Hide feature pills on mobile to keep layout compact and balanced */
                    }
                }
            `}</style>
        </main>
    );
};

export default Workspace;
