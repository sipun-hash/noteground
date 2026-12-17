import React from 'react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

/**
 * Shared compact action promo card rendered inside .notes-grid alongside NoteCard.
 * Keeps identical 140px/176px visual well height, 2-column mobile width safety, and layered depth UI.
 */
const GridActionCard = ({
    to,
    linkState,
    compact = true,
    style = {},
    badgeLabel,
    badgeBg,
    badgeColor,
    badgeBorder,
    headerRightIcon: HeaderRightIcon,
    headerRightColor,
    headerRightBg,
    headerRightTitle,
    title,
    subtitle,
    footerIcon: FooterIcon,
    footerLabel,
    ctaLabel,
    ctaGradient,
    ctaShadow,
    wellGradient,
    wellBorder,
    wellShadow,
    previewBadgeText,
    previewBadgeColor,
    previewBadgeBg,
    previewIcon: PreviewIcon,
    previewIconColor,
    previewChipText
}) => {
    return (
        <Link
            to={to}
            state={linkState}
            style={{
                textDecoration: 'none',
                color: 'inherit',
                display: 'flex',
                flexDirection: 'column',
                minWidth: 0,
                width: '100%',
                ...style
            }}
        >
            <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                    duration: 0.25,
                    ease: [0.22, 1, 0.36, 1]
                }}
                whileHover={{ y: -6, transition: { duration: 0.2 } }}
                whileTap={{ scale: 0.98 }}
                className="soft-card"
                style={{
                    cursor: 'pointer',
                    overflow: 'hidden',
                    display: 'flex',
                    flexDirection: 'column',
                    flex: 1,
                    minWidth: 0,
                    width: '100%',
                    boxSizing: 'border-box',
                    position: 'relative'
                }}
            >
                {/* Tinted Depth Preview Well (matches NoteCard thumbnail height) */}
                <div
                    style={{
                        height: compact ? '140px' : '176px',
                        margin: compact ? '0.5rem 0.5rem 0' : '0.6rem 0.6rem 0',
                        borderRadius: '14px',
                        flexShrink: 0,
                        padding: '0.65rem',
                        position: 'relative',
                        overflow: 'hidden',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: wellGradient,
                        border: `1px solid ${wellBorder}`,
                        boxShadow: wellShadow
                    }}
                >
                    <div
                        style={{
                            width: '100%',
                            maxWidth: compact ? '138px' : '168px',
                            background: '#ffffff',
                            borderRadius: '12px',
                            padding: compact ? '0.65rem 0.7rem' : '0.8rem 0.85rem',
                            border: '1px solid rgba(15, 23, 42, 0.06)',
                            boxShadow: '0 8px 20px -6px rgba(15, 23, 42, 0.12), 0 2px 6px rgba(15, 23, 42, 0.04)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.45rem'
                        }}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' }}>
                            <span style={{
                                fontSize: '0.52rem',
                                fontWeight: '700',
                                padding: '2px 6px',
                                borderRadius: '999px',
                                background: previewBadgeBg,
                                color: previewBadgeColor,
                                letterSpacing: '0.3px',
                                textTransform: 'uppercase'
                            }}>
                                {previewBadgeText}
                            </span>
                            {previewChipText && (
                                <span style={{
                                    fontSize: '0.54rem',
                                    fontWeight: '650',
                                    color: previewIconColor
                                }}>
                                    {previewChipText}
                                </span>
                            )}
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', paddingTop: '0.15rem' }}>
                            <PreviewIcon size={compact ? 18 : 20} strokeWidth={2} color={previewIconColor} style={{ flexShrink: 0 }} />
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: 1, minWidth: 0 }}>
                                <div style={{ height: '4px', width: '82%', borderRadius: '4px', background: 'rgba(15, 23, 42, 0.12)' }} />
                                <div style={{ height: '3.5px', width: '58%', borderRadius: '4px', background: 'rgba(15, 23, 42, 0.07)' }} />
                            </div>
                        </div>
                    </div>
                </div>

                {/* Content Area */}
                <div
                    style={{
                        padding: compact ? '0.45rem 0.6rem 0.35rem' : '0.55rem 0.75rem 0.4rem',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.24rem',
                        flex: 1,
                        minWidth: 0
                    }}
                >
                    <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center', justifyContent: 'space-between', minWidth: 0 }}>
                        <span
                            style={{
                                background: badgeBg,
                                color: badgeColor,
                                border: `1px solid ${badgeBorder}`,
                                padding: '0.14rem 0.48rem',
                                borderRadius: '50px',
                                fontSize: '0.52rem',
                                fontWeight: '700',
                                letterSpacing: '0.4px',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                display: 'inline-block'
                            }}
                        >
                            {badgeLabel}
                        </span>

                        {HeaderRightIcon && (
                            <span
                                title={headerRightTitle}
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    width: '20px',
                                    height: '20px',
                                    borderRadius: '50%',
                                    background: headerRightBg,
                                    flexShrink: 0
                                }}
                            >
                                <HeaderRightIcon size={11} color={headerRightColor} />
                            </span>
                        )}
                    </div>

                    <h3
                        style={{
                            fontSize: compact ? '0.76rem' : '0.86rem',
                            fontWeight: '650',
                            lineHeight: 1.25,
                            color: 'var(--text-main)',
                            margin: '0.08rem 0 0',
                            overflowWrap: 'anywhere'
                        }}
                    >
                        {title}
                    </h3>
                    {subtitle && (
                        <p
                            style={{
                                fontSize: compact ? '0.64rem' : '0.7rem',
                                fontWeight: '450',
                                color: 'var(--text-muted)',
                                lineHeight: 1.3,
                                margin: 0,
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis'
                            }}
                        >
                            {subtitle}
                        </p>
                    )}
                </div>

                {/* Compact Footer */}
                <div
                    style={{
                        marginTop: 'auto',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '0.35rem',
                        minWidth: 0,
                        padding: compact ? '0.4rem 0.6rem 0.5rem' : '0.48rem 0.75rem 0.6rem',
                        borderTop: '1px solid rgba(0,0,0,0.04)'
                    }}
                >
                    <span
                        style={{
                            fontSize: '0.62rem',
                            color: 'var(--text-muted)',
                            fontWeight: '500',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '3px',
                            minWidth: 0,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap'
                        }}
                    >
                        <FooterIcon size={11} color={badgeColor} style={{ flexShrink: 0 }} />
                        <span>{footerLabel}</span>
                    </span>

                    <span
                        className="btn-pill"
                        style={{
                            padding: '0.28rem 0.65rem',
                            fontSize: '0.64rem',
                            fontWeight: '600',
                            gap: '3px',
                            background: ctaGradient,
                            color: '#ffffff',
                            border: 'none',
                            display: 'inline-flex',
                            alignItems: 'center',
                            boxShadow: ctaShadow,
                            flexShrink: 0
                        }}
                    >
                        {ctaLabel} <ArrowRight size={11} strokeWidth={2.3} />
                    </span>
                </div>
            </motion.div>
        </Link>
    );
};

export default GridActionCard;
