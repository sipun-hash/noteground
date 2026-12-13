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
 * Skeleton that matches NoteCard.jsx geometry
 */
export const NoteCardSkeleton = ({ compact = false }) => {
    return (
        <div
            className="soft-card"
            style={{
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
                cursor: 'default'
            }}
        >
            {/* Recessed Thumbnail */}
            <div
                className="recessed-container skeleton-recessed"
                style={{
                    height: compact ? '160px' : '230px',
                    margin: '0.75rem 0.75rem 0',
                    borderRadius: '18px',
                    flexShrink: 0,
                    padding: '0.75rem',
                    position: 'relative',
                    overflow: 'hidden',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                }}
            >
                <div
                    className="skeleton"
                    style={{
                        width: '75%',
                        height: '80%',
                        borderRadius: '6px'
                    }}
                />
            </div>

            {/* Content Area */}
            <div
                style={{
                    padding: compact ? '0.6rem 0.75rem 0.75rem' : '0.85rem 1rem 1rem',
                    display: 'flex',
                    flexDirection: 'column',
                    flex: 1
                }}
            >
                {/* Meta Row: Subject Badge */}
                <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', marginBottom: '0.6rem' }}>
                    <div className="skeleton skeleton-pill" style={{ width: '70px', height: '18px' }} />
                    <div className="skeleton skeleton-circle" style={{ width: '18px', height: '18px' }} />
                </div>

                {/* Title (2 Lines) */}
                <div style={{ marginBottom: '0.75rem', minHeight: '2.4em', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div className="skeleton skeleton-text" style={{ width: '90%', height: '14px' }} />
                    <div className="skeleton skeleton-text" style={{ width: '60%', height: '12px' }} />
                </div>

                {/* Footer: Date & Stats */}
                <div
                    style={{
                        marginTop: 'auto',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        paddingTop: '0.75rem',
                        borderTop: '1px solid rgba(0,0,0,0.03)'
                    }}
                >
                    <div className="skeleton skeleton-text" style={{ width: '65px', height: '11px' }} />
                    <div className="skeleton skeleton-circle" style={{ width: '22px', height: '22px' }} />
                </div>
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
 * Home Page Skeleton
 */
export const HomeSkeleton = () => {
    return (
        <div className="container" style={{ padding: '1rem 1rem 5rem', maxWidth: '1280px', margin: '0 auto' }}>
            {/* Search Bar Skeleton */}
            <div
                style={{
                    maxWidth: '650px',
                    margin: '0 auto 1.5rem',
                    height: '52px',
                    borderRadius: '50px',
                    padding: '0.5rem 1.25rem',
                    background: 'var(--bg-main)',
                    boxShadow: 'var(--shadow-inset)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.75rem'
                }}
            >
                <div className="skeleton skeleton-circle" style={{ width: '22px', height: '22px' }} />
                <div className="skeleton skeleton-text" style={{ width: '180px', height: '14px' }} />
            </div>

            {/* Category Pills Row Skeleton */}
            <div style={{ display: 'flex', gap: '0.6rem', overflowX: 'hidden', marginBottom: '1.75rem', paddingBottom: '0.25rem' }}>
                {[80, 95, 70, 110, 85, 90, 100].map((w, i) => (
                    <div key={i} className="skeleton skeleton-pill" style={{ width: `${w}px`, height: '34px', flexShrink: 0 }} />
                ))}
            </div>

            {/* Filter & Action bar */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
                <div className="skeleton skeleton-text" style={{ width: '120px', height: '16px' }} />
                <div className="skeleton skeleton-pill" style={{ width: '80px', height: '30px' }} />
            </div>

            {/* Notes Grid Skeleton */}
            <div className="notes-grid">
                {[...Array(8)].map((_, i) => (
                    <NoteCardSkeleton key={i} compact={true} />
                ))}
            </div>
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
 * Note Details Page Skeleton
 */
export const NoteDetailsSkeleton = () => {
    return (
        <div style={{ width: '100%', maxWidth: '100vw', overflowX: 'hidden', position: 'relative' }}>
            {/* Header bar */}
            <div
                style={{
                    position: 'sticky',
                    top: 0,
                    zIndex: 100,
                    background: 'rgba(255, 255, 255, 0.85)',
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
                        background: 'var(--bg-main)',
                        boxShadow: 'var(--shadow-inset)',
                        padding: '0 1rem',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem'
                    }}
                >
                    <div className="skeleton skeleton-circle" style={{ width: '16px', height: '16px' }} />
                    <div className="skeleton skeleton-text" style={{ width: '130px', height: '12px' }} />
                </div>
                <div className="skeleton skeleton-circle" style={{ width: '36px', height: '36px' }} />
            </div>

            {/* Main Note Layout */}
            <main className="container note-details-container" style={{ paddingTop: '1.5rem', paddingBottom: '5rem' }}>
                <div className="note-details-grid">
                    {/* Left Column: Document Preview Slider */}
                    <div className="preview-column">
                        <div
                            className="skeleton"
                            style={{
                                width: '100%',
                                aspectRatio: '1/1.414',
                                maxWidth: '420px',
                                margin: '0 auto',
                                borderRadius: '16px',
                                boxShadow: '0 4px 12px rgba(0, 0, 0, 0.04)'
                            }}
                        />
                    </div>

                    {/* Right Column: Metadata & Actions */}
                    <div className="meta-column" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                        {/* Subject & Category Pills */}
                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                            <div className="skeleton skeleton-pill" style={{ width: '80px', height: '24px' }} />
                            <div className="skeleton skeleton-pill" style={{ width: '60px', height: '24px' }} />
                        </div>

                        {/* Title & Subtitle */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            <div className="skeleton skeleton-title" style={{ width: '90%', height: '28px' }} />
                            <div className="skeleton skeleton-text" style={{ width: '55%', height: '18px' }} />
                        </div>

                        {/* Description Lines */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            <div className="skeleton skeleton-text" style={{ width: '100%', height: '12px' }} />
                            <div className="skeleton skeleton-text" style={{ width: '95%', height: '12px' }} />
                            <div className="skeleton skeleton-text" style={{ width: '75%', height: '12px' }} />
                        </div>

                        {/* Stats Box */}
                        <div
                            className="soft-card"
                            style={{
                                padding: '1rem',
                                display: 'flex',
                                justifyContent: 'space-around'
                            }}
                        >
                            {[...Array(3)].map((_, i) => (
                                <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
                                    <div className="skeleton skeleton-text" style={{ width: '40px', height: '16px' }} />
                                    <div className="skeleton skeleton-text" style={{ width: '50px', height: '10px' }} />
                                </div>
                            ))}
                        </div>

                        {/* Download CTA Button */}
                        <div className="skeleton skeleton-pill" style={{ width: '100%', height: '50px' }} />

                        {/* Action buttons row */}
                        <div style={{ display: 'flex', gap: '0.75rem' }}>
                            <div className="skeleton skeleton-pill" style={{ flex: 1, height: '40px' }} />
                            <div className="skeleton skeleton-pill" style={{ flex: 1, height: '40px' }} />
                        </div>

                        {/* Uploader Card */}
                        <div
                            className="soft-card"
                            style={{
                                padding: '0.85rem 1rem',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.85rem'
                            }}
                        >
                            <div className="skeleton skeleton-circle" style={{ width: '42px', height: '42px' }} />
                            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                <div className="skeleton skeleton-text" style={{ width: '110px', height: '14px' }} />
                                <div className="skeleton skeleton-text" style={{ width: '70px', height: '10px' }} />
                            </div>
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
};

/**
 * Profile Page Skeleton
 */
export const ProfileSkeleton = () => {
    return (
        <div className="container" style={{ padding: '1rem 1rem 5rem', maxWidth: '1000px', margin: '0 auto' }}>
            {/* Profile Hero Card */}
            <div
                className="soft-card"
                style={{
                    padding: '2rem 1.5rem',
                    marginBottom: '1.5rem',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '1rem'
                }}
            >
                <div className="skeleton skeleton-circle" style={{ width: '90px', height: '90px' }} />
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', width: '100%' }}>
                    <div className="skeleton skeleton-title" style={{ width: '180px', height: '22px' }} />
                    <div className="skeleton skeleton-text" style={{ width: '140px', height: '12px' }} />
                    <div className="skeleton skeleton-pill" style={{ width: '90px', height: '22px', marginTop: '4px' }} />
                </div>

                {/* 4 Stats Counters */}
                <div
                    style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(4, 1fr)',
                        gap: '0.75rem',
                        width: '100%',
                        maxWidth: '550px',
                        marginTop: '0.75rem',
                        padding: '1rem',
                        background: 'var(--bg-main)',
                        borderRadius: '18px',
                        boxShadow: 'var(--shadow-inset)'
                    }}
                >
                    {[...Array(4)].map((_, i) => (
                        <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
                            <div className="skeleton skeleton-text" style={{ width: '35px', height: '18px' }} />
                            <div className="skeleton skeleton-text" style={{ width: '45px', height: '10px' }} />
                        </div>
                    ))}
                </div>
            </div>

            {/* Profile Tabs */}
            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem' }}>
                {[90, 80, 100, 75].map((w, i) => (
                    <div key={i} className="skeleton skeleton-pill" style={{ width: `${w}px`, height: '36px' }} />
                ))}
            </div>

            {/* Grid of Note Cards */}
            <div className="notes-grid">
                {[...Array(6)].map((_, i) => (
                    <NoteCardSkeleton key={i} compact={true} />
                ))}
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
