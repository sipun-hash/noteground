 import SEO from '../components/SEO';
import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    FileUser, Camera, FileType, Calculator, Calendar,
    Scan, LayoutGrid, Search, ArrowRight, Sparkles,
    Briefcase, Image as ImageIcon, FileText, GraduationCap,
    Clock, Plus, CheckCircle2, CopyPlus, Scissors, ArrowUpDown, FileImage, Combine, Unlock, Lock, Type,
    Wrench, X
} from 'lucide-react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { getPrefetchProps } from '../routes/routeLoaders';

const getPastelStyles = (bg) => {
    const match = bg ? bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/) : null;
    if (match) {
        const [_, rStr, gStr, bStr] = match;
        const r = parseInt(rStr, 10);
        const g = parseInt(gStr, 10);
        const b = parseInt(bStr, 10);
        return {
            pastelBg: `rgba(${r}, ${g}, ${b}, 0.14)`,
            pillBg: `rgba(${r}, ${g}, ${b}, 0.22)`,
            pillColor: `rgb(${Math.floor(r * 0.42)}, ${Math.floor(g * 0.42)}, ${Math.floor(b * 0.42)})`,
            shadowColor: `rgba(${r}, ${g}, ${b}, 0.28)`,
            fadedBtnBg: `rgba(${r}, ${g}, ${b}, 0.16)`,
            fadedBtnBorder: `rgba(${r}, ${g}, ${b}, 0.28)`
        };
    }
    return {
        pastelBg: 'rgba(99, 102, 241, 0.14)',
        pillBg: 'rgba(99, 102, 241, 0.22)',
        pillColor: '#3730a3',
        shadowColor: 'rgba(99, 102, 241, 0.28)',
        fadedBtnBg: 'rgba(99, 102, 241, 0.16)',
        fadedBtnBorder: 'rgba(99, 102, 241, 0.28)'
    };
};

