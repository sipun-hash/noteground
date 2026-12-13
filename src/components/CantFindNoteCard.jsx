import React from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Coins, ArrowRight, Sparkles } from 'lucide-react';

const CantFindNoteCard = ({ compact = true, searchQuery = '', style = {} }) => {
    const navigate = useNavigate();

    const handleClick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        navigate('/bounties', { state: searchQuery ? { prefilledTitle: searchQuery } : undefined });
    };

    return (
        <motion.div
            role="article"
            tabIndex={0}
            onClick={handleClick}
            onKeyDown={(e) => { if (e.key === 'Enter') handleClick(e); }}
            layout
            initial={{ opacity: 0, scale: 0.88, y: 25 }}
            whileInView={{ opacity: 1, scale: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{
                duration: 0.5,
                ease: [0.22, 1, 0.36, 1]
            }}
            whileHover={{ y: -8, transition: { duration: 0.2 } }}
            whileTap={{ scale: 0.96 }}
            className="soft-card"
            style={{
                cursor: 'pointer',
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
                textDecoration: 'none',
                color: 'inherit',
                position: 'relative',
                ...style
            }}
        >
            {/* Recessed Thumbnail Area */}
            <div
                className="recessed-container"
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
                    justifyContent: 'center',
                    background: 'radial-gradient(circle at 75% 25%, rgba(168, 85, 247, 0.12) 0%, transparent 60%), radial-gradient(circle at 25% 75%, rgba(99, 102, 241, 0.1) 0%, transparent 60%), #f8fafc'
                }}
            >
                {/* Clean Simulated Document Sheet (Matching NoteCard paper-depth) */}
                <div
                    className="paper-depth"
                    style={{
                        position: 'relative',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: compact ? '110px' : '150px',
                        height: compact ? '138px' : '185px',
                        background: '#ffffff',
                        borderRadius: '6px',
                        border: '1px solid rgba(168, 85, 247, 0.2)',
                        boxShadow: '0 8px 20px -4px rgba(124, 58, 237, 0.1), 0 2px 6px rgba(0, 0, 0, 0.03)',
                        padding: '1rem 0.6rem'
                    }}
                >
                    {/* Glowing Coins Icon Container */}
                    <div
                        style={{
                            width: '46px',
                            height: '46px',
                            borderRadius: '14px',
                            background: 'linear-gradient(135deg, rgba(243, 232, 255, 0.9) 0%, rgba(238, 242, 255, 0.95) 100%)',
                            border: '1px solid rgba(168, 85, 247, 0.25)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: '#7c3aed',
                            boxShadow: '0 4px 12px rgba(124, 58, 237, 0.12)'
                        }}
                    >
                        <Coins size={22} color="#f59e0b" fill="#f59e0b" />
                    </div>

                    {/* Subtle document line skeletons */}
                    <div style={{ width: '45px', height: '3px', background: 'rgba(124, 58, 237, 0.15)', borderRadius: '4px', marginTop: '0.85rem' }} />
                    <div style={{ width: '65px', height: '2.5px', background: 'rgba(0, 0, 0, 0.05)', borderRadius: '4px', marginTop: '0.35rem' }} />
                    <div style={{ width: '35px', height: '2.5px', background: 'rgba(0, 0, 0, 0.04)', borderRadius: '4px', marginTop: '0.3rem' }} />
                </div>
            </div>

            {/* Content Area */}
            <div
                style={{
                    padding: compact ? '0.4rem 0.75rem 0.75rem' : '0.85rem 1rem 1rem',
                    display: 'flex',
                    flexDirection: 'column',
                    flex: 1
                }}
            >
                {/* Meta Row: Subject Badge */}
                <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', marginBottom: '0.4rem' }}>
                    <span
                        style={{
                            background: 'linear-gradient(135deg, #7c3aed 0%, #6366f1 100%)',
                            color: '#fff',
                            padding: '0.2rem 0.6rem',
                            borderRadius: '50px',
                            fontSize: '0.52rem',
                            fontWeight: '700',
                            letterSpacing: '0.5px',
                            whiteSpace: 'nowrap',
                            display: 'inline-block'
                        }}
                    >
                        REQUEST NOTE
                    </span>

                    <div
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            width: '20px',
                            height: '20px',
                            borderRadius: '50%',
                            background: 'rgba(245, 158, 11, 0.1)',
                            border: '1px solid rgba(245, 158, 11, 0.2)',
                            flexShrink: 0
                        }}
                        title="Bounty Reward"
                    >
                        <Coins size={11} fill="#f59e0b" color="#f59e0b" />
                    </div>
                </div>

                {/* Title */}
                <h3
                    style={{
                        fontSize: compact ? '0.8rem' : '0.9rem',
                        fontWeight: '600',
                        lineHeight: 1.3,
                        minHeight: '2.6em',
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                        margin: '0.1rem 0'
                    }}
                >
                    Can't find a study note?
                </h3>

                {/* Footer */}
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
                    <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                        <span
                            style={{
                                fontSize: '0.65rem',
                                color: 'var(--text-muted)',
                                fontWeight: '500',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '3px'
                            }}
                        >
                            <Sparkles size={11} color="#7c3aed" /> Bounty
                        </span>
                    </div>

                    <button
                        onClick={handleClick}
                        className="btn-pill btn-dark"
                        style={{
                            padding: '0.3rem 0.7rem',
                            fontSize: '0.65rem',
                            gap: '3px',
                            background: 'linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%)',
                            color: '#ffffff',
                            border: 'none',
                            display: 'flex',
                            alignItems: 'center'
                        }}
                    >
                        Request <ArrowRight size={11} strokeWidth={2.5} />
                    </button>
                </div>
            </div>
        </motion.div>
    );
};

export default CantFindNoteCard;
