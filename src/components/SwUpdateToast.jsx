import React, { useEffect, useState, useRef, useCallback } from 'react';
import { X, ArrowUpRight } from 'lucide-react';
import { swUpdater } from '../services/swUpdater';
import { DEFAULT_RELEASE_NOTES, normalizeReleaseNotes } from '../data/releaseHighlights';

const SwUpdateToast = () => {
    const [status, setStatus] = useState(() => swUpdater.getState());
    const [showDetails, setShowDetails] = useState(false);
    const [releaseNotes, setReleaseNotes] = useState(DEFAULT_RELEASE_NOTES);
    const [dragY, setDragY] = useState(0);
    const [isDragging, setIsDragging] = useState(false);
    const dragRef = useRef({ active: false, startY: 0, lastY: 0, startTime: 0, pointerId: null });

    useEffect(() => {
        return swUpdater.subscribe(setStatus);
    }, []);

    useEffect(() => {
        if (!status.updateAvailable) return undefined;
        let active = true;
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;

        fetch(`/release-notes.json?t=${Date.now()}`, {
            cache: 'no-store',
            signal: controller?.signal
        })
            .then((res) => (res.ok ? res.json() : null))
            .then((data) => {
                if (active && data) {
                    setReleaseNotes(normalizeReleaseNotes(data));
                }
            })
            .catch(() => {});

        return () => {
            active = false;
            controller?.abort();
        };
    }, [status.updateAvailable]);

    const closeDetails = useCallback(() => {
        dragRef.current.active = false;
        setIsDragging(false);
        setDragY(0);
        setShowDetails(false);
    }, []);

    useEffect(() => {
        if (!showDetails) return undefined;
        const onKeyDown = (e) => {
            if (e.key === 'Escape') closeDetails();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [showDetails, closeDetails]);

    const handleDragPointerDown = (e) => {
        if (typeof window !== 'undefined' && window.innerWidth >= 768) return;
        if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
        if (e.target.closest('button')) return;

        e.currentTarget.setPointerCapture?.(e.pointerId);
        dragRef.current = {
            active: true,
            startY: e.clientY,
            lastY: e.clientY,
            startTime: Date.now(),
            pointerId: e.pointerId
        };
        setIsDragging(true);
    };

    const handleDragPointerMove = (e) => {
        if (!dragRef.current.active) return;
        const dy = e.clientY - dragRef.current.startY;
        dragRef.current.lastY = e.clientY;
        // Slight resistance if pulling upward; free 1:1 tracking downward
        setDragY(dy > 0 ? dy : dy * 0.15);
    };

    const handleDragPointerUp = (e) => {
        if (!dragRef.current.active) return;
        const dy = dragRef.current.lastY - dragRef.current.startY;
        const dt = Math.max(1, Date.now() - dragRef.current.startTime);
        const velocity = dy / dt;

        try {
            if (dragRef.current.pointerId !== null) {
                e.currentTarget.releasePointerCapture?.(dragRef.current.pointerId);
            }
        } catch {
            // Ignore capture errors
        }

        dragRef.current.active = false;
        setIsDragging(false);

        if (dy > 64 || (dy > 24 && velocity > 0.45)) {
            closeDetails();
        } else {
            setDragY(0);
        }
    };

    if (!status.updateAvailable || (status.dismissed && !showDetails)) {
        return null;
    }

    return (
        <>
            <style>{`
                @keyframes swToastEnter {
                    from { opacity: 0; transform: translate(-50%, 10px); }
                    to { opacity: 1; transform: translate(-50%, 0); }
                }

                @keyframes swFadeIn {
                    from { opacity: 0; }
                    to { opacity: 1; }
                }

                @keyframes swSheetUp {
                    from { opacity: 0; transform: translateY(100%); }
                    to { opacity: 1; transform: translateY(0); }
                }

                @keyframes swSidebarIn {
                    from { opacity: 0; transform: translateX(100%); }
                    to { opacity: 1; transform: translateX(0); }
                }

                .sw-toast {
                    position: fixed;
                    bottom: calc(env(safe-area-inset-bottom, 0px) + 74px);
                    left: 50%;
                    transform: translateX(-50%);
                    z-index: 9998;
                    width: max-content;
                    max-width: calc(100vw - 24px);
                    background: linear-gradient(135deg, rgba(255, 255, 255, 0.96) 0%, rgba(246, 248, 255, 0.95) 100%);
                    backdrop-filter: blur(14px);
                    -webkit-backdrop-filter: blur(14px);
                    border: 1px solid rgba(15, 23, 42, 0.08);
                    border-radius: 14px;
                    box-shadow: 0 10px 28px -6px rgba(15, 23, 42, 0.12), 0 2px 6px rgba(15, 23, 42, 0.04);
                    padding: 0.5rem 0.55rem 0.5rem 0.85rem;
                    display: flex;
                    align-items: center;
                    gap: 0.75rem;
                    font-family: var(--font-main, 'Outfit', system-ui, sans-serif);
                    animation: swToastEnter 0.22s ease forwards;
                }

                .sw-toast-status {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.5rem;
                    min-width: 0;
                }

                .sw-status-dot {
                    width: 7px;
                    height: 7px;
                    border-radius: 50%;
                    background: linear-gradient(135deg, #2563eb 0%, #4f46e5 100%);
                    box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.14);
                    flex-shrink: 0;
                }

                .sw-toast-text {
                    font-size: 0.82rem;
                    font-weight: 600;
                    color: #0f172a;
                    white-space: nowrap;
                }

                .sw-toast-actions {
                    display: flex;
                    align-items: center;
                    gap: 0.35rem;
                    flex-shrink: 0;
                }

                .sw-btn-ghost {
                    height: 30px;
                    padding: 0 0.65rem;
                    border-radius: 8px;
                    border: 1px solid #e2e8f0;
                    background: rgba(255, 255, 255, 0.85);
                    color: #334155;
                    font-size: 0.76rem;
                    font-weight: 600;
                    cursor: pointer;
                    transition: background 0.12s ease, border-color 0.12s ease;
                    white-space: nowrap;
                }

                .sw-btn-ghost:hover {
                    background: #ffffff;
                    border-color: #cbd5e1;
                }

                .sw-btn-primary {
                    position: relative;
                    overflow: hidden;
                    height: 31px;
                    padding: 0 0.88rem;
                    border-radius: 9px;
                    border: 1px solid rgba(255, 255, 255, 0.28);
                    background: linear-gradient(135deg, #2563eb 0%, #4f46e5 55%, #7c3aed 100%);
                    color: #ffffff;
                    font-size: 0.76rem;
                    font-weight: 700;
                    letter-spacing: 0.01em;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    gap: 0.35rem;
                    cursor: pointer;
                    box-shadow:
                        0 6px 16px -2px rgba(79, 70, 229, 0.42),
                        0 2px 6px rgba(37, 99, 235, 0.25),
                        inset 0 1px 0 rgba(255, 255, 255, 0.38);
                    transition: transform 0.14s ease, box-shadow 0.14s ease, filter 0.14s ease;
                    white-space: nowrap;
                }

                .sw-btn-primary::after {
                    content: "";
                    position: absolute;
                    top: 0;
                    left: -100%;
                    width: 65%;
                    height: 100%;
                    background: linear-gradient(
                        115deg,
                        transparent 0%,
                        rgba(255, 255, 255, 0.28) 50%,
                        transparent 100%
                    );
                    transform: skewX(-18deg);
                    animation: swButtonSheen 3.8s ease-in-out infinite;
                    pointer-events: none;
                }

                @keyframes swButtonSheen {
                    0%, 62% { left: -100%; }
                    86%, 100% { left: 140%; }
                }

                .sw-btn-primary:hover:not(:disabled) {
                    transform: translateY(-1px);
                    filter: brightness(1.04);
                    box-shadow:
                        0 10px 22px -3px rgba(79, 70, 229, 0.5),
                        0 4px 10px rgba(37, 99, 235, 0.28),
                        inset 0 1px 0 rgba(255, 255, 255, 0.45);
                }

                .sw-btn-primary:active:not(:disabled) {
                    transform: scale(0.985);
                }

                .sw-btn-primary:disabled {
                    opacity: 0.72;
                    cursor: wait;
                }

                .sw-btn-hero {
                    width: 100%;
                    height: 44px;
                    font-size: 0.88rem;
                    border-radius: 12px;
                }

                .sw-btn-close {
                    width: 28px;
                    height: 28px;
                    border-radius: 7px;
                    border: none;
                    background: transparent;
                    color: #64748b;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    transition: background 0.12s ease, color 0.12s ease;
                }

                .sw-btn-close:hover {
                    background: rgba(15, 23, 42, 0.05);
                    color: #0f172a;
                }

                /* Backdrop & Responsive Container (Bottom sheet on mobile, Glass blur sidebar on desktop) */
                .sw-panel-backdrop {
                    position: fixed;
                    inset: 0;
                    z-index: 10002;
                    background: rgba(15, 23, 42, 0.14);
                    backdrop-filter: blur(4px);
                    -webkit-backdrop-filter: blur(4px);
                    display: flex;
                    align-items: flex-end;
                    justify-content: center;
                    animation: swFadeIn 0.18s ease forwards;
                    font-family: var(--font-main, 'Outfit', system-ui, sans-serif);
                }

                .sw-panel {
                    width: 100%;
                    max-height: 80vh;
                    background: linear-gradient(180deg, rgba(255, 255, 255, 0.92) 0%, rgba(248, 250, 252, 0.9) 100%);
                    backdrop-filter: blur(24px) saturate(160%);
                    -webkit-backdrop-filter: blur(24px) saturate(160%);
                    border-top: 1px solid rgba(15, 23, 42, 0.08);
                    border-radius: 20px 20px 0 0;
                    box-shadow: 0 -12px 36px rgba(15, 23, 42, 0.12);
                    display: flex;
                    flex-direction: column;
                    overflow: hidden;
                    animation: swSheetUp 0.24s cubic-bezier(0.22, 1, 0.36, 1) forwards;
                    padding-bottom: env(safe-area-inset-bottom, 0px);
                }

                .sw-panel-drag-zone {
                    touch-action: none;
                    cursor: grab;
                    user-select: none;
                }

                .sw-panel-drag-zone.is-dragging {
                    cursor: grabbing;
                }

                .sw-panel-handle {
                    width: 44px;
                    height: 4px;
                    border-radius: 999px;
                    background: rgba(15, 23, 42, 0.18);
                    margin: 0.65rem auto 0.2rem;
                    transition: background 0.14s ease, width 0.14s ease;
                }

                .sw-panel-drag-zone.is-dragging .sw-panel-handle {
                    background: rgba(79, 70, 229, 0.45);
                    width: 52px;
                }

                .sw-panel-head {
                    padding: 0.9rem 1.25rem 0.85rem;
                    border-bottom: 1px solid rgba(15, 23, 42, 0.06);
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.75rem;
                }

                .sw-panel-title-wrap {
                    display: flex;
                    align-items: baseline;
                    gap: 0.5rem;
                }

                .sw-panel-title {
                    margin: 0;
                    font-size: 1rem;
                    font-weight: 700;
                    color: #0f172a;
                    letter-spacing: -0.01em;
                }

                .sw-panel-ver {
                    font-size: 0.75rem;
                    font-weight: 500;
                    color: #64748b;
                }

                .sw-panel-list {
                    flex: 1;
                    overflow-y: auto;
                    padding: 0.35rem 1.25rem;
                }

                .sw-panel-item {
                    display: flex;
                    align-items: flex-start;
                    gap: 0.75rem;
                    padding: 0.85rem 0;
                    border-bottom: 1px solid rgba(15, 23, 42, 0.06);
                }

                .sw-panel-item:last-child {
                    border-bottom: none;
                }

                .sw-item-dot {
                    width: 6px;
                    height: 6px;
                    border-radius: 50%;
                    background: #3b82f6;
                    margin-top: 0.44rem;
                    flex-shrink: 0;
                }

                .sw-item-title {
                    font-size: 0.86rem;
                    font-weight: 600;
                    color: #0f172a;
                    line-height: 1.35;
                }

                .sw-item-desc {
                    margin: 0.2rem 0 0;
                    font-size: 0.77rem;
                    color: #64748b;
                    line-height: 1.45;
                }

                .sw-panel-foot {
                    padding: 0.85rem 1.25rem 1.05rem;
                    border-top: 1px solid rgba(15, 23, 42, 0.06);
                    display: flex;
                    align-items: center;
                }

                @media (min-width: 768px) {
                    .sw-panel-drag-zone {
                        cursor: default;
                        touch-action: auto;
                    }
                    .sw-panel-backdrop {
                        align-items: stretch;
                        justify-content: flex-end;
                    }

                    .sw-panel {
                        width: 380px;
                        max-width: 90vw;
                        height: 100%;
                        max-height: 100vh;
                        border-radius: 0;
                        border-top: none;
                        border-left: 1px solid rgba(15, 23, 42, 0.08);
                        background: linear-gradient(180deg, rgba(255, 255, 255, 0.84) 0%, rgba(248, 250, 252, 0.8) 100%);
                        backdrop-filter: blur(26px) saturate(165%);
                        -webkit-backdrop-filter: blur(26px) saturate(165%);
                        box-shadow: -16px 0 40px rgba(15, 23, 42, 0.08);
                        animation: swSidebarIn 0.22s cubic-bezier(0.22, 1, 0.36, 1) forwards;
                    }

                    .sw-panel-handle {
                        display: none;
                    }

                    .sw-panel-head {
                        padding: 1.2rem 1.35rem 1rem;
                    }

                    .sw-panel-list {
                        padding: 0.5rem 1.35rem;
                    }

                    .sw-panel-foot {
                        padding: 0.95rem 1.35rem;
                    }
                }
            `}</style>

            {!status.dismissed && (
                <div className="sw-toast" role="status" aria-live="polite">
                    <div className="sw-toast-status">
                        <span className="sw-status-dot" aria-hidden="true" />
                        <span className="sw-toast-text">New version ready</span>
                    </div>

                    <div className="sw-toast-actions">
                        <button
                            type="button"
                            className="sw-btn-ghost"
                            onClick={() => setShowDetails(true)}
                            aria-haspopup="dialog"
                            aria-expanded={showDetails}
                        >
                            Learn
                        </button>

                        <button
                            type="button"
                            className="sw-btn-primary"
                            onClick={() => swUpdater.applyUpdate()}
                            disabled={status.updating}
                        >
                            {status.updating ? 'Updating...' : 'Update'}
                        </button>

                        <button
                            type="button"
                            className="sw-btn-close"
                            onClick={() => swUpdater.dismissUpdate()}
                            aria-label="Dismiss update notification"
                        >
                            <X size={15} />
                        </button>
                    </div>
                </div>
            )}

            {showDetails && (
                <div
                    className="sw-panel-backdrop"
                    style={dragY > 0 ? { opacity: Math.max(0.25, 1 - dragY / 280) } : undefined}
                    onClick={closeDetails}
                >
                    <aside
                        className="sw-panel"
                        role="dialog"
                        aria-modal="true"
                        aria-label="Release updates"
                        style={dragY !== 0 || isDragging ? {
                            transform: `translateY(${dragY}px)`,
                            animation: 'none',
                            transition: isDragging ? 'none' : 'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)'
                        } : undefined}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div
                            className={`sw-panel-drag-zone ${isDragging ? 'is-dragging' : ''}`}
                            onPointerDown={handleDragPointerDown}
                            onPointerMove={handleDragPointerMove}
                            onPointerUp={handleDragPointerUp}
                            onPointerCancel={handleDragPointerUp}
                        >
                            <div className="sw-panel-handle" aria-hidden="true" />

                            <div className="sw-panel-head">
                                <div className="sw-panel-title-wrap">
                                    <h3 className="sw-panel-title">{releaseNotes.title}</h3>
                                    {releaseNotes.version && releaseNotes.version !== 'Latest' && (
                                        <span className="sw-panel-ver">v{releaseNotes.version}</span>
                                    )}
                                </div>
                                <button
                                    type="button"
                                    className="sw-btn-close"
                                    onClick={closeDetails}
                                    aria-label="Close release notes"
                                >
                                    <X size={17} />
                                </button>
                            </div>
                        </div>

                        <div className="sw-panel-list">
                            {releaseNotes.points.map((point) => (
                                <div key={point.id} className="sw-panel-item">
                                    <span className="sw-item-dot" aria-hidden="true" />
                                    <div style={{ minWidth: 0, flex: 1 }}>
                                        <div className="sw-item-title">{point.title}</div>
                                        {point.description && (
                                            <p className="sw-item-desc">{point.description}</p>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>

                        <div className="sw-panel-foot">
                            <button
                                type="button"
                                className="sw-btn-primary sw-btn-hero"
                                onClick={() => swUpdater.applyUpdate()}
                                disabled={status.updating}
                            >
                                <span>{status.updating ? 'Updating app...' : 'Update & reload'}</span>
                                {!status.updating && <ArrowUpRight size={16} strokeWidth={2.3} />}
                            </button>
                        </div>
                    </aside>
                </div>
            )}
        </>
    );
};

export default SwUpdateToast;