const Workspace = () => {
    
    const [searchParams, setSearchParams] = useSearchParams();
    const categoryParam = searchParams.get('category');
    const [search, setSearch] = useState('');

    useEffect(() => {
        localStorage.setItem('noteground_has_visited_workspace', 'true');
        window.dispatchEvent(new Event('workspace_visited_change'));
    }, []);

    const tools = useMemo(() => [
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
    ], []);

    const categoryList = useMemo(() => {
        const knownConfig = {
            'Document': { label: 'Documents', icon: FileText },
            'Utility': { label: 'Utilities', icon: Wrench },
            'Career': { label: 'Career', icon: Briefcase }
        };

        const uniqueCats = Array.from(new Set(tools.map(t => t.category)));

        const list = [
            { id: 'All', label: 'All Tools', icon: LayoutGrid, count: tools.length }
        ];

        uniqueCats.forEach(cat => {
            const count = tools.filter(t => t.category.toLowerCase() === cat.toLowerCase()).length;
            const config = knownConfig[cat] || { label: cat, icon: Sparkles };
            list.push({
                id: cat,
                label: config.label,
                icon: config.icon,
                count
            });
        });

        return list;
    }, [tools]);

    const selectedCategory = useMemo(() => {
        if (!categoryParam) return 'All';
        const matched = categoryList.find(c => c.id.toLowerCase() === categoryParam.toLowerCase());
        return matched ? matched.id : 'All';
    }, [categoryParam, categoryList]);

    const handleSelectCategory = (catId) => {
        setSearchParams(prev => {
            const next = new URLSearchParams(prev);
            if (catId === 'All') {
                next.delete('category');
            } else {
                next.set('category', catId.toLowerCase());
            }
            return next;
        }, { replace: true });
    };

    const handleResetAllFilters = () => {
        setSearch('');
        setSearchParams(prev => {
            const next = new URLSearchParams(prev);
            next.delete('category');
            return next;
        }, { replace: true });
    };

    const filteredTools = useMemo(() => {
        const query = search.trim().toLowerCase();
        return tools.filter(t => {
            const matchesCat = selectedCategory === 'All' ||
                t.category.toLowerCase() === selectedCategory.toLowerCase();

            if (!matchesCat) return false;
            if (!query) return true;

            const inTitle = t.title.toLowerCase().includes(query);
            const inDesc = t.description?.toLowerCase().includes(query);
            const inCat = t.category?.toLowerCase().includes(query);
            const inFeatures = t.features?.some(f => f.toLowerCase().includes(query));

            return inTitle || inDesc || inCat || inFeatures;
        });
    }, [tools, selectedCategory, search]);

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

            {/* ── Filter & Search Toolbar ── */}
            <div className="workspace-toolbar" style={{ marginBottom: '2rem' }}>
                {/* Search Bar with Clear Button */}
                <div className="workspace-search-container">
                    <div className="premium-border-wrapper workspace-search-box">
                        <Search size={18} color="var(--text-muted)" className="workspace-search-icon" />
                        <input
                            type="text"
                            placeholder="Search tools or categories..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="soft-input workspace-search-input"
                        />
                        {search && (
                            <button
                                type="button"
                                onClick={() => setSearch('')}
                                className="workspace-clear-btn"
                                aria-label="Clear search"
                                title="Clear search"
                            >
                                <X size={14} />
                            </button>
                        )}
                    </div>
                </div>

                {/* Category Filter Pills & Results Info */}
                <div className="workspace-filter-row">
                    <div className="workspace-category-scroll" role="tablist" aria-label="Tool Categories">
                        {categoryList.map((cat) => {
                            const isActive = selectedCategory.toLowerCase() === cat.id.toLowerCase();
                            const IconComponent = cat.icon;
                            return (
                                <button
                                    key={cat.id}
                                    type="button"
                                    role="tab"
                                    aria-selected={isActive}
                                    onClick={() => handleSelectCategory(cat.id)}
                                    className={`workspace-cat-pill ${isActive ? 'is-active' : ''}`}
                                >
                                    <IconComponent size={15} className="cat-pill-icon" />
                                    <span className="cat-pill-label">{cat.label}</span>
                                    <span className="cat-pill-badge">{cat.count}</span>
                                </button>
                            );
                        })}
                    </div>

                    <div className="workspace-results-info">
                        <span className="workspace-results-count">
                            {filteredTools.length} of {tools.length} {tools.length === 1 ? 'tool' : 'tools'}
                        </span>
                        {(selectedCategory !== 'All' || search.trim()) && (
                            <button
                                type="button"
                                onClick={handleResetAllFilters}
                                className="workspace-reset-link"
                            >
                                Clear filters
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {/* ── Tools Grid ── */}
            <motion.div
                key={selectedCategory}
                variants={containerVariants}
                initial="hidden"
                animate="visible"
                className="workspace-tools-grid"
            >
                {filteredTools.map((tool) => {
                    const isComingSoon = tool.status === 'Coming Soon';
                    const isExternal = !!tool.url;
                    const pastel = getPastelStyles(tool.bg);

                    // Modern card inner content
                    const cardInner = (
                        <>
                            {/* Upper Tinted Hero Container */}
                            <div className="modern-card-hero" style={{ background: pastel.pastelBg }}>
                                {/* Title row with minimal inline icon */}
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '7px', minWidth: 0 }}>
                                        <tool.icon size={15} strokeWidth={2.2} style={{ color: tool.bg, flexShrink: 0 }} />
                                        <h3 className="modern-card-title">{tool.title}</h3>
                                    </div>
                                    {isComingSoon && (
                                        <span className="modern-card-soon-badge">Soon</span>
                                    )}
                                </div>

                                {/* Description */}
                                <p className="modern-card-desc">{tool.description}</p>
                            </div>

                            {/* Clean Minimal Footer: Explore + Dark Squircle Arrow Button */}
                            <div className="modern-card-footer">
                                <span className="modern-card-explore-text">
                                    {isComingSoon ? 'Soon' : 'Explore'}
                                </span>

                                <div className="modern-card-arrow-btn">
                                    <ArrowRight size={14} strokeWidth={2.4} className="modern-card-arrow-icon" />
                                </div>
                            </div>
                        </>
                    );

                    const sharedMotionProps = {
                        variants: itemVariants,
                        className: `soft-card ${isComingSoon ? 'is-coming-soon' : ''}`,
                        style: {
                            '--brand-color': tool.bg,
                            '--brand-shadow': pastel.shadowColor,
                            '--faded-btn-bg': pastel.fadedBtnBg,
                            '--faded-btn-border': pastel.fadedBtnBorder
                        }
                    };

                    // Coming Soon: not clickable, no href
                    if (isComingSoon) {
                        return (
                            <motion.div key={tool.id} {...sharedMotionProps}>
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

                    // Internal tools: React Router Link with hover/touch chunk prefetching
                    return (
                        <Link
                            key={tool.id}
                            to={`/workspace/${tool.id}`}
                            {...getPrefetchProps(`/workspace/${tool.id}`)}
                            className="soft-card"
                            style={{
                                textDecoration: 'none',
                                color: 'inherit',
                                '--brand-color': tool.bg,
                                '--brand-shadow': pastel.shadowColor,
                                '--faded-btn-bg': pastel.fadedBtnBg,
                                '--faded-btn-border': pastel.fadedBtnBorder
                            }}
                        >
                            {cardInner}
                        </Link>
                    );
                })}
            </motion.div>

            {/* ── Empty State ── */}
            {filteredTools.length === 0 && (
                <div style={{ textAlign: 'center', padding: '4.5rem 1rem' }}>
                    <div style={{
                        width: '64px',
                        height: '64px',
                        borderRadius: '50%',
                        background: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        margin: '0 auto 1.25rem',
                        color: 'var(--text-muted)'
                    }}>
                        <Search size={28} strokeWidth={1.75} style={{ opacity: 0.6 }} />
                    </div>
                    <h3 style={{ fontWeight: '800', fontSize: '1.2rem', marginBottom: '0.4rem' }}>No tools found</h3>
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', maxWidth: '420px', margin: '0 auto 1.5rem', lineHeight: '1.5' }}>
                        {search.trim()
                            ? `No tools matching "${search}" in ${selectedCategory === 'All' ? 'the workspace' : selectedCategory}.`
                            : `No tools currently found in ${selectedCategory}.`}
                    </p>
                    <button
                        type="button"
                        onClick={handleResetAllFilters}
                        style={{
                            background: '#1e293b',
                            color: 'white',
                            border: 'none',
                            padding: '0.65rem 1.4rem',
                            borderRadius: '100px',
                            fontWeight: '700',
                            fontSize: '0.85rem',
                            cursor: 'pointer',
                            boxShadow: '0 4px 12px rgba(30, 41, 59, 0.15)',
                            transition: 'all 0.2s ease'
                        }}
                    >
                        Clear all filters
                    </button>
                </div>
            )}



            <style>{`
                /* ── Toolbar & Category Filter Styling ── */
                .workspace-toolbar {
                    display: flex;
                    flex-direction: column;
                    gap: 1.25rem;
                }

                .workspace-search-container {
                    display: flex;
                    align-items: center;
                }

                .workspace-search-box {
                    max-width: 400px;
                    width: 100%;
                    position: relative;
                    display: flex;
                    align-items: center;
                }

                .workspace-search-icon {
                    position: absolute;
                    left: 1.25rem;
                    z-index: 2;
                    pointer-events: none;
                }

                .workspace-search-input {
                    padding-left: 3rem !important;
                    padding-right: 2.5rem !important;
                    font-size: 0.9rem !important;
                    width: 100%;
                }

                .workspace-clear-btn {
                    position: absolute;
                    right: 0.85rem;
                    z-index: 3;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    width: 22px;
                    height: 22px;
                    border-radius: 50%;
                    border: none;
                    background: #f1f5f9;
                    color: var(--text-muted);
                    cursor: pointer;
                    transition: all 0.2s ease;
                }

                .workspace-clear-btn:hover {
                    background: #e2e8f0;
                    color: var(--text-main);
                    transform: scale(1.08);
                }

                .workspace-filter-row {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 1rem;
                    flex-wrap: wrap;
                }

                .workspace-category-scroll {
                    display: flex;
                    align-items: center;
                    gap: 0.6rem;
                    overflow-x: auto;
                    padding: 2px 2px 6px 2px;
                    -webkit-overflow-scrolling: touch;
                    scrollbar-width: none;
                }

                .workspace-category-scroll::-webkit-scrollbar {
                    display: none;
                }

                /* ── Theme Category Pills ── */
                .workspace-cat-pill {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.5rem;
                    padding: 0.48rem 1rem;
                    border-radius: var(--radius-pill, 100px);
                    font-size: 0.82rem;
                    font-weight: 700;
                    font-family: inherit;
                    cursor: pointer;
                    white-space: nowrap;
                    user-select: none;
                    touch-action: manipulation;
                    background: #ffffff;
                    color: var(--text-muted);
                    border: 1px solid #e2e8f0;
                    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.04);
                    transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
                }

                .workspace-cat-pill:hover:not(.is-active) {
                    background: #f8fafc;
                    border-color: #cbd5e1;
                    color: var(--text-main);
                    transform: translateY(-1px);
                    box-shadow: 0 4px 10px rgba(0, 0, 0, 0.06);
                }

                .workspace-cat-pill:active {
                    transform: scale(0.97);
                }

                .workspace-cat-pill.is-active {
                    background: var(--primary);
                    color: #ffffff;
                    border: 1px solid var(--primary);
                    box-shadow: 0 4px 14px rgba(45, 52, 54, 0.2), 0 2px 4px rgba(0, 0, 0, 0.08);
                }

                .workspace-cat-pill.is-active:hover {
                    background: #1e2425;
                    border-color: #1e2425;
                    transform: translateY(-1px);
                    box-shadow: 0 6px 18px rgba(45, 52, 54, 0.26);
                }

                .cat-pill-icon {
                    flex-shrink: 0;
                    transition: transform 0.2s ease;
                }

                .workspace-cat-pill:hover .cat-pill-icon {
                    transform: scale(1.1);
                }

                /* ── Theme Badges ── */
                .cat-pill-badge {
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    min-width: 19px;
                    height: 19px;
                    padding: 0 6px;
                    border-radius: var(--radius-pill, 100px);
                    font-size: 0.68rem;
                    font-weight: 800;
                    line-height: 1;
                    background: #f1f5f9;
                    color: var(--text-muted);
                    transition: all 0.2s ease;
                }

                .workspace-cat-pill:hover:not(.is-active) .cat-pill-badge {
                    background: #e2e8f0;
                    color: var(--text-main);
                }

                .workspace-cat-pill.is-active .cat-pill-badge {
                    background: rgba(255, 255, 255, 0.22);
                    color: #ffffff;
                }

                /* ── Results Info ── */
                .workspace-results-info {
                    display: flex;
                    align-items: center;
                    gap: 0.75rem;
                    font-size: 0.8rem;
                }

                .workspace-results-count {
                    color: var(--text-muted);
                    font-weight: 700;
                    font-size: 0.8rem;
                }

                .workspace-reset-link {
                    display: inline-flex;
                    align-items: center;
                    background: #fef2f2;
                    border: 1px solid #fee2e2;
                    color: #dc2626;
                    padding: 0.25rem 0.75rem;
                    border-radius: var(--radius-pill, 100px);
                    font-size: 0.78rem;
                    font-weight: 750;
                    cursor: pointer;
                    text-decoration: none;
                    transition: all 0.2s ease;
                }

                .workspace-reset-link:hover {
                    background: #fee2e2;
                    color: #b91c1c;
                    transform: translateY(-1px);
                    box-shadow: 0 2px 6px rgba(220, 38, 38, 0.12);
                }

                .workspace-reset-link:active {
                    transform: scale(0.97);
                }

                .workspace-tools-grid {
                    display: grid;
                    grid-template-columns: repeat(auto-fill, minmax(195px, 1fr));
                    gap: 0.95rem;
                }

                .soft-card {
                    padding: 0.85rem;
                    cursor: pointer;
                    display: flex;
                    flex-direction: column;
                    justify-content: space-between;
                    min-height: 228px;
                    position: relative;
                    border-radius: 20px;
                    border: 1px solid rgba(255, 255, 255, 0.9);
                    background: rgba(255, 255, 255, 0.95);
                    backdrop-filter: blur(25px);
                    -webkit-backdrop-filter: blur(25px);
                    box-shadow: 4px 4px 10px rgba(0, 0, 0, 0.1), inset 0 3px 6px rgba(255, 255, 255, 1);
                    transition: transform 0.22s cubic-bezier(0.4, 0, 0.2, 1), box-shadow 0.22s cubic-bezier(0.4, 0, 0.2, 1), border-color 0.22s ease;
                    touch-action: manipulation;
                }

                .soft-card:hover {
                    transform: translateY(-4px);
                    box-shadow: 5px 8px 16px rgba(0, 0, 0, 0.13), 0 6px 16px -4px var(--brand-shadow, rgba(0, 0, 0, 0.1)), inset 0 3px 6px rgba(255, 255, 255, 1);
                    border-color: rgba(255, 255, 255, 1);
                }

                .soft-card:active {
                    transform: translateY(-1px) scale(0.99);
                    box-shadow: 2px 2px 5px rgba(0, 0, 0, 0.12), inset 0 2px 5px rgba(255, 255, 255, 1);
                }

                .soft-card.is-coming-soon {
                    cursor: not-allowed;
                    opacity: 0.7;
                }

                .soft-card.is-coming-soon:hover {
                    transform: none;
                    box-shadow: 4px 4px 10px rgba(0, 0, 0, 0.1), inset 0 3px 6px rgba(255, 255, 255, 1);
                    border-color: rgba(255, 255, 255, 0.9);
                }

                .soft-card.is-coming-soon .modern-card-arrow-btn {
                    background: #f1f5f9;
                    border: 1px solid #e2e8f0;
                    color: #94a3b8;
                    box-shadow: none;
                }

                .modern-card-hero {
                    border-radius: 15px;
                    padding: 1.6rem 1.15rem 1.75rem;
                    display: flex;
                    flex-direction: column;
                    justify-content: space-between;
                    min-height: 138px;
                    gap: 0.85rem;
                    transition: all 0.22s ease;
                    border: none;
                    box-shadow: none;
                }

                .modern-card-title {
                    font-size: 0.92rem;
                    font-weight: 500;
                    color: #0f172a;
                    margin: 0;
                    letter-spacing: -0.15px;
                    line-height: 1.25;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }

                .modern-card-soon-badge {
                    font-size: 0.52rem;
                    font-weight: 700;
                    padding: 2px 6px;
                    border-radius: 50px;
                    text-transform: uppercase;
                    letter-spacing: 0.5px;
                    background: #f1f5f9;
                    color: #94a3b8;
                    border: 1px solid #e2e8f0;
                    flex-shrink: 0;
                }

                .modern-card-desc {
                    font-size: 0.72rem;
                    font-weight: 400;
                    color: #64748b;
                    line-height: 1.48;
                    margin: 0;
                    display: -webkit-box;
                    -webkit-line-clamp: 2;
                    -webkit-box-orient: vertical;
                    overflow: hidden;
                    min-height: 2.15rem;
                }

                .modern-card-footer {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    padding: 0.8rem 0.5rem 0.35rem;
                }

                .modern-card-explore-text {
                    font-size: 0.82rem;
                    font-weight: 550;
                    color: var(--text-main);
                    letter-spacing: -0.1px;
                }

                .modern-card-arrow-btn {
                    width: 32px;
                    height: 32px;
                    border-radius: 9px;
                    background: var(--faded-btn-bg, rgba(99, 101, 241, 0.16));
                    border: 1px solid var(--faded-btn-border, rgba(99, 102, 241, 0.28));
                    color: var(--brand-color);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    box-shadow: none;
                }

                .modern-card-arrow-icon {
                    display: block;
                }

                @media (max-width: 640px) {
                    .workspace-toolbar {
                        gap: 0.85rem;
                        margin-bottom: 1.35rem !important;
                    }
                    .workspace-search-box {
                        max-width: 100%;
                    }
                    .workspace-filter-row {
                        flex-direction: column;
                        align-items: flex-start;
                        gap: 0.6rem;
                    }
                    .workspace-category-scroll {
                        width: 100%;
                        padding-bottom: 6px;
                        gap: 0.45rem;
                    }
                    .workspace-cat-pill {
                        padding: 0.42rem 0.85rem;
                        font-size: 0.78rem;
                    }
                    .workspace-results-info {
                        width: 100%;
                        justify-content: space-between;
                    }
                    .workspace-tools-grid {
                        grid-template-columns: repeat(2, 1fr) !important;
                        gap: 0.65rem !important;
                    }
                    .soft-card {
                        padding: 0.65rem !important;
                        min-height: 192px !important;
                        border-radius: 16px !important;
                        box-shadow: 3px 3px 7px rgba(0, 0, 0, 0.09), inset 0 2px 5px rgba(255, 255, 255, 1) !important;
                    }
                    .modern-card-hero {
                        padding: 1.25rem 0.95rem 1.35rem !important;
                        border-radius: 12px !important;
                        min-height: 118px !important;
                        gap: 0.55rem !important;
                    }
                    .modern-card-title {
                        font-size: 0.8rem !important;
                        font-weight: 500 !important;
                    }
                    .modern-card-desc {
                        font-size: 0.66rem !important;
                        min-height: 1.95rem !important;
                        line-height: 1.42 !important;
                    }
                    .modern-card-footer {
                        padding: 0.6rem 0.3rem 0.22rem !important;
                    }
                    .modern-card-explore-text {
                        font-size: 0.76rem !important;
                    }
                    .modern-card-arrow-btn {
                        width: 27px !important;
                        height: 27px !important;
                        border-radius: 7px !important;
                    }
                }
            `}</style>
        </main>
    );
};

export default Workspace;
