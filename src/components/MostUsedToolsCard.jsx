import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
    ArrowRight,
    ChevronLeft,
    ChevronRight,
    Sparkles
} from 'lucide-react';
import { createFastTouchNavProps } from '../utils/mobileNav';
import { MOST_USED_TOOLS } from '../utils/mostUsedTools';

const TOOLS_PER_STACK_PAGE = 3;

/**
 * Compact NoteCard-matched stacked tools card rendered in wide desktop grids
 * to fill the open trailing slot with interactive Most Used PDF Tools.
 */
const MostUsedToolsCard = () => {
    const navigate = useNavigate();
    const totalPages = Math.ceil(MOST_USED_TOOLS.length / TOOLS_PER_STACK_PAGE);
    const [stackPage, setStackPage] = useState(0);

    const visibleTools = MOST_USED_TOOLS.slice(
        stackPage * TOOLS_PER_STACK_PAGE,
        stackPage * TOOLS_PER_STACK_PAGE + TOOLS_PER_STACK_PAGE
    );

    const handleCycleStack = (delta) => {
        setStackPage((prev) => (prev + delta + totalPages) % totalPages);
    };

    return (
        <aside className="tools-stack-shell" aria-label="Most Used PDF Tools">
            {/* Layered card-stack backing plates matching NoteCard corner geometry */}
            <div className="tools-stack-layer tools-stack-layer-back" aria-hidden="true" />
            <div className="tools-stack-layer tools-stack-layer-mid" aria-hidden="true" />

            <div className="soft-card tools-stack-front">
                {/* Recessed Violet Stack Showcase Well (140px height matches compact NoteCard) */}
                <div className="tools-stack-well">
                    {visibleTools.map((tool) => {
                        const targetPath = `/workspace/${tool.id}`;
                        const Icon = tool.icon;

                        return (
                            <Link
                                key={tool.id}
                                to={targetPath}
                                {...createFastTouchNavProps(navigate, targetPath)}
                                className="tools-stack-item"
                            >
                                <Icon
                                    size={14}
                                    strokeWidth={2.2}
                                    style={{ color: tool.color, flexShrink: 0 }}
                                    aria-hidden="true"
                                />
                                <span className="tools-stack-item-title">{tool.title}</span>
                                <ArrowRight
                                    size={11}
                                    strokeWidth={2.3}
                                    className="tools-stack-item-arrow"
                                    aria-hidden="true"
                                />
                            </Link>
                        );
                    })}
                </div>

                {/* Content Area (matches NoteCard compact density) */}
                <div className="tools-stack-body">
                    <div className="tools-stack-meta-row">
                        <span className="tools-stack-badge">PDF TOOLS</span>

                        <div className="tools-stack-pager" role="group" aria-label="Switch tool stack page">
                            <button
                                type="button"
                                onClick={() => handleCycleStack(-1)}
                                className="tools-stack-pager-btn"
                                title="Previous tools"
                                aria-label="Previous tools"
                            >
                                <ChevronLeft size={11} strokeWidth={2.4} />
                            </button>
                            <span className="tools-stack-pager-count">
                                {stackPage + 1}/{totalPages}
                            </span>
                            <button
                                type="button"
                                onClick={() => handleCycleStack(1)}
                                className="tools-stack-pager-btn"
                                title="Next tools"
                                aria-label="Next tools"
                            >
                                <ChevronRight size={11} strokeWidth={2.4} />
                            </button>
                        </div>
                    </div>

                    <h3 className="tools-stack-title">Most Used PDF Tools</h3>
                </div>

                {/* Compact Footer (matches NoteCard footer height & CTA alignment) */}
                <div className="tools-stack-footer">
                    <span className="tools-stack-meta">
                        <Sparkles size={10} color="#7c3aed" style={{ flexShrink: 0 }} aria-hidden="true" />
                        <span>6 Quick • Free</span>
                    </span>

                    <Link
                        to="/workspace"
                        {...createFastTouchNavProps(navigate, '/workspace')}
                        className="btn-pill tools-stack-cta"
                    >
                        <span>All 15</span>
                        <ArrowRight size={10} strokeWidth={2.5} aria-hidden="true" />
                    </Link>
                </div>
            </div>

            <style>{`
                .tools-stack-shell {
                    position: relative;
                    width: 100%;
                    min-width: 0;
                    display: flex;
                    flex-direction: column;
                }
                .tools-stack-layer {
                    position: absolute;
                    inset: 0;
                    border-radius: var(--radius-card);
                    pointer-events: none;
                    transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.24s ease;
                }
                .tools-stack-layer-back {
                    z-index: 0;
                    background: linear-gradient(135deg, #ede9fe 0%, #ddd6fe 100%);
                    border: 1px solid rgba(124, 58, 237, 0.16);
                    transform: translate(7px, 7px);
                    opacity: 0.85;
                }
                .tools-stack-layer-mid {
                    z-index: 1;
                    background: linear-gradient(135deg, #f5f3ff 0%, #ede9fe 100%);
                    border: 1px solid rgba(124, 58, 237, 0.2);
                    transform: translate(3.5px, 3.5px);
                    box-shadow: 0 6px 14px -8px rgba(124, 58, 237, 0.22);
                }
                .tools-stack-front {
                    position: relative;
                    z-index: 2;
                    display: flex;
                    flex-direction: column;
                    flex: 1;
                    min-width: 0;
                    width: 100%;
                    overflow: hidden;
                    box-sizing: border-box;
                    background: linear-gradient(180deg, #ffffff 0%, #faf8ff 100%);
                    transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.22s ease;
                }
                .tools-stack-shell:hover .tools-stack-front {
                    transform: translateY(-4px);
                    box-shadow: 0 14px 26px -10px rgba(124, 58, 237, 0.22), var(--shadow-light);
                }
                .tools-stack-shell:hover .tools-stack-layer-mid {
                    transform: translate(4.5px, 3px);
                }
                .tools-stack-shell:hover .tools-stack-layer-back {
                    transform: translate(9px, 7px);
                }
                .tools-stack-well {
                    height: 140px;
                    margin: 0.5rem 0.5rem 0;
                    border-radius: 14px;
                    flex-shrink: 0;
                    padding: 0.45rem;
                    background: linear-gradient(135deg, #f5f3ff 0%, #ede9fe 55%, #e9d5ff 100%);
                    border: 1px solid rgba(124, 58, 237, 0.14);
                    box-shadow: inset 0 3px 8px rgba(124, 58, 237, 0.08), inset 0 -2px 6px rgba(255, 255, 255, 0.8);
                    display: flex;
                    flex-direction: column;
                    justify-content: space-between;
                    gap: 0.34rem;
                    overflow: hidden;
                }
                .tools-stack-item {
                    display: flex;
                    align-items: center;
                    gap: 0.45rem;
                    min-width: 0;
                    padding: 0.36rem 0.55rem;
                    border-radius: 10px;
                    background: linear-gradient(180deg, #ffffff 0%, #fcfaff 100%);
                    border: 1px solid rgba(124, 58, 237, 0.13);
                    box-shadow: 0 2px 5px rgba(124, 58, 237, 0.07), inset 0 1px 0 rgba(255, 255, 255, 0.95);
                    text-decoration: none;
                    color: inherit;
                    transition: transform 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;
                    flex: 1;
                }
                .tools-stack-item:hover {
                    transform: translateX(2px);
                    border-color: rgba(124, 58, 237, 0.32);
                    box-shadow: 0 4px 10px -2px rgba(124, 58, 237, 0.16);
                }
                .tools-stack-item-title {
                    flex: 1;
                    min-width: 0;
                    font-size: 0.72rem;
                    font-weight: 700;
                    color: #0f172a;
                    line-height: 1.15;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }
                .tools-stack-item-arrow {
                    color: #94a3b8;
                    flex-shrink: 0;
                    transition: transform 0.16s ease, color 0.16s ease;
                }
                .tools-stack-item:hover .tools-stack-item-arrow {
                    color: #7c3aed;
                    transform: translateX(2px);
                }
                .tools-stack-body {
                    padding: 0.45rem 0.6rem 0.35rem;
                    display: flex;
                    flex-direction: column;
                    gap: 0.28rem;
                    flex: 1;
                    min-width: 0;
                }
                .tools-stack-meta-row {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.35rem;
                    min-width: 0;
                }
                .tools-stack-badge {
                    background: linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%);
                    color: #ffffff;
                    padding: 0.16rem 0.5rem;
                    border-radius: 50px;
                    font-size: 0.52rem;
                    font-weight: 700;
                    letter-spacing: 0.45px;
                    white-space: nowrap;
                    line-height: 1.25;
                }
                .tools-stack-pager {
                    display: inline-flex;
                    align-items: center;
                    gap: 2px;
                    background: rgba(124, 58, 237, 0.08);
                    border: 1px solid rgba(124, 58, 237, 0.16);
                    border-radius: 999px;
                    padding: 1px 3px;
                    flex-shrink: 0;
                }
                .tools-stack-pager-btn {
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    width: 17px;
                    height: 17px;
                    border-radius: 50%;
                    color: #6d28d9;
                    background: transparent;
                    transition: background 0.15s ease;
                }
                .tools-stack-pager-btn:hover {
                    background: rgba(124, 58, 237, 0.14);
                }
                .tools-stack-pager-count {
                    font-size: 0.58rem;
                    font-weight: 750;
                    color: #5b21b6;
                    padding: 0 2px;
                    line-height: 1;
                }
                .tools-stack-title {
                    font-size: 0.76rem;
                    font-weight: 650;
                    line-height: 1.25;
                    color: var(--text-main);
                    margin: 0;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }
                .tools-stack-footer {
                    margin-top: auto;
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    gap: 0.35rem;
                    min-width: 0;
                    padding: 0.4rem 0.6rem 0.5rem;
                    border-top: 1px solid rgba(0, 0, 0, 0.04);
                }
                .tools-stack-meta {
                    display: inline-flex;
                    align-items: center;
                    gap: 4px;
                    font-size: 0.64rem;
                    color: var(--text-muted);
                    font-weight: 500;
                    white-space: nowrap;
                    min-width: 0;
                }
                .tools-stack-cta {
                    display: inline-flex;
                    align-items: center;
                    gap: 3px;
                    padding: 0.28rem 0.62rem;
                    font-size: 0.64rem;
                    font-weight: 700;
                    color: #ffffff;
                    background: linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%);
                    border: 1px solid rgba(255, 255, 255, 0.18);
                    box-shadow: 0 4px 10px rgba(124, 58, 237, 0.26);
                    text-decoration: none;
                    white-space: nowrap;
                    flex-shrink: 0;
                    transition: transform 0.16s ease, box-shadow 0.16s ease;
                }
                .tools-stack-cta:hover {
                    transform: translateY(-1px);
                    box-shadow: 0 6px 14px rgba(124, 58, 237, 0.34);
                }
            `}</style>
        </aside>
    );
};

export default MostUsedToolsCard;
