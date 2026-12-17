import React from 'react';

/**
 * Base atomic Skeleton primitive
 */
export const Skeleton = ({
    variant = 'rectangular', // 'text' | 'circular' | 'rectangular' | 'rounded' | 'pill'
    width,
    height,
    style = {},
    className = ''
}) => {
    const getBorderRadius = () => {
        if (variant === 'circular') return '50%';
        if (variant === 'pill') return '50px';
        if (variant === 'rounded') return '12px';
        if (variant === 'text') return '4px';
        return '8px';
    };

    return (
        <div
            className={`skeleton ${className}`}
            style={{
                width: width ?? '100%',
                height: height ?? (variant === 'text' ? '14px' : '100%'),
                borderRadius: getBorderRadius(),
                flexShrink: 0,
                ...style
            }}
        />
    );
};

/**
 * Skeleton that matches NoteCard.jsx geometry with a miniature PDF document sheet & staggered shimmer wave
 */
export const NoteCardSkeleton = ({ compact = false, index = 0 }) => {
    const waveDelay = `${(index % 5) * 75}ms`;
    return (
        <div
            className="note-skeleton-card"
            style={{
                borderRadius: 'var(--radius-card, 20px)',
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
                cursor: 'default',
                minWidth: 0,
                width: '100%',
                boxSizing: 'border-box',
                background: 'linear-gradient(180deg, #ffffff 0%, #fcfcff 100%)',
                border: '1px solid rgba(124, 58, 237, 0.09)',
                boxShadow: '0 10px 26px -16px rgba(15, 23, 42, 0.16), 0 4px 12px -8px rgba(124, 58, 237, 0.12), inset 0 1px 0 #ffffff',
                '--sk-delay': waveDelay
            }}
        >
            {/* Recessed Thumbnail Well matching real NoteCard height & portrait PDF sheet */}
            <div
                style={{
                    height: compact ? '140px' : '176px',
                    margin: compact ? '0.5rem 0.5rem 0' : '0.6rem 0.6rem 0',
                    borderRadius: '14px',
                    flexShrink: 0,
                    padding: '0.55rem',
                    position: 'relative',
                    overflow: 'hidden',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: 'linear-gradient(145deg, #f8fafc 0%, #f3f0ff 100%)',
                    border: '1px solid rgba(124, 58, 237, 0.08)',
                    boxShadow: 'inset 0 3px 8px rgba(124, 58, 237, 0.05), inset 0 -2px 6px rgba(255, 255, 255, 0.85)'
                }}
            >
                {/* Miniature portrait PDF paper cover */}
                <div
                    style={{
                        width: compact ? '82px' : '104px',
                        height: compact ? '108px' : '136px',
                        background: '#ffffff',
                        borderRadius: '6px',
                        padding: compact ? '10px 9px 8px' : '12px 10px 9px',
                        boxShadow: '0 10px 20px -8px rgba(79, 70, 229, 0.18), 0 0 0 1px rgba(15, 23, 42, 0.05)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: compact ? '6px' : '7px',
                        position: 'relative',
                        overflow: 'hidden'
                    }}
                >
                    {/* Subtle corner page-fold hint */}
                    <span
                        aria-hidden="true"
                        style={{
                            position: 'absolute',
                            top: 0,
                            right: 0,
                            width: '12px',
                            height: '12px',
                            background: 'linear-gradient(225deg, #ede9fe 48%, rgba(124, 58, 237, 0.12) 50%, #f8fafc 52%)',
                            borderBottomLeftRadius: '4px'
                        }}
                    />
                    <div
                        className="skeleton"
                        style={{
                            width: '54%',
                            height: compact ? '6px' : '7px',
                            borderRadius: '99px',
                            background: 'linear-gradient(90deg, rgba(124, 58, 237, 0.18) 0%, rgba(99, 102, 241, 0.28) 50%, rgba(124, 58, 237, 0.18) 100%)',
                            backgroundSize: '200% 100%'
                        }}
                    />
                    <div className="skeleton" style={{ width: '90%', height: '4px', borderRadius: '99px' }} />
                    <div className="skeleton" style={{ width: '78%', height: '4px', borderRadius: '99px' }} />
                    <div className="skeleton" style={{ width: '64%', height: '4px', borderRadius: '99px' }} />
                    <div style={{ marginTop: 'auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div className="skeleton" style={{ width: '24px', height: '7px', borderRadius: '3px' }} />
                        <div className="skeleton skeleton-circle" style={{ width: '8px', height: '8px' }} />
                    </div>
                </div>
            </div>

            {/* Content Area matching NoteCard density */}
            <div
                style={{
                    padding: compact ? '0.48rem 0.6rem 0.4rem' : '0.58rem 0.75rem 0.45rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.3rem',
                    flex: 1,
                    minWidth: 0
                }}
            >
                {/* Meta Row: Subject Pill + Badge Dot */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.35rem' }}>
                    <div className="skeleton skeleton-pill" style={{ width: '52px', height: '15px' }} />
                    <div className="skeleton skeleton-circle" style={{ width: '14px', height: '14px' }} />
                </div>

                {/* Title (2 compact lines) */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', marginTop: '2px' }}>
                    <div className="skeleton" style={{ width: '88%', height: '11px', borderRadius: '5px' }} />
                    <div className="skeleton" style={{ width: '58%', height: '10px', borderRadius: '5px' }} />
                </div>
            </div>

            {/* Footer matching NoteCard date/spec + Get pill */}
            <div
                style={{
                    marginTop: 'auto',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '0.4rem',
                    padding: compact ? '0.42rem 0.6rem 0.52rem' : '0.5rem 0.75rem 0.62rem',
                    borderTop: '1px solid rgba(15, 23, 42, 0.05)'
                }}
            >
                <div className="skeleton" style={{ width: '66px', height: '9px', borderRadius: '99px' }} />
                <div className="skeleton skeleton-pill" style={{ width: '44px', height: '21px' }} />
            </div>
        </div>
    );
};

/**
 * Navbar Skeleton
 */
export const NavbarSkeleton = () => (
    <div
        style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            height: '64px',
            background: 'var(--bg-main, #ffffff)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0 1.5rem',
            zIndex: 1000,
            boxShadow: '0 2px 10px rgba(0,0,0,0.03)',
            borderBottom: '1px solid rgba(0,0,0,0.04)'
        }}
    >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div className="skeleton skeleton-circle" style={{ width: '36px', height: '36px' }} />
            <div className="skeleton skeleton-text" style={{ width: '100px', height: '18px' }} />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div className="skeleton skeleton-circle" style={{ width: '32px', height: '32px' }} />
            <div className="skeleton skeleton-circle" style={{ width: '36px', height: '36px' }} />
        </div>
    </div>
);

/**
 * BottomBar Skeleton for Mobile
 */
export const BottomBarSkeleton = () => (
    <div
        style={{
            position: 'fixed',
            bottom: 0,
            left: 0,
            right: 0,
            height: '65px',
            background: 'var(--bg-main, #ffffff)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-around',
            padding: '0 1rem',
            zIndex: 1000,
            borderTop: '1px solid rgba(0,0,0,0.05)',
            boxShadow: '0 -4px 15px rgba(0,0,0,0.03)'
        }}
    >
        {[...Array(5)].map((_, i) => (
            <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
                <div className="skeleton skeleton-circle" style={{ width: '22px', height: '22px' }} />
                <div className="skeleton skeleton-text" style={{ width: '32px', height: '8px' }} />
            </div>
        ))}
    </div>
);

/**
 * Section Header Skeleton matching Browse All Notes + Desktop Filter Pills / Mobile Filter Button
 */
export const HomeFeedSkeletonHeader = () => (
    <div
        className="section-header"
        style={{
            marginBottom: '1.15rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.75rem'
        }}
    >
        <div className="skeleton skeleton-pill" style={{ width: '132px', height: '20px' }} />
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <div className="hide-on-mobile" style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                {[68, 114, 96, 122, 58].map((w, idx) => (
                    <div
                        key={idx}
                        className="skeleton skeleton-pill"
                        style={{ width: `${w}px`, height: '30px', '--sk-delay': `${idx * 65}ms` }}
                    />
                ))}
            </div>
            <div className="show-on-mobile skeleton skeleton-pill" style={{ width: '74px', height: '30px' }} />
        </div>
    </div>
);

/**
 * Full Home Feed Skeleton Grid (Section header + 10 staggered cards filling 2x5 desktop / 5x2 mobile rows)
 */
export const HomeFeedSkeleton = ({ count = 10 }) => (
    <div>
        <HomeFeedSkeletonHeader />
        <div className="notes-grid">
            {[...Array(count)].map((_, i) => (
                <NoteCardSkeleton key={i} compact={true} index={i} />
            ))}
        </div>
    </div>
);

/**
 * Home Page Route Skeleton matching modern Hero split + WorkspacePromo + Notes Feed
 */
export const HomeSkeleton = () => {
    return (
        <div className="container sk-home-wrap" style={{ padding: '0.85rem 1rem 3rem', maxWidth: '1280px', margin: '0 auto' }}>
            <style>{`
                .sk-home-hero {
                    display: grid;
                    grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
                    gap: 1.5rem;
                    align-items: center;
                    margin-bottom: 1.25rem;
                }
                .sk-promo-grid {
                    display: grid;
                    grid-template-columns: repeat(3, minmax(0, 1fr));
                    gap: 0.55rem;
                }
                @media (max-width: 900px) {
                    .sk-home-hero {
                        grid-template-columns: minmax(0, 1fr);
                    }
                    .sk-promo-grid {
                        grid-template-columns: repeat(2, minmax(0, 1fr));
                    }
                }
            `}</style>
            {/* Hero + FeatureSlider 2-column skeleton */}
            <div className="sk-home-hero">
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    <div className="skeleton skeleton-pill" style={{ width: '116px', height: '24px' }} />
                    <div className="skeleton" style={{ width: '78%', height: '30px', borderRadius: '10px' }} />
                    <div className="skeleton" style={{ width: '62%', height: '14px', borderRadius: '8px' }} />
                    <div className="skeleton skeleton-pill" style={{ width: '100%', maxWidth: '480px', height: '46px', marginTop: '0.25rem' }} />
                    <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.2rem' }}>
                        <div className="skeleton skeleton-pill" style={{ width: '132px', height: '34px' }} />
                        <div className="skeleton skeleton-pill" style={{ width: '124px', height: '34px' }} />
                    </div>
                </div>

                <div
                    className="hero-visual"
                    style={{
                        height: '188px',
                        borderRadius: '24px',
                        padding: '1.15rem',
                        background: 'linear-gradient(135deg, #f5f3ff 0%, #ede9fe 100%)',
                        border: '1px solid rgba(124, 58, 237, 0.14)',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between'
                    }}
                >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div className="skeleton skeleton-pill" style={{ width: '110px', height: '22px' }} />
                        <div className="skeleton skeleton-circle" style={{ width: '32px', height: '32px' }} />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        <div className="skeleton" style={{ width: '72%', height: '18px', borderRadius: '8px' }} />
                        <div className="skeleton" style={{ width: '54%', height: '12px', borderRadius: '6px' }} />
                    </div>
                    <div style={{ display: 'flex', gap: '6px' }}>
                        <div className="skeleton skeleton-pill" style={{ width: '24px', height: '6px' }} />
                        <div className="skeleton skeleton-circle" style={{ width: '6px', height: '6px' }} />
                        <div className="skeleton skeleton-circle" style={{ width: '6px', height: '6px' }} />
                    </div>
                </div>
            </div>

            {/* Most Used PDF Tools Quick-Strip Skeleton */}
            <div
                style={{
                    background: 'linear-gradient(135deg, #f5f3ff 0%, #ede9fe 52%, #f3e8ff 100%)',
                    border: '1.5px solid rgba(124, 58, 237, 0.14)',
                    borderRadius: '18px',
                    padding: '0.85rem 0.95rem',
                    marginBottom: '1.35rem'
                }}
            >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem' }}>
                    <div className="skeleton skeleton-pill" style={{ width: '150px', height: '18px' }} />
                    <div className="skeleton skeleton-pill" style={{ width: '88px', height: '26px' }} />
                </div>
                <div className="sk-promo-grid">
                    {[...Array(6)].map((_, idx) => (
                        <div
                            key={idx}
                            style={{
                                height: '38px',
                                borderRadius: '12px',
                                background: '#ffffff',
                                border: '1px solid rgba(124, 58, 237, 0.1)',
                                padding: '0 0.75rem',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.55rem',
                                '--sk-delay': `${idx * 65}ms`
                            }}
                        >
                            <div className="skeleton" style={{ width: '18px', height: '18px', borderRadius: '6px' }} />
                            <div className="skeleton" style={{ width: '65%', height: '11px', borderRadius: '99px' }} />
                        </div>
                    ))}
                </div>
            </div>

            {/* Browse Notes Feed Skeleton */}
            <HomeFeedSkeleton count={10} />
        </div>
    );
};

/**
 * Search Page Skeleton
 */
export const SearchSkeleton = () => {
    return (
        <div className="container" style={{ padding: '1rem 1rem 5rem', maxWidth: '1280px', margin: '0 auto' }}>
            {/* Search Input Box */}
            <div
                style={{
                    height: '56px',
                    borderRadius: '50px',
                    background: 'var(--bg-main)',
                    boxShadow: 'var(--shadow-inset)',
                    padding: '0.75rem 1.5rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '1rem',
                    marginBottom: '1.5rem'
                }}
            >
                <div className="skeleton skeleton-circle" style={{ width: '24px', height: '24px' }} />
                <div className="skeleton skeleton-text" style={{ width: '220px', height: '16px' }} />
            </div>

            {/* Filters Row */}
            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem', overflowX: 'hidden' }}>
                {[75, 85, 90, 65, 110].map((w, i) => (
                    <div key={i} className="skeleton skeleton-pill" style={{ width: `${w}px`, height: '32px', flexShrink: 0 }} />
                ))}
            </div>

            {/* Results count skeleton */}
            <div style={{ marginBottom: '1rem' }}>
                <div className="skeleton skeleton-text" style={{ width: '140px', height: '14px' }} />
            </div>

            {/* Notes Grid */}
            <div className="notes-grid">
                {[...Array(6)].map((_, i) => (
                    <NoteCardSkeleton key={i} compact={true} />
                ))}
            </div>
        </div>
    );
};

/**
 * Sleek elevated PDF Document Preview Skeleton used both on NoteDetails initial load and page switching
 */
export const NotePreviewSheetSkeleton = ({ page = 1, isLandscape = false, sharp = false, fullscreen = false }) => (
    <div
        className={`nd-preview-sheet-skeleton${sharp && !fullscreen ? ' is-sharp' : ''}`}
        style={{
            width: fullscreen ? (isLandscape ? 'min(90vw, 960px)' : 'min(88vw, 560px)') : '100%',
            maxWidth: fullscreen ? undefined : (isLandscape ? '100%' : '420px'),
            maxHeight: fullscreen ? '85vh' : undefined,
            aspectRatio: isLandscape ? '1.4/1' : '1/1.414',
            margin: '0 auto',
            borderRadius: sharp ? 0 : '16px',
            padding: 'clamp(1.1rem, 2.5vw, 1.75rem)',
            background: fullscreen
                ? 'linear-gradient(180deg, rgba(30, 41, 59, 0.96) 0%, rgba(15, 23, 42, 0.98) 100%)'
                : 'linear-gradient(180deg, #ffffff 0%, #f8faff 100%)',
            border: fullscreen
                ? '1px solid rgba(255, 255, 255, 0.14)'
                : sharp
                    ? '1px solid rgba(99, 102, 241, 0.2)'
                    : '1px solid rgba(15, 23, 42, 0.08)',
            boxShadow: fullscreen
                ? '0 26px 60px rgba(0, 0, 0, 0.55)'
                : '0 12px 28px -12px rgba(15, 23, 42, 0.14), inset 0 1px 0 #ffffff',
            position: 'relative',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.85rem'
        }}
    >
        {/* Subtle top-right page corner fold */}
        <span
            aria-hidden="true"
            style={{
                position: 'absolute',
                top: 0,
                right: 0,
                width: '28px',
                height: '28px',
                background: fullscreen
                    ? 'linear-gradient(225deg, rgba(99, 102, 241, 0.25) 48%, rgba(255, 255, 255, 0.08) 50%, rgba(15, 23, 42, 0.6) 52%)'
                    : 'linear-gradient(225deg, #ede9fe 48%, rgba(124, 58, 237, 0.12) 50%, #f8fafc 52%)',
                borderBottomLeftRadius: '8px'
            }}
        />

        {/* Document top header bars */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', paddingRight: '1.5rem' }}>
            <div className="skeleton skeleton-pill" style={{ width: '34%', height: '12px' }} />
            <div className="skeleton" style={{ width: '78%', height: '18px', borderRadius: '6px' }} />
            <div className="skeleton" style={{ width: '54%', height: '11px', borderRadius: '5px' }} />
        </div>

        {/* Paragraph lines */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '0.25rem' }}>
            <div className="skeleton" style={{ width: '100%', height: '8px', borderRadius: '99px' }} />
            <div className="skeleton" style={{ width: '94%', height: '8px', borderRadius: '99px', '--sk-delay': '60ms' }} />
            <div className="skeleton" style={{ width: '86%', height: '8px', borderRadius: '99px', '--sk-delay': '120ms' }} />
        </div>

        {/* Diagram / figure box */}
        <div
            style={{
                flex: 1,
                minHeight: '90px',
                borderRadius: '12px',
                background: fullscreen
                    ? 'linear-gradient(145deg, rgba(255, 255, 255, 0.05) 0%, rgba(99, 102, 241, 0.08) 100%)'
                    : 'linear-gradient(145deg, #f8fafc 0%, #f3f0ff 100%)',
                border: fullscreen ? '1px solid rgba(255, 255, 255, 0.08)' : '1px solid rgba(124, 58, 237, 0.08)',
                padding: '0.85rem',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between'
            }}
        >
            <div className="skeleton" style={{ width: '40%', height: '9px', borderRadius: '99px' }} />
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: '8px', height: '48%' }}>
                <div className="skeleton" style={{ flex: 1, height: '55%', borderRadius: '6px' }} />
                <div className="skeleton" style={{ flex: 1, height: '88%', borderRadius: '6px', '--sk-delay': '70ms' }} />
                <div className="skeleton" style={{ flex: 1, height: '70%', borderRadius: '6px', '--sk-delay': '140ms' }} />
            </div>
        </div>

        {/* Lower lines */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div className="skeleton" style={{ width: '96%', height: '8px', borderRadius: '99px' }} />
            <div className="skeleton" style={{ width: '74%', height: '8px', borderRadius: '99px', '--sk-delay': '80ms' }} />
        </div>

        {/* Floating Page Loading Pill */}
        <div
            style={{
                marginTop: 'auto',
                alignSelf: 'center',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                padding: '0.32rem 0.78rem',
                borderRadius: '999px',
                background: fullscreen ? 'rgba(15, 23, 42, 0.88)' : 'rgba(255, 255, 255, 0.92)',
                border: fullscreen ? '1px solid rgba(165, 180, 252, 0.25)' : '1px solid rgba(99, 102, 241, 0.18)',
                boxShadow: '0 6px 16px -8px rgba(79, 70, 229, 0.25)',
                color: fullscreen ? '#c7d2fe' : '#4f46e5',
                fontSize: '0.7rem',
                fontWeight: '600'
            }}
        >
            <span
                style={{
                    width: '6px',
                    height: '6px',
                    borderRadius: '50%',
                    background: '#6366f1',
                    animation: 'pulse 1.2s ease-in-out infinite'
                }}
            />
            <span>Loading page {page}...</span>
        </div>
    </div>
);

/**
 * Note Details Page Skeleton matching real .nd-detail-grid layout cleanly on desktop and mobile
 */
export const NoteDetailsSkeleton = ({ embedded = false }) => {
    return (
        <div style={{ width: '100%', maxWidth: '100vw', overflowX: 'hidden', position: 'relative' }}>
            <style>{`
                .nd-skel-grid {
                    display: grid;
                    grid-template-columns: minmax(0, 1fr) 400px;
                    gap: 1.5rem 2rem;
                    align-items: start;
                }
                .nd-skel-preview-shell {
                    display: flex;
                    flex-direction: column;
                    gap: 0.7rem;
                    min-width: 0;
                }
                .nd-skel-thumbs-list {
                    display: flex;
                    gap: 0.5rem;
                }
                @media (min-width: 901px) {
                    .nd-skel-preview-shell {
                        display: grid;
                        grid-template-columns: 108px minmax(0, 1fr);
                        gap: 0.9rem;
                        align-items: stretch;
                    }
                    .nd-skel-stage-box {
                        grid-column: 2;
                        grid-row: 1;
                    }
                    .nd-skel-scrubber-box {
                        grid-column: 1;
                        grid-row: 1;
                        align-items: center;
                    }
                    .nd-skel-thumbs-list {
                        flex-direction: column;
                        align-items: center;
                        gap: 0.55rem;
                    }
                }
                @media (max-width: 900px) {
                    .nd-skel-grid {
                        grid-template-columns: 1fr;
                        gap: 0.95rem;
                    }
                }
            `}</style>

            {/* Header bar when rendered outside NoteDetails (RouteSkeleton fallback) */}
            {!embedded && (
                <div
                    style={{
                        position: 'sticky',
                        top: 0,
                        zIndex: 100,
                        background: 'rgba(255, 255, 255, 0.9)',
                        backdropFilter: 'blur(12px)',
                        padding: '0.85rem 1rem',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.85rem',
                        width: '100%'
                    }}
                >
                    <div className="skeleton skeleton-circle" style={{ width: '28px', height: '28px' }} />
                    <div
                        style={{
                            flex: 1,
                            height: '40px',
                            borderRadius: '50px',
                            background: '#f8fafc',
                            border: '1px solid rgba(15, 23, 42, 0.06)',
                            padding: '0 1rem',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.5rem'
                        }}
                    >
                        <div className="skeleton skeleton-circle" style={{ width: '16px', height: '16px' }} />
                        <div className="skeleton" style={{ width: '130px', height: '11px', borderRadius: '99px' }} />
                    </div>
                    <div className="skeleton skeleton-circle" style={{ width: '36px', height: '36px' }} />
                </div>
            )}

            {/* Main Note Layout */}
            <main className="container note-details-container" style={{ paddingTop: '0.6rem', paddingBottom: '4rem' }}>
                <div className="nd-skel-grid">
                    {/* Left Column: Sharp Bare Document Preview + Left Thumbnail Column on Desktop */}
                    <div className="nd-skel-preview-shell" style={{ alignItems: 'start' }}>
                        <div className="nd-skel-stage-box" style={{ minWidth: 0 }}>
                            <NotePreviewSheetSkeleton page={1} sharp={true} />
                        </div>

                        {/* Scrubber Strip Skeleton (Left Column on Desktop, Bottom Strip on Mobile) */}
                        <div
                            className="nd-skel-scrubber-box"
                            style={{
                                background: '#ffffff',
                                border: '1px solid rgba(15, 23, 42, 0.06)',
                                borderRadius: '18px',
                                padding: '0.75rem 0.65rem',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '0.6rem',
                                boxShadow: '0 6px 18px -12px rgba(15, 23, 42, 0.12)'
                            }}
                        >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                                <div className="skeleton skeleton-pill" style={{ width: '74px', height: '22px' }} />
                                <div style={{ display: 'flex', gap: '5px' }}>
                                    <div className="skeleton skeleton-circle" style={{ width: '24px', height: '24px' }} />
                                    <div className="skeleton skeleton-circle" style={{ width: '24px', height: '24px' }} />
                                </div>
                            </div>
                            <div className="nd-skel-thumbs-list">
                                {[...Array(3)].map((_, idx) => (
                                    <div
                                        key={idx}
                                        className="skeleton"
                                        style={{
                                            width: '62px',
                                            height: '82px',
                                            borderRadius: '8px',
                                            '--sk-delay': `${idx * 75}ms`
                                        }}
                                    />
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* Right Column: Clean White Info & Uploader Cards */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem', minWidth: 0 }}>
                        <div
                            style={{
                                background: '#ffffff',
                                border: '1px solid rgba(124, 58, 237, 0.1)',
                                borderRadius: '22px',
                                padding: '1.35rem',
                                boxShadow: '0 12px 28px -16px rgba(15, 23, 42, 0.14)',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '0.95rem'
                            }}
                        >
                            <div style={{ display: 'flex', gap: '0.45rem' }}>
                                <div className="skeleton skeleton-pill" style={{ width: '88px', height: '22px' }} />
                                <div className="skeleton skeleton-pill" style={{ width: '74px', height: '22px' }} />
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                                <div className="skeleton" style={{ width: '92%', height: '22px', borderRadius: '7px' }} />
                                <div className="skeleton" style={{ width: '64%', height: '18px', borderRadius: '6px' }} />
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                <div className="skeleton" style={{ width: '100%', height: '10px', borderRadius: '99px' }} />
                                <div className="skeleton" style={{ width: '85%', height: '10px', borderRadius: '99px' }} />
                            </div>

                            {/* Stats Row */}
                            <div
                                style={{
                                    padding: '0.8rem',
                                    borderRadius: '14px',
                                    background: '#f8fafc',
                                    border: '1px solid rgba(15, 23, 42, 0.05)',
                                    display: 'flex',
                                    justifyContent: 'space-around'
                                }}
                            >
                                {[...Array(3)].map((_, i) => (
                                    <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '5px' }}>
                                        <div className="skeleton" style={{ width: '36px', height: '15px', borderRadius: '5px' }} />
                                        <div className="skeleton" style={{ width: '48px', height: '9px', borderRadius: '99px' }} />
                                    </div>
                                ))}
                            </div>

                            <div className="skeleton skeleton-pill" style={{ width: '100%', height: '46px' }} />

                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.55rem' }}>
                                <div className="skeleton skeleton-pill" style={{ height: '36px' }} />
                                <div className="skeleton skeleton-pill" style={{ height: '36px', '--sk-delay': '70ms' }} />
                                <div className="skeleton skeleton-pill" style={{ height: '36px', '--sk-delay': '140ms' }} />
                            </div>
                        </div>

                        {/* Uploader Card Skeleton */}
                        <div
                            style={{
                                background: '#ffffff',
                                border: '1px solid rgba(15, 23, 42, 0.06)',
                                borderRadius: '20px',
                                padding: '0.95rem 1.05rem',
                                boxShadow: '0 8px 20px -14px rgba(15, 23, 42, 0.12)',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.85rem'
                            }}
                        >
                            <div className="skeleton skeleton-circle" style={{ width: '42px', height: '42px' }} />
                            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '5px' }}>
                                <div className="skeleton" style={{ width: '115px', height: '13px', borderRadius: '5px' }} />
                                <div className="skeleton" style={{ width: '72px', height: '10px', borderRadius: '99px' }} />
                            </div>
                            <div className="skeleton skeleton-pill" style={{ width: '74px', height: '32px' }} />
                        </div>

                        {/* Q&A Container Skeleton below Uploader Card */}
                        <div
                            style={{
                                background: '#ffffff',
                                border: '1px solid rgba(15, 23, 42, 0.06)',
                                borderRadius: '20px',
                                padding: '0.95rem 1.05rem',
                                boxShadow: '0 8px 20px -14px rgba(15, 23, 42, 0.12)',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '0.7rem'
                            }}
                        >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <div className="skeleton skeleton-pill" style={{ width: '82px', height: '16px' }} />
                                <div style={{ display: 'flex', gap: '5px' }}>
                                    <div className="skeleton skeleton-pill" style={{ width: '44px', height: '20px' }} />
                                    <div className="skeleton skeleton-pill" style={{ width: '40px', height: '20px' }} />
                                </div>
                            </div>
                            <div className="skeleton" style={{ width: '100%', height: '54px', borderRadius: '12px' }} />
                        </div>
                    </div>
                </div>

                {/* Related Notes Row Skeleton */}
                <div style={{ marginTop: '2.25rem', display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                    <div className="skeleton skeleton-pill" style={{ width: '136px', height: '18px' }} />
                    <div className="notes-grid">
                        {[...Array(5)].map((_, i) => (
                            <NoteCardSkeleton key={i} compact={true} index={i} />
                        ))}
                    </div>
                </div>
            </main>
        </div>
    );
};

/**
 * Profile Page Skeleton (mirrors 2-column .profile-layout Bento sidebar + tabs + notes grid)
 */
export const ProfileSkeleton = () => {
    return (
        <div className="container profile-page-container sk-profile-wrap">
            <div className="profile-layout">
                {/* Left Sidebar Skeleton: Identity Bento Card + Performance Hub Card */}
                <div className="profile-sidebar">
                    <div
                        className="soft-card"
                        style={{
                            padding: '1.25rem',
                            marginBottom: '1.25rem',
                            position: 'relative',
                            border: '1px solid rgba(15, 23, 42, 0.05)'
                        }}
                    >
                        {/* Top-right Settings pill placeholder */}
                        <div style={{ position: 'absolute', top: '1rem', right: '1rem' }}>
                            <div className="skeleton skeleton-pill" style={{ width: '74px', height: '26px' }} />
                        </div>

                        {/* 1. Header Tile: 76px avatar + name + masked email/date */}
                        <div className="profile-header-tile" style={{ marginBottom: '1.15rem', paddingTop: '0.25rem' }}>
                            <div className="skeleton skeleton-circle" style={{ width: '76px', height: '76px', flexShrink: 0 }} />
                            <div style={{ flex: 1, minWidth: 0, paddingRight: '4.5rem', display: 'flex', flexDirection: 'column', gap: '7px' }}>
                                <div className="skeleton skeleton-title" style={{ width: '64%', height: '18px', borderRadius: '8px' }} />
                                <div className="skeleton skeleton-text" style={{ width: '86%', height: '11px', borderRadius: '6px', '--sk-delay': '60ms' }} />
                            </div>
                        </div>

                        {/* 2. Contributor Tier Pill */}
                        <div className="skeleton skeleton-pill" style={{ width: '108px', height: '24px', marginBottom: '1.1rem', '--sk-delay': '90ms' }} />
                        <div style={{ borderTop: '1px dashed rgba(0, 0, 0, 0.08)', marginBottom: '1rem' }} />

                        {/* 3. 2-Column Bento KPI Cards (Shared + Downloads) */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.75rem' }}>
                            {[0, 1].map((idx) => (
                                <div
                                    key={idx}
                                    style={{
                                        background: '#ffffff',
                                        padding: '0.7rem 0.85rem',
                                        borderRadius: '14px',
                                        border: '1px solid rgba(15, 23, 42, 0.05)',
                                        boxShadow: '0 4px 12px -4px rgba(15, 23, 42, 0.07)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '0.65rem'
                                    }}
                                >
                                    <div
                                        className="skeleton skeleton-circle"
                                        style={{ width: '32px', height: '32px', flexShrink: 0, '--sk-delay': `${idx * 70}ms` }}
                                    />
                                    <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '5px' }}>
                                        <div className="skeleton" style={{ width: '32px', height: '14px', borderRadius: '6px', '--sk-delay': `${idx * 70}ms` }} />
                                        <div className="skeleton" style={{ width: '56px', height: '9px', borderRadius: '5px', '--sk-delay': `${idx * 70}ms` }} />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Performance Hub Card Skeleton */}
                    <div
                        className="soft-card"
                        style={{
                            marginTop: '1.25rem',
                            padding: '1.2rem',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '1.15rem',
                            border: '1px solid rgba(255, 255, 255, 0.7)',
                            boxShadow: 'var(--shadow-dark), var(--shadow-light)'
                        }}
                    >
                        <div className="skeleton skeleton-circle" style={{ width: '38px', height: '38px', flexShrink: 0, '--sk-delay': '120ms' }} />
                        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            <div className="skeleton" style={{ width: '116px', height: '13px', borderRadius: '6px', '--sk-delay': '140ms' }} />
                            <div className="skeleton" style={{ width: '146px', height: '9px', borderRadius: '5px', '--sk-delay': '170ms' }} />
                        </div>
                        <div className="skeleton skeleton-circle" style={{ width: '20px', height: '20px', flexShrink: 0, '--sk-delay': '180ms' }} />
                    </div>
                </div>

                {/* Right Main Column Skeleton: Pill Tabs + Notes Grid */}
                <div className="profile-main">
                    <div className="profile-tabs-wrapper">
                        <div className="profile-tabs-container" style={{ alignItems: 'center' }}>
                            {[92, 76, 98, 118, 86, 78].map((w, i) => (
                                <div
                                    key={i}
                                    className="skeleton skeleton-pill"
                                    style={{
                                        width: `${w}px`,
                                        height: '34px',
                                        flexShrink: 0,
                                        '--sk-delay': `${i * 55}ms`
                                    }}
                                />
                            ))}
                        </div>
                    </div>

                    <div className="notes-grid">
                        {[...Array(6)].map((_, i) => (
                            <NoteCardSkeleton key={i} compact={true} index={i} />
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
};

/**
 * Leaderboard Page Skeleton
 */
export const LeaderboardSkeleton = () => {
    return (
        <div className="container" style={{ padding: '1rem 1rem 5rem', maxWidth: '850px', margin: '0 auto' }}>
            {/* Header / Hero */}
            <div style={{ textAlign: 'center', marginBottom: '2rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                <div className="skeleton skeleton-circle" style={{ width: '48px', height: '48px' }} />
                <div className="skeleton skeleton-title" style={{ width: '200px', height: '26px' }} />
                <div className="skeleton skeleton-text" style={{ width: '280px', height: '13px' }} />
            </div>

            {/* Top 3 Podium Cards */}
            <div
                style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, 1fr)',
                    gap: '1rem',
                    marginBottom: '2rem',
                    alignItems: 'flex-end'
                }}
            >
                {[
                    { height: '150px', avatarSize: '54px' },
                    { height: '180px', avatarSize: '64px' },
                    { height: '140px', avatarSize: '50px' }
                ].map((podium, i) => (
                    <div
                        key={i}
                        className="soft-card"
                        style={{
                            padding: '1.25rem 0.75rem',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: '8px',
                            minHeight: podium.height
                        }}
                    >
                        <div className="skeleton skeleton-circle" style={{ width: podium.avatarSize, height: podium.avatarSize }} />
                        <div className="skeleton skeleton-text" style={{ width: '70px', height: '12px' }} />
                        <div className="skeleton skeleton-pill" style={{ width: '50px', height: '16px' }} />
                    </div>
                ))}
            </div>

            {/* Filter Buttons */}
            <div style={{ display: 'flex', justifyContent: 'center', gap: '0.5rem', marginBottom: '1.5rem' }}>
                {[80, 90, 75].map((w, i) => (
                    <div key={i} className="skeleton skeleton-pill" style={{ width: `${w}px`, height: '32px' }} />
                ))}
            </div>

            {/* Ranking Table List */}
            <div className="soft-card" style={{ padding: '0.5rem 1rem' }}>
                {[...Array(6)].map((_, i) => (
                    <div
                        key={i}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            padding: '0.85rem 0',
                            borderBottom: i < 5 ? '1px solid rgba(0,0,0,0.04)' : 'none',
                            gap: '1rem'
                        }}
                    >
                        <div className="skeleton skeleton-circle" style={{ width: '24px', height: '24px' }} />
                        <div className="skeleton skeleton-circle" style={{ width: '38px', height: '38px' }} />
                        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            <div className="skeleton skeleton-text" style={{ width: '120px', height: '14px' }} />
                            <div className="skeleton skeleton-text" style={{ width: '80px', height: '10px' }} />
                        </div>
                        <div className="skeleton skeleton-pill" style={{ width: '60px', height: '22px' }} />
                    </div>
                ))}
            </div>
        </div>
    );
};

/**
 * Activity Page Skeleton
 */
export const ActivitySkeleton = () => {
    return (
        <div style={{ maxWidth: '1280px', margin: '0 auto', padding: '1rem 1rem 5rem' }}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div className="skeleton skeleton-title" style={{ width: '160px', height: '24px' }} />
                    <div className="skeleton skeleton-text" style={{ width: '220px', height: '12px' }} />
                </div>
                <div className="skeleton skeleton-pill" style={{ width: '110px', height: '36px' }} />
            </div>

            {/* Heatmap / Calendar Card Skeleton */}
            <div className="soft-card" style={{ padding: '1.5rem', marginBottom: '1.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem' }}>
                    <div className="skeleton skeleton-text" style={{ width: '130px', height: '16px' }} />
                    <div className="skeleton skeleton-pill" style={{ width: '90px', height: '24px' }} />
                </div>
                <div
                    style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(7, 1fr)',
                        gap: '6px',
                        padding: '1rem',
                        background: 'var(--bg-main)',
                        borderRadius: '16px',
                        boxShadow: 'var(--shadow-inset)'
                    }}
                >
                    {[...Array(28)].map((_, i) => (
                        <div
                            key={i}
                            className="skeleton"
                            style={{
                                aspectRatio: '1',
                                borderRadius: '8px'
                            }}
                        />
                    ))}
                </div>
            </div>

            {/* Stats Overview 3-Card Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
                {[...Array(3)].map((_, i) => (
                    <div key={i} className="soft-card" style={{ padding: '1.25rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
                        <div className="skeleton skeleton-circle" style={{ width: '44px', height: '44px' }} />
                        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            <div className="skeleton skeleton-text" style={{ width: '40px', height: '20px' }} />
                            <div className="skeleton skeleton-text" style={{ width: '80px', height: '11px' }} />
                        </div>
                    </div>
                ))}
            </div>

            {/* Recent Activity List */}
            <div className="soft-card" style={{ padding: '1.25rem' }}>
                <div className="skeleton skeleton-title" style={{ width: '140px', height: '18px', marginBottom: '1rem' }} />
                {[...Array(4)].map((_, i) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', padding: '0.75rem 0', borderBottom: i < 3 ? '1px solid rgba(0,0,0,0.04)' : 'none' }}>
                        <div className="skeleton skeleton-circle" style={{ width: '36px', height: '36px' }} />
                        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            <div className="skeleton skeleton-text" style={{ width: '60%', height: '14px' }} />
                            <div className="skeleton skeleton-text" style={{ width: '30%', height: '10px' }} />
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};

/**
 * Messages Page Skeleton
 */
export const MessagesSkeleton = () => {
    return (
        <div
            className="messages-skeleton-root"
            style={{
                width: '100%',
                maxWidth: '100%',
                margin: 0,
                padding: '0 2rem 5rem',
                boxSizing: 'border-box'
            }}
        >
            <style>{`
                @media (max-width: 991px) {
                    .messages-skeleton-root {
                        padding: 0 0.5rem 5rem !important;
                    }
                    .messages-skel-header {
                        margin: 0 -0.5rem 0.5rem -0.5rem !important;
                        padding: 0.75rem 0.5rem 0.5rem !important;
                    }
                }
            `}</style>
            {/* Header */}
            <div
                className="messages-skel-header"
                style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '1.25rem 2rem 0.85rem 2rem',
                    margin: '0 -2rem 1.25rem -2rem',
                    borderBottom: '1px solid rgba(0,0,0,0.06)'
                }}
            >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <div className="skeleton skeleton-circle" style={{ width: '36px', height: '36px' }} />
                    <div className="skeleton skeleton-title" style={{ width: '130px', height: '22px', margin: 0 }} />
                </div>
                <div className="skeleton skeleton-pill" style={{ width: '90px', height: '32px' }} />
            </div>

            {/* Search Input Box */}
            <div
                style={{
                    height: '46px',
                    borderRadius: '14px',
                    background: 'var(--bg-main)',
                    boxShadow: 'var(--shadow-inset)',
                    padding: '0 1.25rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.75rem',
                    marginBottom: '1rem',
                    width: '100%',
                    boxSizing: 'border-box'
                }}
            >
                <div className="skeleton skeleton-circle" style={{ width: '18px', height: '18px' }} />
                <div className="skeleton skeleton-text" style={{ width: '160px', height: '14px', margin: 0 }} />
            </div>

            {/* Filter Chips Skeleton */}
            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem' }}>
                <div className="skeleton skeleton-pill" style={{ width: '110px', height: '34px' }} />
                <div className="skeleton skeleton-pill" style={{ width: '95px', height: '34px' }} />
            </div>

            {/* Conversation List Rows */}
            <div
                style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.65rem'
                }}
            >
                {[...Array(6)].map((_, i) => (
                    <div
                        key={i}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '1.25rem',
                            padding: '0.95rem 1.35rem',
                            background: '#f8f9fa',
                            boxShadow: '9px 9px 16px rgba(163, 177, 198, 0.4), -9px -9px 16px rgba(255, 255, 255, 1)',
                            border: '1px solid rgba(255,255,255,0.8)',
                            borderRadius: '16px',
                            width: '100%',
                            boxSizing: 'border-box'
                        }}
                    >
                        <div className="skeleton skeleton-circle" style={{ width: '52px', height: '52px' }} />
                        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <div className="skeleton skeleton-text" style={{ width: '140px', height: '15px', margin: 0 }} />
                                <div className="skeleton skeleton-text" style={{ width: '50px', height: '11px', margin: 0 }} />
                            </div>
                            <div className="skeleton skeleton-text" style={{ width: '60%', height: '12px', margin: 0 }} />
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};

/**
 * ChatRoom Skeleton
 */
export const ChatRoomSkeleton = () => {
    return (
        <div
            style={{
                position: 'fixed',
                inset: 0,
                background: '#f8fafc',
                zIndex: 9999,
                display: 'flex',
                flexDirection: 'column'
            }}
        >
            {/* Chat Top Header */}
            <div
                style={{
                    height: '64px',
                    background: 'rgba(255, 255, 255, 0.95)',
                    backdropFilter: 'blur(10px)',
                    borderBottom: '1px solid rgba(0,0,0,0.06)',
                    display: 'flex',
                    alignItems: 'center',
                    padding: '0 1rem',
                    gap: '0.85rem'
                }}
            >
                <div className="skeleton skeleton-circle" style={{ width: '28px', height: '28px' }} />
                <div className="skeleton skeleton-circle" style={{ width: '40px', height: '40px' }} />
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <div className="skeleton skeleton-text" style={{ width: '120px', height: '14px' }} />
                    <div className="skeleton skeleton-text" style={{ width: '60px', height: '10px' }} />
                </div>
            </div>

            {/* Chat Message Bubbles */}
            <div
                style={{
                    flex: 1,
                    padding: '1.25rem 1rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '1rem',
                    overflowY: 'hidden'
                }}
            >
                {/* Incoming bubble */}
                <div style={{ display: 'flex', gap: '0.5rem', alignSelf: 'flex-start', maxWidth: '75%' }}>
                    <div className="skeleton skeleton-circle" style={{ width: '30px', height: '30px' }} />
                    <div className="skeleton" style={{ width: '200px', height: '52px', borderRadius: '16px' }} />
                </div>

                {/* Outgoing bubble */}
                <div style={{ alignSelf: 'flex-end', maxWidth: '75%' }}>
                    <div className="skeleton" style={{ width: '160px', height: '42px', borderRadius: '16px' }} />
                </div>

                {/* Incoming bubble long */}
                <div style={{ display: 'flex', gap: '0.5rem', alignSelf: 'flex-start', maxWidth: '75%' }}>
                    <div className="skeleton skeleton-circle" style={{ width: '30px', height: '30px' }} />
                    <div className="skeleton" style={{ width: '260px', height: '70px', borderRadius: '16px' }} />
                </div>

                {/* Outgoing bubble */}
                <div style={{ alignSelf: 'flex-end', maxWidth: '75%' }}>
                    <div className="skeleton" style={{ width: '220px', height: '48px', borderRadius: '16px' }} />
                </div>
            </div>

            {/* Bottom Composer Bar */}
            <div
                style={{
                    padding: '0.75rem 1rem',
                    background: 'white',
                    borderTop: '1px solid rgba(0,0,0,0.06)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.75rem'
                }}
            >
                <div className="skeleton skeleton-circle" style={{ width: '36px', height: '36px' }} />
                <div className="skeleton skeleton-pill" style={{ flex: 1, height: '42px' }} />
                <div className="skeleton skeleton-circle" style={{ width: '42px', height: '42px' }} />
            </div>
        </div>
    );
};

/**
 * Bounties Page Skeleton
 */
export const BountiesSkeleton = () => {
    return (
        <div className="container" style={{ padding: '1rem 1rem 5rem', maxWidth: '1280px', margin: '0 auto' }}>
            {/* Hero Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div className="skeleton skeleton-title" style={{ width: '180px', height: '26px' }} />
                    <div className="skeleton skeleton-text" style={{ width: '260px', height: '13px' }} />
                </div>
                <div className="skeleton skeleton-pill" style={{ width: '140px', height: '42px' }} />
            </div>

            {/* Search and filter pills */}
            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem', overflowX: 'hidden' }}>
                {[80, 100, 90, 75, 110, 85].map((w, i) => (
                    <div key={i} className="skeleton skeleton-pill" style={{ width: `${w}px`, height: '32px', flexShrink: 0 }} />
                ))}
            </div>

            {/* Bounty Cards Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1.25rem' }}>
                {[...Array(6)].map((_, i) => (
                    <div
                        key={i}
                        className="soft-card"
                        style={{
                            padding: '1.25rem',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.85rem'
                        }}
                    >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div className="skeleton skeleton-pill" style={{ width: '80px', height: '22px' }} />
                            <div className="skeleton skeleton-pill" style={{ width: '90px', height: '22px' }} />
                        </div>
                        <div className="skeleton skeleton-title" style={{ width: '85%', height: '18px' }} />
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            <div className="skeleton skeleton-text" style={{ width: '100%', height: '12px' }} />
                            <div className="skeleton skeleton-text" style={{ width: '70%', height: '12px' }} />
                        </div>
                        <div style={{ marginTop: 'auto', paddingTop: '0.75rem', borderTop: '1px solid rgba(0,0,0,0.04)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div className="skeleton skeleton-text" style={{ width: '60px', height: '10px' }} />
                            <div className="skeleton skeleton-pill" style={{ width: '85px', height: '28px' }} />
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};

/**
 * Compact Note Item Skeleton (for Fulfill Bounties Modal)
 */
export const CompactNoteItemSkeleton = () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
        {[...Array(3)].map((_, i) => (
            <div
                key={i}
                style={{
                    padding: '0.75rem 1rem',
                    borderRadius: '12px',
                    background: '#f8fafc',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.75rem'
                }}
            >
                <div className="skeleton" style={{ width: '36px', height: '46px', borderRadius: '4px' }} />
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <div className="skeleton skeleton-text" style={{ width: '70%', height: '13px' }} />
                    <div className="skeleton skeleton-text" style={{ width: '40%', height: '10px' }} />
                </div>
            </div>
        ))}
    </div>
);

/**
 * Workspace Page Skeleton
 */
export const WorkspaceSkeleton = () => {
    return (
        <div className="container" style={{ padding: '1.5rem 1rem 5rem', maxWidth: '1280px', margin: '0 auto' }}>
            {/* Header */}
            <div style={{ textAlign: 'center', marginBottom: '2rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                <div className="skeleton skeleton-title" style={{ width: '220px', height: '28px' }} />
                <div className="skeleton skeleton-text" style={{ width: '320px', height: '14px' }} />
            </div>

            {/* Search */}
            <div
                style={{
                    maxWidth: '500px',
                    margin: '0 auto 2rem',
                    height: '48px',
                    borderRadius: '50px',
                    background: 'var(--bg-main)',
                    boxShadow: 'var(--shadow-inset)',
                    display: 'flex',
                    alignItems: 'center',
                    padding: '0 1.25rem',
                    gap: '0.75rem'
                }}
            >
                <div className="skeleton skeleton-circle" style={{ width: '20px', height: '20px' }} />
                <div className="skeleton skeleton-text" style={{ width: '160px', height: '14px' }} />
            </div>

            {/* Category Pills Skeleton */}
            <div style={{ display: 'flex', gap: '8px', marginBottom: '2rem', overflowX: 'hidden' }}>
                {[90, 110, 95, 80].map((w, i) => (
                    <div key={i} className="skeleton" style={{ width: `${w}px`, height: '34px', borderRadius: '100px' }} />
                ))}
            </div>

            {/* Tools Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1.25rem' }}>
                {[...Array(8)].map((_, i) => (
                    <div
                        key={i}
                        className="soft-card"
                        style={{
                            padding: '1.5rem',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.85rem'
                        }}
                    >
                        <div className="skeleton" style={{ width: '46px', height: '46px', borderRadius: '14px' }} />
                        <div className="skeleton skeleton-title" style={{ width: '130px', height: '18px' }} />
                        <div className="skeleton skeleton-text" style={{ width: '90%', height: '12px' }} />
                        <div className="skeleton skeleton-text" style={{ width: '65%', height: '12px' }} />
                    </div>
                ))}
            </div>
        </div>
    );
};

/**
 * Tool Specific Canvas Skeleton (PdfSplit, PdfCompressor, etc.)
 */
export const ToolPageSkeleton = () => {
    return (
        <div style={{ maxWidth: '1200px', margin: '0 auto', padding: '1rem 1rem 5rem' }}>
            {/* Top Toolbar */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <div className="skeleton skeleton-circle" style={{ width: '36px', height: '36px' }} />
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        <div className="skeleton skeleton-title" style={{ width: '140px', height: '20px' }} />
                        <div className="skeleton skeleton-text" style={{ width: '180px', height: '11px' }} />
                    </div>
                </div>
                <div className="skeleton skeleton-pill" style={{ width: '100px', height: '36px' }} />
            </div>

            {/* Main Dropzone / Canvas */}
            <div
                className="soft-card"
                style={{
                    minHeight: '380px',
                    borderRadius: '24px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '1rem',
                    padding: '2rem'
                }}
            >
                <div className="skeleton skeleton-circle" style={{ width: '64px', height: '64px' }} />
                <div className="skeleton skeleton-title" style={{ width: '180px', height: '20px' }} />
                <div className="skeleton skeleton-text" style={{ width: '240px', height: '12px' }} />
                <div className="skeleton skeleton-pill" style={{ width: '140px', height: '42px', marginTop: '0.5rem' }} />
            </div>
        </div>
    );
};

/**
 * Settings Page Skeleton
 */
export const SettingsSkeleton = () => {
    return (
        <div style={{ maxWidth: '650px', margin: '0 auto', padding: '1rem 1rem 5rem' }}>
            <div className="skeleton skeleton-title" style={{ width: '140px', height: '26px', marginBottom: '1.5rem' }} />

            {/* Profile Info Card */}
            <div className="soft-card" style={{ padding: '1.25rem', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
                <div className="skeleton skeleton-circle" style={{ width: '50px', height: '50px' }} />
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div className="skeleton skeleton-text" style={{ width: '140px', height: '16px' }} />
                    <div className="skeleton skeleton-text" style={{ width: '180px', height: '12px' }} />
                </div>
            </div>

            {/* Sections */}
            {[...Array(3)].map((_, i) => (
                <div key={i} className="soft-card" style={{ padding: '1.25rem', marginBottom: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    <div className="skeleton skeleton-title" style={{ width: '120px', height: '16px' }} />
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div className="skeleton skeleton-text" style={{ width: '160px', height: '13px' }} />
                        <div className="skeleton skeleton-pill" style={{ width: '60px', height: '26px' }} />
                    </div>
                </div>
            ))}
        </div>
    );
};

/**
 * Notifications Page Skeleton
 */
export const NotificationsSkeleton = () => {
    return (
        <div style={{ maxWidth: '720px', margin: '0 auto', padding: '1rem 1rem 5rem' }}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                    <div className="skeleton" style={{ width: '20px', height: '20px', borderRadius: '4px' }} />
                    <div className="skeleton skeleton-title" style={{ width: '120px', height: '18px', margin: 0 }} />
                </div>
                <div className="skeleton skeleton-pill" style={{ width: '110px', height: '34px' }} />
            </div>

            {/* Filter Pills */}
            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem', overflowX: 'hidden' }}>
                {[90, 80, 85, 95, 80, 85].map((w, i) => (
                    <div key={i} className="skeleton skeleton-pill" style={{ width: `${w}px`, height: '34px', flexShrink: 0 }} />
                ))}
            </div>

            {/* Grouped Alert Cards */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div className="skeleton skeleton-text" style={{ width: '80px', height: '14px', marginBottom: '0.25rem' }} />
                <div style={{ background: '#ffffff', borderRadius: '10px', border: '1px solid #e5e7eb', overflow: 'hidden' }}>
                    {[...Array(5)].map((_, i) => (
                        <div
                            key={i}
                            style={{
                                padding: '0.85rem 1rem',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.95rem',
                                borderBottom: i < 4 ? '1px solid #f1f5f9' : 'none'
                            }}
                        >
                            <div className="skeleton" style={{ width: '20px', height: '20px', borderRadius: '4px' }} />
                            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '5px' }}>
                                <div className="skeleton skeleton-text" style={{ width: '140px', height: '14px' }} />
                                <div className="skeleton skeleton-text" style={{ width: '80%', height: '12px' }} />
                            </div>
                            <div className="skeleton" style={{ width: '18px', height: '18px', borderRadius: '4px' }} />
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
};

/**
 * Upload Page Skeleton
 */
export const UploadSkeleton = () => {
    return (
        <div style={{ width: '100vw', minHeight: '100vh', background: '#f8fafc', display: 'flex', flexDirection: 'column' }}>
            {/* Full-width header skeleton */}
            <div style={{ width: '100%', background: '#ffffff', borderBottom: '1px solid #e2e8f0', padding: '0.75rem 2rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', boxSizing: 'border-box' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                    <div className="skeleton" style={{ width: '20px', height: '20px', borderRadius: '4px' }} />
                    <div className="skeleton skeleton-title" style={{ width: '170px', height: '20px', margin: 0 }} />
                    <div className="skeleton skeleton-pill" style={{ width: '90px', height: '22px' }} />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                    <div className="skeleton" style={{ width: '70px', height: '32px', borderRadius: '8px' }} />
                    <div className="skeleton" style={{ width: '110px', height: '32px', borderRadius: '8px' }} />
                </div>
            </div>

            {/* Main Content Skeleton */}
            <div style={{ maxWidth: '1220px', width: '100%', margin: '0 auto', padding: '1.75rem 2rem 3rem', boxSizing: 'border-box' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.5rem' }}>
                    {/* Left Card */}
                    <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '1.4rem 1.6rem', display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
                        <div className="skeleton skeleton-title" style={{ width: '150px', height: '18px' }} />
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            <div className="skeleton skeleton-text" style={{ width: '80px', height: '12px' }} />
                            <div className="skeleton" style={{ width: '100%', height: '38px', borderRadius: '10px' }} />
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            <div className="skeleton skeleton-text" style={{ width: '100px', height: '12px' }} />
                            <div className="skeleton" style={{ width: '100%', height: '38px', borderRadius: '10px' }} />
                            <div style={{ display: 'flex', gap: '6px', marginTop: '4px' }}>
                                {[65, 80, 60, 75].map((w, i) => (
                                    <div key={i} className="skeleton" style={{ width: `${w}px`, height: '22px', borderRadius: '6px' }} />
                                ))}
                            </div>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            <div className="skeleton skeleton-text" style={{ width: '120px', height: '12px' }} />
                            <div className="skeleton" style={{ width: '100%', height: '90px', borderRadius: '10px' }} />
                        </div>
                    </div>

                    {/* Right Card */}
                    <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '1.4rem 1.6rem', display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
                        <div className="skeleton skeleton-title" style={{ width: '130px', height: '18px' }} />
                        <div className="skeleton" style={{ width: '100%', height: '135px', borderRadius: '12px' }} />
                        <div className="skeleton" style={{ width: '100%', height: '75px', borderRadius: '10px' }} />
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.65rem' }}>
                            <div className="skeleton" style={{ width: '75px', height: '34px', borderRadius: '8px' }} />
                            <div className="skeleton" style={{ width: '120px', height: '34px', borderRadius: '8px' }} />
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

/**
 * Fallback General Page Skeleton
 */
export const PageSkeleton = () => {
    return (
        <div className="container" style={{ padding: '1.5rem 1rem 5rem', maxWidth: '1100px', margin: '0 auto' }}>
            <div style={{ marginBottom: '2rem', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div className="skeleton skeleton-title" style={{ width: '220px', height: '28px' }} />
                <div className="skeleton skeleton-text" style={{ width: '320px', height: '14px' }} />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1.25rem' }}>
                {[...Array(6)].map((_, i) => (
                    <div key={i} className="soft-card" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                        <div className="skeleton" style={{ width: '100%', height: '140px', borderRadius: '14px' }} />
                        <div className="skeleton skeleton-title" style={{ width: '80%', height: '18px' }} />
                        <div className="skeleton skeleton-text" style={{ width: '100%', height: '12px' }} />
                    </div>
                ))}
            </div>
        </div>
    );
};

/**
 * Manage Credits Page Skeleton
 * Full-width desktop layout with sticky header, dark hero card, and 2-column neumorphic grid
 */
export const ManageCreditsSkeleton = () => {
    return (
        <div
            className="manage-credits-skeleton-root"
            style={{
                width: '100%',
                maxWidth: '100%',
                padding: '0 2rem 3rem',
                boxSizing: 'border-box',
                position: 'relative'
            }}
        >
            <style>{`
                @media (max-width: 860px) {
                    .manage-credits-skeleton-root {
                        padding: 0 1rem 3rem !important;
                    }
                    .credits-skel-header {
                        padding: 0.75rem 1rem !important;
                        margin: 0 -1rem 1rem -1rem !important;
                    }
                    .credits-skel-grid {
                        grid-template-columns: 1fr !important;
                        gap: 1.25rem !important;
                    }
                    .credits-skel-hero {
                        padding: 1.15rem !important;
                    }
                }
            `}</style>

            {/* Sticky Header Skeleton */}
            <div
                className="credits-skel-header"
                style={{
                    position: 'sticky',
                    top: 0,
                    zIndex: 100,
                    background: 'rgba(255, 255, 255, 0.85)',
                    backdropFilter: 'blur(18px)',
                    WebkitBackdropFilter: 'blur(18px)',
                    borderBottom: '1px solid rgba(0, 0, 0, 0.05)',
                    padding: '0.85rem 2rem',
                    margin: '0 -2rem 1.35rem -2rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                }}
            >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <div
                        style={{
                            width: '32px',
                            height: '32px',
                            borderRadius: '50%',
                            background: 'white',
                            boxShadow: '2px 2px 5px rgba(163, 177, 198, 0.25), -2px -2px 5px rgba(255, 255, 255, 0.9)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center'
                        }}
                    >
                        <div className="skeleton skeleton-circle" style={{ width: '16px', height: '16px' }} />
                    </div>
                    <div className="skeleton skeleton-title" style={{ width: '160px', height: '20px', margin: 0 }} />
                </div>
            </div>

            {/* Dark Compact Hero Card Skeleton */}
            <div
                className="credits-skel-hero"
                style={{
                    background: 'linear-gradient(135deg, #18181b 0%, #27272a 50%, #09090b 100%)',
                    borderRadius: '20px',
                    padding: '1.25rem 2rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    boxShadow: '6px 6px 18px rgba(163, 177, 198, 0.25), -6px -6px 18px rgba(255, 255, 255, 0.9)',
                    border: '1px solid rgba(251, 191, 36, 0.15)',
                    marginBottom: '1.5rem',
                    width: '100%',
                    boxSizing: 'border-box'
                }}
            >
                {/* Balance section skeleton */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '1.1rem' }}>
                    <div
                        style={{
                            width: '44px',
                            height: '44px',
                            borderRadius: '50%',
                            background: 'linear-gradient(135deg, rgba(251, 191, 36, 0.25) 0%, rgba(245, 158, 11, 0.1) 100%)',
                            border: '1.5px solid rgba(251, 191, 36, 0.35)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center'
                        }}
                    >
                        <div className="skeleton skeleton-circle" style={{ width: '22px', height: '22px', background: 'rgba(251, 191, 36, 0.3)' }} />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                        <div className="skeleton" style={{ width: '55px', height: '32px', borderRadius: '6px', background: 'rgba(255, 255, 255, 0.2)' }} />
                        <div className="skeleton" style={{ width: '105px', height: '11px', borderRadius: '4px', background: 'rgba(255, 255, 255, 0.1)' }} />
                    </div>
                </div>

                {/* Hero stat pills skeleton */}
                <div style={{ display: 'flex', gap: '0.85rem' }}>
                    {[0, 1].map((idx) => (
                        <div
                            key={idx}
                            style={{
                                background: 'rgba(0, 0, 0, 0.25)',
                                border: '1px solid rgba(255, 255, 255, 0.05)',
                                borderRadius: '14px',
                                padding: '0.5rem 1.1rem',
                                minWidth: '85px',
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                gap: '4px',
                                boxShadow: 'inset 2px 2px 5px rgba(0,0,0,0.3), inset -2px -2px 5px rgba(255,255,255,0.05)'
                            }}
                        >
                            <div className="skeleton" style={{ width: '26px', height: '20px', borderRadius: '4px', background: 'rgba(255, 255, 255, 0.2)' }} />
                            <div className="skeleton" style={{ width: '52px', height: '10px', borderRadius: '3px', background: 'rgba(255, 255, 255, 0.1)' }} />
                        </div>
                    ))}
                </div>
            </div>

            {/* 2-Column Grid Layout */}
            <div
                className="credits-skel-grid"
                style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '1.75rem',
                    width: '100%',
                    boxSizing: 'border-box'
                }}
            >
                {/* Left: How Credits Work */}
                <div
                    style={{
                        background: '#f8fafc',
                        borderRadius: '20px',
                        boxShadow: 'inset 5px 5px 12px rgba(163, 177, 198, 0.4), inset -5px -5px 12px rgba(255, 255, 255, 0.8)',
                        border: '1px solid rgba(255, 255, 255, 0.6)',
                        padding: '1.25rem',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.85rem'
                    }}
                >
                    {/* Header */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', paddingBottom: '0.2rem' }}>
                        <div
                            style={{
                                width: '30px',
                                height: '30px',
                                borderRadius: '10px',
                                background: 'white',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                boxShadow: '2px 2px 5px rgba(163, 177, 198, 0.2), -2px -2px 5px rgba(255, 255, 255, 0.9)',
                                border: '1px solid rgba(255, 255, 255, 0.8)'
                            }}
                        >
                            <div className="skeleton skeleton-circle" style={{ width: '16px', height: '16px' }} />
                        </div>
                        <div className="skeleton skeleton-title" style={{ width: '135px', height: '17px', margin: 0 }} />
                    </div>

                    {/* 3 Guide Items */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                        {[
                            { titleW: '135px', descW: '190px' },
                            { titleW: '120px', descW: '180px' },
                            { titleW: '145px', descW: '210px' }
                        ].map((item, idx) => (
                            <div
                                key={idx}
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    padding: '0.75rem 1.1rem',
                                    background: 'white',
                                    borderRadius: '14px',
                                    boxShadow: '3px 3px 8px rgba(163, 177, 198, 0.22), -3px -3px 8px rgba(255, 255, 255, 0.9)',
                                    border: '1px solid rgba(255, 255, 255, 0.8)'
                                }}
                            >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                                    <div
                                        style={{
                                            width: '28px',
                                            height: '28px',
                                            borderRadius: '50%',
                                            background: '#f8fafc',
                                            boxShadow: 'inset 2px 2px 4px rgba(163, 177, 198, 0.35), inset -2px -2px 4px rgba(255, 255, 255, 0.8)',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            flexShrink: 0
                                        }}
                                    >
                                        <div className="skeleton skeleton-circle" style={{ width: '16px', height: '16px' }} />
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                        <div className="skeleton skeleton-text" style={{ width: item.titleW, height: '13px', margin: 0 }} />
                                        <div className="skeleton skeleton-text" style={{ width: item.descW, height: '9px', margin: 0 }} />
                                    </div>
                                </div>
                                <div className="skeleton skeleton-pill" style={{ width: '38px', height: '22px' }} />
                            </div>
                        ))}
                    </div>
                </div>

                {/* Right: Recent Activity */}
                <div
                    style={{
                        background: '#f8fafc',
                        borderRadius: '20px',
                        boxShadow: 'inset 5px 5px 12px rgba(163, 177, 198, 0.4), inset -5px -5px 12px rgba(255, 255, 255, 0.8)',
                        border: '1px solid rgba(255, 255, 255, 0.6)',
                        padding: '1.25rem',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.85rem'
                    }}
                >
                    {/* Header */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', paddingBottom: '0.2rem' }}>
                        <div
                            style={{
                                width: '30px',
                                height: '30px',
                                borderRadius: '10px',
                                background: 'white',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                boxShadow: '2px 2px 5px rgba(163, 177, 198, 0.2), -2px -2px 5px rgba(255, 255, 255, 0.9)',
                                border: '1px solid rgba(255, 255, 255, 0.8)'
                            }}
                        >
                            <div className="skeleton skeleton-circle" style={{ width: '16px', height: '16px' }} />
                        </div>
                        <div className="skeleton skeleton-title" style={{ width: '120px', height: '17px', margin: 0 }} />
                    </div>

                    {/* Tabs Pill Tray */}
                    <div
                        style={{
                            display: 'flex',
                            gap: '0.25rem',
                            background: '#e2e8f0',
                            padding: '0.22rem',
                            borderRadius: '10px',
                            boxShadow: 'inset 3px 3px 6px rgba(163, 177, 198, 0.4), inset -3px -3px 6px rgba(255, 255, 255, 0.8)'
                        }}
                    >
                        <div className="skeleton" style={{ flex: 1, height: '26px', borderRadius: '7px', background: 'white' }} />
                        <div className="skeleton" style={{ flex: 1, height: '26px', borderRadius: '7px', background: 'transparent' }} />
                        <div className="skeleton" style={{ flex: 1, height: '26px', borderRadius: '7px', background: 'transparent' }} />
                    </div>

                    {/* 3 Activity Items */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                        {[
                            { titleW: '115px', dateW: '75px' },
                            { titleW: '150px', dateW: '85px' },
                            { titleW: '130px', dateW: '70px' }
                        ].map((item, idx) => (
                            <div
                                key={idx}
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    padding: '0.75rem 1.1rem',
                                    background: 'white',
                                    borderRadius: '14px',
                                    boxShadow: '3px 3px 8px rgba(163, 177, 198, 0.22), -3px -3px 8px rgba(255, 255, 255, 0.9)',
                                    border: '1px solid rgba(255, 255, 255, 0.8)'
                                }}
                            >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                                    <div
                                        style={{
                                            width: '28px',
                                            height: '28px',
                                            borderRadius: '50%',
                                            background: '#f8fafc',
                                            boxShadow: 'inset 2px 2px 4px rgba(163, 177, 198, 0.35), inset -2px -2px 4px rgba(255, 255, 255, 0.8)',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            flexShrink: 0
                                        }}
                                    >
                                        <div className="skeleton skeleton-circle" style={{ width: '16px', height: '16px' }} />
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                        <div className="skeleton skeleton-text" style={{ width: item.titleW, height: '13px', margin: 0 }} />
                                        <div className="skeleton skeleton-text" style={{ width: item.dateW, height: '9px', margin: 0 }} />
                                    </div>
                                </div>
                                <div className="skeleton skeleton-pill" style={{ width: '36px', height: '22px' }} />
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
};

/**
 * Master Route-Aware Skeleton Dispatcher
 * Automatically chooses the appropriate skeleton layout based on pathname
 */
export const RouteSkeleton = ({ pathname = '/', embedded = false }) => {
    const isTool = pathname.startsWith('/workspace/') && pathname !== '/workspace';
    const isNote = pathname.startsWith('/note/') || pathname.startsWith('/notes/');
    const isChat = pathname.startsWith('/chat/');
    const isUpload = pathname === '/upload';
    const isCredits = pathname === '/credits';
    const isMessages = pathname === '/messages';

    const renderPageContent = () => {
        if (pathname === '/' || pathname === '') {
            return <HomeSkeleton />;
        }
        if (pathname === '/search') {
            return <SearchSkeleton />;
        }
        if (isNote) {
            return <NoteDetailsSkeleton />;
        }
        if (pathname === '/profile') {
            return <ProfileSkeleton />;
        }
        if (pathname === '/leaderboard') {
            return <LeaderboardSkeleton />;
        }
        if (pathname === '/activity') {
            return <ActivitySkeleton />;
        }
        if (pathname === '/messages') {
            return <MessagesSkeleton />;
        }
        if (isChat) {
            return <ChatRoomSkeleton />;
        }
        if (pathname === '/bounties') {
            return <BountiesSkeleton />;
        }
        if (pathname === '/workspace') {
            return <WorkspaceSkeleton />;
        }
        if (isTool) {
            return <ToolPageSkeleton />;
        }
        if (pathname === '/settings') {
            return <SettingsSkeleton />;
        }
        if (pathname === '/notifications') {
            return <NotificationsSkeleton />;
        }
        if (pathname === '/upload') {
            return <UploadSkeleton />;
        }
        if (pathname === '/credits') {
            return <ManageCreditsSkeleton />;
        }
        return <PageSkeleton />;
    };

    // Note, Chat, Tool, Upload, Credits, and Messages pages manage their own chrome / header
    const hideChrome = embedded || isNote || isChat || isTool || isUpload || isCredits || isMessages;

    return (
        <div
            style={{
                minHeight: embedded ? 'auto' : '100vh',
                background: embedded ? 'transparent' : 'var(--bg-gradient, var(--bg-main))',
                display: 'flex',
                flexDirection: 'column',
                position: 'relative',
                overflowX: 'hidden'
            }}
        >
            {!hideChrome && <NavbarSkeleton />}
            <div
                style={{
                    flex: 1,
                    paddingTop: hideChrome ? 0 : '70px',
                    paddingBottom: hideChrome ? 0 : '80px',
                    width: '100%'
                }}
            >
                {renderPageContent()}
            </div>
            {!hideChrome && <BottomBarSkeleton />}
        </div>
    );
};

export default RouteSkeleton;
