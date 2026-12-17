import SEO from '../../components/SEO';
import { buildToolStructuredData } from '../../utils/seoSchemas';
import React, { useState, useRef, useEffect, useLayoutEffect, useMemo, useCallback } from 'react';
import {
    ChevronLeft, ChevronRight, Upload, ZoomIn, ZoomOut,
    RotateCw, Download, Lock, AlertCircle, Maximize2, Minimize2,
    PanelLeft, Sun, Moon, BookOpen, ScrollText, Search, Printer,
    SlidersHorizontal, X, Contrast, Columns, Eye, Bookmark, AlignLeft,
    Copy, Check, HardDrive, Trash2, Highlighter, PenTool, StickyNote,
    Undo2, Send, Sparkles
} from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
    getPendingLaunchedPdf,
    clearPendingLaunchedPdf,
    subscribeLaunchedPdf,
    consumeSharedPdfFromCache
} from '../../services/pdfLaunchHandler';
import {
    getOfflineNote,
    listOfflineNotes,
    removeOfflineNote,
    toOfflineFile
} from '../../services/offlineLibrary';
import { consumeHandoffFiles } from '../../services/toolHandoffStore';
import ToolChainActions from '../../components/ToolChainActions';
import {
    HIGHLIGHT_COLORS,
    screenNormToPdfNorm,
    pdfNormToScreenNorm,
    normalizeRectToPdf,
    countTotalAnnotations,
    flattenAnnotationsToPdfBytes
} from '../../utils/pdfAnnotator';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const PREFS_STORAGE_KEY = 'noteground_pv_prefs';
const DOCS_STORAGE_KEY = 'noteground_pv_docs';

const readSavedPrefs = () => {
    try {
        const raw = localStorage.getItem(PREFS_STORAGE_KEY);
        if (!raw) return {};
        return JSON.parse(raw) || {};
    } catch {
        return {};
    }
};

const readDocStore = () => {
    try {
        const raw = localStorage.getItem(DOCS_STORAGE_KEY);
        if (!raw) return {};
        return JSON.parse(raw) || {};
    } catch {
        return {};
    }
};

const writeDocStore = (store) => {
    try {
        localStorage.setItem(DOCS_STORAGE_KEY, JSON.stringify(store));
    } catch {
        // Storage quota optional
    }
};

const formatFileSize = (bytes) => {
    if (!bytes) return '0 B';
    const k = 1000;
    if (bytes < k) return `${bytes} B`;
    if (bytes < k * k) return `${parseFloat((bytes / k).toFixed(2))} KB`;
    return `${parseFloat((bytes / (k * k)).toFixed(2))} MB`;
};

// Extract matches with exact local index order matching whole-document search
const extractPageMatchRects = (textContent, viewport, scaleFactor, query) => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed || !textContent?.items?.length) return [];

    const rects = [];
    let localMatchIdx = 0;

    for (const item of textContent.items) {
        const str = item.str;
        if (!str) continue;

        const lower = str.toLowerCase();
        let searchFrom = 0;
        let foundAt = lower.indexOf(trimmed, searchFrom);

        if (foundAt !== -1) {
            const tx = pdfjsLib.Util.transform(viewport.transform, item.transform);
            const angle = Math.atan2(tx[1], tx[0]);
            const fontHeight = Math.hypot(tx[2], tx[3]) || Math.abs((item.height || 12) * scaleFactor) || 12;
            const itemWidth = (item.width || 0) * scaleFactor;
            const totalLen = Math.max(1, str.length);

            while (foundAt !== -1) {
                const startRatio = foundAt / totalLen;
                const widthRatio = trimmed.length / totalLen;
                const subLeft = itemWidth * startRatio;
                const subWidth = Math.max(10, itemWidth * widthRatio + 4);

                rects.push({
                    localMatchIdx,
                    left: tx[4],
                    top: tx[5],
                    width: subWidth,
                    height: Math.max(12, fontHeight * 1.16),
                    angle,
                    offsetX: subLeft - 2,
                    offsetY: -fontHeight * 0.9
                });

                localMatchIdx += 1;
                searchFrom = foundAt + trimmed.length;
                foundAt = lower.indexOf(trimmed, searchFrom);
            }
        }
    }

    return rects;
};

// Group PDF.js text items cleanly into readable lines/paragraphs
const buildReadablePageText = (textContent) => {
    if (!textContent?.items?.length) return '';
    const lines = [];
    let currentLine = [];
    let lastY = null;

    for (const item of textContent.items) {
        const str = item.str;
        if (!str) continue;
        const y = item.transform?.[5];
        if (lastY !== null && y !== undefined && Math.abs(y - lastY) > 6) {
            if (currentLine.length) {
                lines.push(currentLine.join(' ').replace(/\s{2,}/g, ' ').trim());
                currentLine = [];
            }
            if (Math.abs(y - lastY) > 18) {
                lines.push('');
            }
        }
        currentLine.push(str);
        if (item.hasEOL) {
            lines.push(currentLine.join(' ').replace(/\s{2,}/g, ' ').trim());
            currentLine = [];
        }
        if (y !== undefined) lastY = y;
    }

    if (currentLine.length) {
        lines.push(currentLine.join(' ').replace(/\s{2,}/g, ' ').trim());
    }

    return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
};

// Sequential thumbnail queue (1 at a time) so heavy PDF pages never fight Page 1 on the PDF.js worker
let thumbQueueTail = Promise.resolve();
const enqueueThumbRender = (taskFn) => {
    const run = thumbQueueTail.then(() => taskFn(), () => taskFn());
    thumbQueueTail = run.catch(() => {});
    return run;
};

const PdfThumbnail = ({ pdfDoc, pageNumber, rotation, isActive, isBookmarked, noteText, onSelect }) => {
    const itemRef = useRef(null);
    const canvasRef = useRef(null);
    const [shouldRender, setShouldRender] = useState(pageNumber <= 6);
    const [renderedSig, setRenderedSig] = useState(null);
    const currentSig = `${rotation}`;
    const thumbReady = renderedSig?.doc === pdfDoc && renderedSig?.sig === currentSig;

    useEffect(() => {
        const node = itemRef.current;
        if (!node || typeof IntersectionObserver === 'undefined') return undefined;

        const observer = new IntersectionObserver(
            (entries) => {
                if (entries.some((e) => e.isIntersecting)) {
                    setShouldRender(true);
                }
            },
            { rootMargin: '240px 0px' }
        );
        observer.observe(node);
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        if (isActive && itemRef.current) {
            itemRef.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
    }, [isActive]);

    useEffect(() => {
        if (!pdfDoc || !shouldRender) return undefined;
        let cancelled = false;
        let renderTask = null;

        const startDelay = pageNumber <= 4 ? 140 + (pageNumber - 1) * 75 : 40;
        const timerId = setTimeout(() => {
            if (cancelled) return;
            enqueueThumbRender(async () => {
                if (cancelled) return;
                try {
                    const page = await pdfDoc.getPage(pageNumber);
                    if (cancelled) return;
                    const canvas = canvasRef.current;
                    if (!canvas) return;

                    const base = page.getViewport({ scale: 1, rotation });
                    const targetW = 122;
                    const scale = targetW / base.width;
                    const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
                    const viewport = page.getViewport({ scale: scale * dpr, rotation });
                    const cssHeight = Math.round((base.height / base.width) * targetW);

                    const offscreen = document.createElement('canvas');
                    offscreen.width = Math.round(viewport.width);
                    offscreen.height = Math.round(viewport.height);
                    const offCtx = offscreen.getContext('2d');
                    offCtx.fillStyle = '#ffffff';
                    offCtx.fillRect(0, 0, offscreen.width, offscreen.height);

                    renderTask = page.render({ canvasContext: offCtx, viewport });
                    await renderTask.promise;
                    if (cancelled) return;

                    canvas.width = offscreen.width;
                    canvas.height = offscreen.height;
                    canvas.style.width = `${targetW}px`;
                    canvas.style.height = `${cssHeight}px`;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(offscreen, 0, 0);
                    setRenderedSig({ doc: pdfDoc, sig: currentSig });
                } catch (err) {
                    if (err?.name !== 'RenderingCancelledException') {
                        console.warn(`Thumbnail ${pageNumber} render warning:`, err);
                    }
                }
            });
        }, startDelay);

        return () => {
            cancelled = true;
            clearTimeout(timerId);
            if (renderTask) {
                try {
                    renderTask.cancel();
                } catch {
                    // Ignore cancel
                }
            }
        };
    }, [pdfDoc, pageNumber, rotation, currentSig, shouldRender]);

    return (
        <button
            ref={itemRef}
            type="button"
            className={`pv-thumb-btn ${isActive ? 'is-active' : ''}`}
            onClick={() => onSelect(pageNumber)}
            aria-label={`Jump to page ${pageNumber}`}
            aria-current={isActive ? 'page' : undefined}
        >
            <div className={`pv-thumb-frame ${thumbReady ? 'is-ready' : 'is-loading'}`}>
                <canvas ref={canvasRef} className="pv-thumb-canvas" />
                {!thumbReady && <span className="pv-thumb-skeleton" aria-hidden="true" />}
                {isBookmarked && (
                    <span className="pv-thumb-bookmark" aria-label="Bookmarked page">
                        <Bookmark size={10} fill="currentColor" />
                    </span>
                )}
            </div>
            <span className="pv-thumb-num">{pageNumber}</span>
            {noteText && <span className="pv-thumb-note" title={noteText}>{noteText}</span>}
        </button>
    );
};

const PdfPageCanvas = ({
    pdfDoc,
    pageNumber,
    zoom,
    rotation,
    fitMode,
    maxPageWidth,
    maxPageHeight,
    viewMode,
    searchQuery,
    activeMatch,
    annotateMode,
    annotTool,
    annotColor,
    pageAnnotations = [],
    onAddAnnotation,
    onRemoveAnnotation,
    onBecomeVisible
}) => {
    const wrapperRef = useRef(null);
    const canvasRef = useRef(null);
    const annotLayerRef = useRef(null);
    const renderTaskRef = useRef(null);
    const viewportInfoRef = useRef(null);
    const textContentCacheRef = useRef(null);
    const [dimensions, setDimensions] = useState({
        width: Math.max(220, maxPageWidth),
        height: Math.round(Math.max(220, maxPageWidth) * 1.414)
    });
    const [paintState, setPaintState] = useState({ doc: null, painted: false, error: false, version: 0 });
    const [highlightState, setHighlightState] = useState({ doc: null, query: '', rects: [] });
    const [seenNearViewport, setSeenNearViewport] = useState(false);
    const [draftStroke, setDraftStroke] = useState(null);
    const [draftRect, setDraftRect] = useState(null);
    const [pendingNote, setPendingNote] = useState(null);
    const [activeNoteId, setActiveNoteId] = useState(null);
    const drawStateRef = useRef(null);

    const hasPainted = paintState.doc === pdfDoc && paintState.painted;
    const pageRenderError = paintState.doc === pdfDoc && paintState.error;
    const isRendering = !hasPainted && !pageRenderError;
    const isNearViewport = seenNearViewport || pageNumber <= 2 || viewMode !== 'scroll';
    const highlightRects = useMemo(
        () => ((highlightState.doc === pdfDoc && searchQuery.trim() && highlightState.query === searchQuery)
            ? highlightState.rects
            : []),
        [highlightState, pdfDoc, searchQuery]
    );

    useEffect(() => {
        textContentCacheRef.current = null;
    }, [pdfDoc, pageNumber]);

    useEffect(() => {
        if (viewMode !== 'scroll') return undefined;
        const node = wrapperRef.current;
        if (!node || typeof IntersectionObserver === 'undefined') {
            return undefined;
        }

        const observer = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    if (entry.isIntersecting) {
                        setSeenNearViewport(true);
                        if (entry.intersectionRatio >= 0.48) {
                            onBecomeVisible(pageNumber);
                        }
                    }
                });
            },
            {
                rootMargin: '550px 0px',
                threshold: [0.05, 0.48]
            }
        );

        observer.observe(node);
        return () => observer.disconnect();
    }, [pageNumber, onBecomeVisible, viewMode]);

    useEffect(() => {
        if (!pdfDoc) return undefined;
        let cancelled = false;

        const prepareAndRender = async () => {
            try {
                const page = await pdfDoc.getPage(pageNumber);
                if (cancelled) return;

                const baseViewport = page.getViewport({ scale: 1, rotation });
                const widthScale = maxPageWidth / baseViewport.width;
                const heightScale = maxPageHeight / baseViewport.height;
                const baseScale = fitMode === 'page' ? Math.min(widthScale, heightScale) : widthScale;
                const displayScale = Math.max(0.15, baseScale * zoom);
                const viewport = page.getViewport({ scale: displayScale, rotation });

                const cssWidth = Math.max(140, Math.round(viewport.width));
                const cssHeight = Math.max(140, Math.round(viewport.height));
                setDimensions({ width: cssWidth, height: cssHeight });
                viewportInfoRef.current = { viewport, displayScale };

                if (!isNearViewport && viewMode === 'scroll') return;

                const canvas = canvasRef.current;
                if (!canvas) return;

                const dpr = Math.min(window.devicePixelRatio || 1, 2);
                const renderViewport = page.getViewport({ scale: displayScale * dpr, rotation });

                const offscreen = document.createElement('canvas');
                offscreen.width = Math.round(renderViewport.width);
                offscreen.height = Math.round(renderViewport.height);

                const offCtx = offscreen.getContext('2d');
                offCtx.fillStyle = '#ffffff';
                offCtx.fillRect(0, 0, offscreen.width, offscreen.height);

                if (renderTaskRef.current) {
                    try {
                        renderTaskRef.current.cancel();
                    } catch {
                        // Ignore cancel
                    }
                }

                const task = page.render({ canvasContext: offCtx, viewport: renderViewport });
                renderTaskRef.current = task;
                await task.promise;
                if (cancelled) return;

                // Synchronously blit completed render so zoom/resize never flashes white
                canvas.width = offscreen.width;
                canvas.height = offscreen.height;
                canvas.style.width = `${cssWidth}px`;
                canvas.style.height = `${cssHeight}px`;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(offscreen, 0, 0);

                setPaintState((prev) => ({
                    doc: pdfDoc,
                    painted: true,
                    error: false,
                    version: prev.version + 1
                }));
            } catch (err) {
                if (err?.name !== 'RenderingCancelledException') {
                    console.warn(`Failed to render PDF page ${pageNumber}:`, err);
                    if (!cancelled) {
                        setPaintState((prev) => ({
                            doc: pdfDoc,
                            painted: prev.doc === pdfDoc ? prev.painted : false,
                            error: true,
                            version: prev.version
                        }));
                    }
                }
            }
        };

        prepareAndRender();

        return () => {
            cancelled = true;
            if (renderTaskRef.current) {
                try {
                    renderTaskRef.current.cancel();
                } catch {
                    // Ignore cancel
                }
            }
        };
    }, [pdfDoc, pageNumber, zoom, rotation, fitMode, maxPageWidth, maxPageHeight, viewMode, isNearViewport]);

    // Separate lightweight search-highlight pass so searching never re-renders PDF canvases
    useEffect(() => {
        if (!pdfDoc || !isNearViewport || !searchQuery.trim()) return undefined;
        let cancelled = false;
        const computeMatches = async () => {
            try {
                const info = viewportInfoRef.current;
                if (!info) return;
                const page = await pdfDoc.getPage(pageNumber);
                if (cancelled) return;
                const textContent = textContentCacheRef.current || await page.getTextContent();
                textContentCacheRef.current = textContent;
                if (!cancelled) {
                    const rects = extractPageMatchRects(textContent, info.viewport, info.displayScale, searchQuery);
                    setHighlightState({ doc: pdfDoc, query: searchQuery, rects });
                }
            } catch {
                // Non-critical search highlight failure
            }
        };
        computeMatches();
        return () => { cancelled = true; };
    }, [pdfDoc, pageNumber, searchQuery, zoom, rotation, maxPageWidth, maxPageHeight, fitMode, isNearViewport, paintState.version]);

    const isMatchOnPage = highlightRects.length > 0;
    const activeMatchOnThisPage = activeMatch && activeMatch.pageNumber === pageNumber ? activeMatch.pageMatchIdx : null;

    useEffect(() => {
        if (activeMatchOnThisPage === null || highlightRects.length === 0) return;
        const rafId = requestAnimationFrame(() => {
            const activeEl = wrapperRef.current?.querySelector('[data-pv-active-match="true"]');
            if (activeEl) {
                activeEl.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
            }
        });
        return () => cancelAnimationFrame(rafId);
    }, [activeMatchOnThisPage, highlightRects]);

    const getRelativeCoords = (clientX, clientY) => {
        const layerEl = annotLayerRef.current;
        if (!layerEl) return { nx: 0, ny: 0 };
        const rect = layerEl.getBoundingClientRect();
        const nx = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
        const ny = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
        return { nx, ny };
    };

    const handleAnnotPointerDown = (e) => {
        if (!annotateMode || e.button !== 0) return;
        if (e.target.closest('.pv-annot-note-pin, .pv-annot-note-popover, .pv-annot-del-btn')) return;

        const { nx, ny } = getRelativeCoords(e.clientX, e.clientY);

        if (annotTool === 'note') {
            const pdfPt = screenNormToPdfNorm(nx, ny, rotation);
            setPendingNote({
                rx: pdfPt.rx,
                ry: pdfPt.ry,
                nx,
                ny,
                text: ''
            });
            setActiveNoteId(null);
            return;
        }

        e.currentTarget.setPointerCapture?.(e.pointerId);

        if (annotTool === 'rect') {
            drawStateRef.current = { kind: 'rect', x1: nx, y1: ny, x2: nx, y2: ny };
            setDraftRect({ x1: nx, y1: ny, x2: nx, y2: ny });
        } else if (annotTool === 'freehand') {
            const pdfPt = screenNormToPdfNorm(nx, ny, rotation);
            drawStateRef.current = { kind: 'freehand', points: [pdfPt] };
            setDraftStroke([pdfPt]);
        }
    };

    const handleAnnotPointerMove = (e) => {
        const state = drawStateRef.current;
        if (!state || !annotateMode) return;
        const { nx, ny } = getRelativeCoords(e.clientX, e.clientY);

        if (state.kind === 'rect') {
            state.x2 = nx;
            state.y2 = ny;
            setDraftRect({ x1: state.x1, y1: state.y1, x2: nx, y2: ny });
        } else if (state.kind === 'freehand') {
            const pdfPt = screenNormToPdfNorm(nx, ny, rotation);
            const last = state.points[state.points.length - 1];
            if (!last || Math.hypot(pdfPt.rx - last.rx, pdfPt.ry - last.ry) > 0.004) {
                state.points.push(pdfPt);
                setDraftStroke([...state.points]);
            }
        }
    };

    const handleAnnotPointerUp = () => {
        const state = drawStateRef.current;
        if (!state) return;
        drawStateRef.current = null;

        if (state.kind === 'rect') {
            const wScreen = Math.abs(state.x2 - state.x1);
            const hScreen = Math.abs(state.y2 - state.y1);
            if (wScreen > 0.015 && hScreen > 0.008) {
                const box = normalizeRectToPdf(state.x1, state.y1, state.x2, state.y2, rotation);
                onAddAnnotation?.(pageNumber, {
                    id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                    type: 'rect',
                    color: annotColor,
                    opacity: 0.34,
                    ...box
                });
            }
            setDraftRect(null);
        } else if (state.kind === 'freehand') {
            if (state.points.length >= 2) {
                onAddAnnotation?.(pageNumber, {
                    id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                    type: 'freehand',
                    color: annotColor,
                    strokeWidth: 2.8,
                    points: state.points
                });
            }
            setDraftStroke(null);
        }
    };

    const savePendingNote = () => {
        if (!pendingNote) return;
        const cleanText = pendingNote.text.trim();
        if (cleanText) {
            onAddAnnotation?.(pageNumber, {
                id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                type: 'note',
                color: annotColor,
                rx: pendingNote.rx,
                ry: pendingNote.ry,
                text: cleanText
            });
        }
        setPendingNote(null);
    };

    const renderFreehandPolyline = (points, color, key, width = 2.8) => {
        if (!points || points.length < 2) return null;
        const coordString = points
            .map((pt) => {
                const s = pdfNormToScreenNorm(pt.rx, pt.ry, rotation);
                return `${(s.nx * 100).toFixed(2)},${(s.ny * 100).toFixed(2)}`;
            })
            .join(' ');
        return (
            <polyline
                key={key}
                points={coordString}
                fill="none"
                stroke={color}
                strokeWidth={Math.max(0.45, width * 0.22)}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeOpacity="0.88"
            />
        );
    };

    return (
        <article
            ref={wrapperRef}
            id={`pv-page-${pageNumber}`}
            className={`pv-page-frame ${isMatchOnPage ? 'is-search-match' : ''} ${hasPainted ? 'is-painted' : ''}`}
            style={{ width: `${dimensions.width}px`, minHeight: `${dimensions.height}px` }}
            aria-label={`Page ${pageNumber}`}
        >
            <canvas ref={canvasRef} className="pv-page-canvas" />
            {!hasPainted && isRendering && (
                <div className="pv-page-loading" aria-hidden="true">
                    <span className="pv-page-loading-pill">
                        <RotateCw size={14} className="spin" />
                        <span>Rendering page {pageNumber}...</span>
                    </span>
                </div>
            )}
            {pageRenderError && (
                <div className="pv-page-error">
                    <AlertCircle size={16} />
                    <span>Could not render page {pageNumber}</span>
                </div>
            )}
            {highlightRects.length > 0 && (
                <div className="pv-highlight-layer" aria-hidden="true">
                    {highlightRects.map((rect) => {
                        const isCurrent = Boolean(
                            activeMatch &&
                            activeMatch.pageNumber === pageNumber &&
                            activeMatch.pageMatchIdx === rect.localMatchIdx
                        );
                        return (
                            <span
                                key={rect.localMatchIdx}
                                data-pv-active-match={isCurrent ? 'true' : undefined}
                                className={`pv-search-highlight ${isCurrent ? 'is-active' : ''}`}
                                style={{
                                    left: `${rect.left}px`,
                                    top: `${rect.top}px`,
                                    width: `${rect.width}px`,
                                    height: `${rect.height}px`,
                                    transform: `rotate(${rect.angle}rad) translate(${rect.offsetX}px, ${rect.offsetY}px)`
                                }}
                            />
                        );
                    })}
                </div>
            )}

            {(annotateMode || pageAnnotations.length > 0 || pendingNote) && (
                <div
                    ref={annotLayerRef}
                    className={`pv-annot-layer ${annotateMode ? 'is-drawing' : ''}`}
                    onPointerDown={handleAnnotPointerDown}
                    onPointerMove={handleAnnotPointerMove}
                    onPointerUp={handleAnnotPointerUp}
                    onPointerCancel={handleAnnotPointerUp}
                >
                    <svg className="pv-annot-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                        {pageAnnotations
                            .filter((ann) => ann.type === 'freehand')
                            .map((ann) => renderFreehandPolyline(ann.points, ann.color, ann.id, ann.strokeWidth))}
                        {draftStroke && renderFreehandPolyline(draftStroke, annotColor, 'draft-stroke', 2.8)}
                    </svg>

                    {pageAnnotations
                        .filter((ann) => ann.type === 'rect')
                        .map((ann) => {
                            const p1 = pdfNormToScreenNorm(ann.x, ann.y, rotation);
                            const p2 = pdfNormToScreenNorm(ann.x + ann.w, ann.y + ann.h, rotation);
                            const left = Math.min(p1.nx, p2.nx) * 100;
                            const top = Math.min(p1.ny, p2.ny) * 100;
                            const width = Math.abs(p2.nx - p1.nx) * 100;
                            const height = Math.abs(p2.ny - p1.ny) * 100;
                            return (
                                <div
                                    key={ann.id}
                                    className="pv-annot-rect"
                                    style={{
                                        left: `${left}%`,
                                        top: `${top}%`,
                                        width: `${width}%`,
                                        height: `${height}%`,
                                        background: ann.color
                                    }}
                                >
                                    {annotateMode && (
                                        <button
                                            type="button"
                                            className="pv-annot-del-btn"
                                            aria-label="Remove highlight"
                                            onClick={(ev) => {
                                                ev.stopPropagation();
                                                onRemoveAnnotation?.(pageNumber, ann.id);
                                            }}
                                        >
                                            ×
                                        </button>
                                    )}
                                </div>
                            );
                        })}

                    {draftRect && (
                        <div
                            className="pv-annot-rect draft"
                            style={{
                                left: `${Math.min(draftRect.x1, draftRect.x2) * 100}%`,
                                top: `${Math.min(draftRect.y1, draftRect.y2) * 100}%`,
                                width: `${Math.abs(draftRect.x2 - draftRect.x1) * 100}%`,
                                height: `${Math.abs(draftRect.y2 - draftRect.y1) * 100}%`,
                                background: annotColor
                            }}
                        />
                    )}

                    {pageAnnotations
                        .filter((ann) => ann.type === 'note')
                        .map((ann) => {
                            const pos = pdfNormToScreenNorm(ann.rx, ann.ry, rotation);
                            const isOpen = activeNoteId === ann.id;
                            return (
                                <div
                                    key={ann.id}
                                    className="pv-annot-note-wrap"
                                    style={{ left: `${pos.nx * 100}%`, top: `${pos.ny * 100}%` }}
                                >
                                    <button
                                        type="button"
                                        className="pv-annot-note-pin"
                                        style={{ background: ann.color || '#facc15' }}
                                        onClick={(ev) => {
                                            ev.stopPropagation();
                                            setActiveNoteId((cur) => (cur === ann.id ? null : ann.id));
                                        }}
                                        title={ann.text}
                                        aria-label={`Margin note: ${ann.text}`}
                                    >
                                        <StickyNote size={12} />
                                    </button>
                                    {(isOpen || !annotateMode) && (
                                        <div className={`pv-annot-note-bubble ${isOpen ? 'is-expanded' : ''}`}>
                                            <span>{ann.text}</span>
                                            {annotateMode && (
                                                <button
                                                    type="button"
                                                    className="pv-annot-note-del"
                                                    onClick={(ev) => {
                                                        ev.stopPropagation();
                                                        onRemoveAnnotation?.(pageNumber, ann.id);
                                                    }}
                                                    aria-label="Delete margin note"
                                                >
                                                    <X size={11} />
                                                </button>
                                            )}
                                        </div>
                                    )}
                                </div>
                            );
                        })}

                    {pendingNote && (
                        <div
                            className="pv-annot-note-popover"
                            style={{
                                left: `${Math.min(72, Math.max(4, pendingNote.nx * 100))}%`,
                                top: `${Math.min(82, Math.max(4, pendingNote.ny * 100))}%`
                            }}
                            onClick={(ev) => ev.stopPropagation()}
                        >
                            <textarea
                                rows={2}
                                autoFocus
                                className="pv-annot-note-input"
                                placeholder="Write quick margin note..."
                                value={pendingNote.text}
                                onChange={(ev) => setPendingNote((p) => ({ ...p, text: ev.target.value }))}
                                onKeyDown={(ev) => {
                                    if (ev.key === 'Enter' && !ev.shiftKey) {
                                        ev.preventDefault();
                                        savePendingNote();
                                    } else if (ev.key === 'Escape') {
                                        setPendingNote(null);
                                    }
                                }}
                            />
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.35rem' }}>
                                <button type="button" className="pv-tool-btn" onClick={() => setPendingNote(null)}>
                                    Cancel
                                </button>
                                <button type="button" className="pv-icon-btn primary" onClick={savePendingNote}>
                                    Add
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            )}
        </article>
    );
};

const PdfViewer = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const fileInputRef = useRef(null);
    const stageRef = useRef(null);
    const searchInputRef = useRef(null);
    const customMenuRef = useRef(null);
    const customPopoverRef = useRef(null);
    const chainPopoverRef = useRef(null);

    const touchSwipeRef = useRef(null);
    const pinchRef = useRef({ active: false, startDist: 0, startZoom: 1, liveScale: 1 });
    const lastTapRef = useRef(0);
    const programmaticScrollUntilRef = useRef(0);
    const searchRunIdRef = useRef(0);
    const activePdfDocRef = useRef(null);

    const savedPrefs = useRef(readSavedPrefs());

    const [file, setFile] = useState(null);
    const [pdfDoc, setPdfDoc] = useState(null);
    const [numPages, setNumPages] = useState(0);
    const [currentPage, setCurrentPage] = useState(1);
    const [pageInput, setPageInput] = useState('1');
    const [zoom, setZoom] = useState(1);
    const [pinchRatio, setPinchRatio] = useState(1);
    const [rotation, setRotation] = useState(0);

    // Reader customization preferences
    const [theme, setTheme] = useState(savedPrefs.current.theme || 'light'); // 'light' | 'sepia' | 'contrast' | 'night'
    const [viewMode, setViewMode] = useState(savedPrefs.current.viewMode || 'scroll'); // 'scroll' | 'single' | 'double'
    const [fitMode, setFitMode] = useState(savedPrefs.current.fitMode || 'width'); // 'width' | 'page'
    const [brightness, setBrightness] = useState(savedPrefs.current.brightness || 100);
    const [readingGuide, setReadingGuide] = useState(Boolean(savedPrefs.current.readingGuide));
    const [guideY, setGuideY] = useState(260);
    const [showThumbnails, setShowThumbnails] = useState(() => (typeof window !== 'undefined' ? window.innerWidth >= 1024 : false));
    const [sidebarTab, setSidebarTab] = useState('all'); // 'all' | 'saved'
    const [showCustomizeMenu, setShowCustomizeMenu] = useState(false);
    const [showChainMenu, setShowChainMenu] = useState(false);
    const chainMenuRef = useRef(null);

    // Quick In-Browser Annotate & Highlight Export
    const [annotateMode, setAnnotateMode] = useState(false);
    const [annotTool, setAnnotTool] = useState('rect'); // 'rect' | 'freehand' | 'note'
    const [annotColor, setAnnotColor] = useState(HIGHLIGHT_COLORS[0].hex);
    const [annotationsByPage, setAnnotationsByPage] = useState({});
    const [exporting, setExporting] = useState(false);

    // Offline Library Shelf
    const [offlineShelf, setOfflineShelf] = useState([]);

    // Bookmarks & Resume per document
    const [bookmarks, setBookmarks] = useState({}); // { [pageNum]: string }
    const [resumePromptPage, setResumePromptPage] = useState(null);

    // Reflowed Accessible Page Text View
    const [showTextModal, setShowTextModal] = useState(false);
    const [extractedPageText, setExtractedPageText] = useState('');
    const [textFontSize, setTextFontSize] = useState(15);
    const [copiedText, setCopiedText] = useState(false);

    // In-PDF Text Search with exact occurrence tracking
    const [showSearchBar, setShowSearchBar] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [activeSearchQuery, setActiveSearchQuery] = useState('');
    const [searchMatches, setSearchMatches] = useState([]); // Array<{ id, pageNumber, pageMatchIdx }>
    const [activeMatchIdx, setActiveMatchIdx] = useState(0);
    const [searching, setSearching] = useState(false);

    const [stageSize, setStageSize] = useState(() => ({
        width: typeof window !== 'undefined' ? Math.min(880, window.innerWidth - 36) : 760,
        height: typeof window !== 'undefined' ? Math.max(340, window.innerHeight - 108) : 640
    }));

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [needsPassword, setNeedsPassword] = useState(false);
    const [passwordInput, setPasswordInput] = useState('');
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [isDraggingOver, setIsDraggingOver] = useState(false);
    const [announcement, setAnnouncement] = useState('');

    const docKey = file ? `${file.name}_${file.size}` : null;

    // Persist customization prefs cleanly
    useEffect(() => {
        try {
            localStorage.setItem(
                PREFS_STORAGE_KEY,
                JSON.stringify({ theme, viewMode, fitMode, brightness, readingGuide })
            );
        } catch {
            // Storage optional
        }
    }, [theme, viewMode, fitMode, brightness, readingGuide]);

    // Persist last read page + bookmarks per PDF document (preserve pending resume page until user navigates)
    useEffect(() => {
        if (!docKey || !pdfDoc) return;
        const store = readDocStore();
        store[docKey] = {
            lastPage: resumePromptPage && currentPage === 1 ? resumePromptPage : currentPage,
            bookmarks
        };
        writeDocStore(store);
    }, [docKey, pdfDoc, currentPage, bookmarks, resumePromptPage]);

    useEffect(() => {
        const raf = requestAnimationFrame(() => {
            setPageInput(String(currentPage));
        });
        return () => cancelAnimationFrame(raf);
    }, [currentPage]);

    const updateStageSize = useCallback(() => {
        const stageEl = stageRef.current;
        const containerW = stageEl?.clientWidth || window.innerWidth;
        const containerH = stageEl?.clientHeight || (window.innerHeight - 84);
        const padX = window.innerWidth <= 640 ? 18 : 48;
        const padY = window.innerWidth <= 640 ? 22 : 44;
        const nextW = Math.max(240, Math.round(containerW - padX));
        const nextH = Math.max(280, Math.round(containerH - padY));
        setStageSize((prev) => {
            if (Math.abs(prev.width - nextW) <= 3 && Math.abs(prev.height - nextH) <= 3) {
                return prev;
            }
            return { width: nextW, height: nextH };
        });
    }, []);

    useLayoutEffect(() => {
        updateStageSize();
    }, [updateStageSize, pdfDoc, file, showThumbnails]);

    useEffect(() => {
        window.addEventListener('resize', updateStageSize);
        return () => window.removeEventListener('resize', updateStageSize);
    }, [updateStageSize]);

    useEffect(() => {
        const onFsChange = () => {
            setIsFullscreen(Boolean(document.fullscreenElement));
        };
        document.addEventListener('fullscreenchange', onFsChange);
        return () => document.removeEventListener('fullscreenchange', onFsChange);
    }, []);

    useEffect(() => {
        if (!showCustomizeMenu && !showChainMenu) return undefined;
        const handleOutside = (e) => {
            const clickedInsideTrigger = customMenuRef.current && customMenuRef.current.contains(e.target);
            const clickedInsideCustomPop = customPopoverRef.current && customPopoverRef.current.contains(e.target);
            const clickedInsideChainBtn = chainMenuRef.current && chainMenuRef.current.contains(e.target);
            const clickedInsideChainPop = chainPopoverRef.current && chainPopoverRef.current.contains(e.target);

            if (showCustomizeMenu && !clickedInsideTrigger && !clickedInsideCustomPop) {
                setShowCustomizeMenu(false);
            }
            if (showChainMenu && !clickedInsideChainBtn && !clickedInsideChainPop) {
                setShowChainMenu(false);
            }
        };
        document.addEventListener('mousedown', handleOutside);
        return () => document.removeEventListener('mousedown', handleOutside);
    }, [showCustomizeMenu, showChainMenu]);

    // Ctrl / Cmd + Mouse Wheel zoom
    useEffect(() => {
        const stageEl = stageRef.current;
        if (!stageEl || !pdfDoc) return undefined;

        const handleWheel = (e) => {
            if (e.ctrlKey || e.metaKey) {
                e.preventDefault();
                const delta = e.deltaY < 0 ? 0.12 : -0.12;
                setZoom((z) => Math.max(0.5, Math.min(3.0, Number((z + delta).toFixed(2)))));
            }
        };

        stageEl.addEventListener('wheel', handleWheel, { passive: false });
        return () => stageEl.removeEventListener('wheel', handleWheel);
    }, [pdfDoc]);

    const loadPdfFile = useCallback(async (selectedFile, password = undefined) => {
        if (!selectedFile) return;
        const isPdf = selectedFile.type === 'application/pdf' || selectedFile.name?.toLowerCase().endsWith('.pdf');
        if (!isPdf) {
            setError('Please select a valid PDF file.');
            return;
        }

        setLoading(true);
        setError(null);
        setFile(selectedFile);
        setSearchMatches([]);
        setSearchQuery('');
        setActiveSearchQuery('');
        setShowTextModal(false);
        setResumePromptPage(null);
        setAnnotationsByPage({});

        if (password === undefined) {
            setNeedsPassword(false);
            setPasswordInput('');
        }

        try {
            const buffer = await selectedFile.arrayBuffer();
            const loadingTask = pdfjsLib.getDocument({
                data: new Uint8Array(buffer),
                password: password || undefined
            });
            const doc = await loadingTask.promise;

            const key = `${selectedFile.name}_${selectedFile.size}`;
            const savedDocState = readDocStore()[key] || {};

            setPdfDoc((prev) => {
                if (prev && typeof prev.destroy === 'function') {
                    prev.destroy().catch(() => {});
                }
                activePdfDocRef.current = doc;
                return doc;
            });
            setNumPages(doc.numPages);
            setCurrentPage(1);
            setZoom(1);
            setPinchRatio(1);
            setRotation(0);
            setNeedsPassword(false);
            setBookmarks(savedDocState.bookmarks || {});

            if (savedDocState.lastPage && savedDocState.lastPage > 1 && savedDocState.lastPage <= doc.numPages) {
                setResumePromptPage(savedDocState.lastPage);
            }

            setAnnouncement(`Opened ${selectedFile.name}, ${doc.numPages} pages.`);
        } catch (err) {
            if (err?.name === 'PasswordException') {
                setNeedsPassword(true);
                setError(err.code === pdfjsLib.PasswordResponses.INCORRECT_PASSWORD ? 'Incorrect password.' : null);
            } else {
                console.error('Failed to open PDF:', err);
                setError('Could not open this PDF document.');
            }
        } finally {
            setLoading(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    }, []);

    // Auto-dismiss resume prompt after 8s
    useEffect(() => {
        if (!resumePromptPage) return undefined;
        const t = setTimeout(() => setResumePromptPage(null), 8000);
        return () => clearTimeout(t);
    }, [resumePromptPage]);

    useEffect(() => {
        let mounted = true;

        const initIncomingFile = async () => {
            const launched = getPendingLaunchedPdf();
            if (launched) {
                clearPendingLaunchedPdf();
                if (mounted) loadPdfFile(launched);
                return;
            }

            const params = new URLSearchParams(location.search);
            const offlineId = params.get('offlineId');
            if (offlineId) {
                try {
                    const record = await getOfflineNote(offlineId);
                    const offlineFile = toOfflineFile(record);
                    if (mounted && offlineFile) {
                        loadPdfFile(offlineFile);
                        return;
                    }
                    if (mounted) {
                        setError('Offline copy not found in device storage.');
                    }
                } catch {
                    if (mounted) setError('Could not load saved offline note.');
                }
            }

            if (params.get('handoff')) {
                const handoff = consumeHandoffFiles();
                if (mounted && handoff?.files?.length) {
                    loadPdfFile(handoff.files[0]);
                }
                navigate('/workspace/pdf-viewer', { replace: true });
                return;
            }

            if (params.get('shared') === 'invalid') {
                if (mounted) {
                    setError('Only valid PDF files up to 100 MB can be opened via Share.');
                }
                navigate('/workspace/pdf-viewer', { replace: true });
                return;
            }

            if (params.get('shared')) {
                const sharedFile = await consumeSharedPdfFromCache(params.get('shareKey'));
                if (mounted && sharedFile) {
                    loadPdfFile(sharedFile);
                }
                navigate('/workspace/pdf-viewer', { replace: true });
            }
        };

        initIncomingFile();

        listOfflineNotes()
            .then(({ items }) => {
                if (mounted) setOfflineShelf(items);
            })
            .catch(() => {});

        const unsubscribe = subscribeLaunchedPdf((incomingFile) => {
            clearPendingLaunchedPdf();
            if (mounted && incomingFile) {
                loadPdfFile(incomingFile);
            }
        });

        return () => {
            mounted = false;
            unsubscribe();
        };
    }, [loadPdfFile, location.search, navigate]);

    useEffect(() => () => {
        if (activePdfDocRef.current && typeof activePdfDocRef.current.destroy === 'function') {
            activePdfDocRef.current.destroy().catch(() => {});
            activePdfDocRef.current = null;
        }
    }, []);

    const handleVisiblePageChange = useCallback((pageNumber) => {
        if (Date.now() < programmaticScrollUntilRef.current) return;
        setCurrentPage(pageNumber);
    }, []);

    const centerPageInView = useCallback((targetPage) => {
        const stageEl = stageRef.current;
        const pageEl = document.getElementById(`pv-page-${targetPage}`);
        if (!stageEl || !pageEl) return;

        const stageRect = stageEl.getBoundingClientRect();
        const pageRect = pageEl.getBoundingClientRect();

        const currentScrollTop = stageEl.scrollTop;
        const currentScrollLeft = stageEl.scrollLeft;

        const pageRelTop = pageRect.top - stageRect.top + currentScrollTop;
        const pageRelLeft = pageRect.left - stageRect.left + currentScrollLeft;

        const targetTop = pageRect.height <= stageEl.clientHeight - 16
            ? Math.max(0, pageRelTop - (stageEl.clientHeight - pageRect.height) / 2)
            : Math.max(0, pageRelTop - 12);

        const targetLeft = pageRect.width <= stageEl.clientWidth - 16
            ? Math.max(0, pageRelLeft - (stageEl.clientWidth - pageRect.width) / 2)
            : Math.max(0, pageRelLeft - 8);

        stageEl.scrollTo({
            top: targetTop,
            left: targetLeft,
            behavior: 'smooth'
        });
    }, []);

    const jumpToPage = useCallback((targetPage) => {
        const total = numPages || 1;
        const clamped = Math.max(1, Math.min(total, targetPage));
        const normalized = viewMode === 'double'
            ? (clamped % 2 === 0 && clamped > 1 ? clamped - 1 : clamped)
            : clamped;

        programmaticScrollUntilRef.current = Date.now() + 650;
        setCurrentPage(normalized);
        setResumePromptPage(null);
        setAnnouncement(`Page ${normalized} of ${numPages}`);

        requestAnimationFrame(() => {
            if (viewMode === 'scroll') {
                centerPageInView(normalized);
            } else if (stageRef.current) {
                const stageEl = stageRef.current;
                const innerEl = stageEl.firstElementChild;
                const targetLeft = innerEl && innerEl.scrollWidth > stageEl.clientWidth
                    ? (innerEl.scrollWidth - stageEl.clientWidth) / 2
                    : 0;
                stageEl.scrollTo({ top: 0, left: targetLeft, behavior: 'auto' });
            }
        });
    }, [numPages, viewMode, centerPageInView]);

    const scrollActiveHighlightIntoCenter = useCallback(() => {
        requestAnimationFrame(() => {
            setTimeout(() => {
                const activeHighlightEl = stageRef.current?.querySelector('[data-pv-active-match="true"]');
                if (activeHighlightEl) {
                    programmaticScrollUntilRef.current = Date.now() + 550;
                    activeHighlightEl.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
                }
            }, 140);
        });
    }, []);

    // Search all pages for exact match occurrences + highlight boxes
    const runSearch = useCallback(async (queryText) => {
        const trimmed = queryText.trim().toLowerCase();
        searchRunIdRef.current += 1;
        const runId = searchRunIdRef.current;

        if (!pdfDoc || !trimmed) {
            setActiveSearchQuery('');
            setSearchMatches([]);
            setActiveMatchIdx(0);
            return;
        }

        setSearching(true);
        setActiveSearchQuery(queryText.trim());

        try {
            const matches = [];
            for (let p = 1; p <= pdfDoc.numPages; p++) {
                if (searchRunIdRef.current !== runId) return;
                const page = await pdfDoc.getPage(p);
                const textContent = await page.getTextContent();

                let pageMatchIdx = 0;
                for (const item of textContent.items) {
                    if (!item.str) continue;
                    const lower = item.str.toLowerCase();
                    let from = 0;
                    let idx = lower.indexOf(trimmed, from);
                    while (idx !== -1) {
                        matches.push({
                            id: `${p}-${pageMatchIdx}`,
                            pageNumber: p,
                            pageMatchIdx
                        });
                        pageMatchIdx += 1;
                        from = idx + trimmed.length;
                        idx = lower.indexOf(trimmed, from);
                    }
                }
            }

            if (searchRunIdRef.current !== runId) return;
            setSearchMatches(matches);
            setActiveMatchIdx(0);

            if (matches.length > 0) {
                jumpToPage(matches[0].pageNumber);
                scrollActiveHighlightIntoCenter();
                setAnnouncement(`${matches.length} ${matches.length === 1 ? 'match' : 'matches'} found.`);
            } else {
                setAnnouncement('No matches found.');
            }
        } catch (err) {
            console.warn('PDF text search failed:', err);
        } finally {
            if (searchRunIdRef.current === runId) {
                setSearching(false);
            }
        }
    }, [pdfDoc, jumpToPage, scrollActiveHighlightIntoCenter]);

    const cycleMatch = (dir) => {
        if (!searchMatches.length) return;
        const nextIdx = (activeMatchIdx + dir + searchMatches.length) % searchMatches.length;
        setActiveMatchIdx(nextIdx);
        const match = searchMatches[nextIdx];
        if (match.pageNumber !== currentPage) {
            jumpToPage(match.pageNumber);
        }
        scrollActiveHighlightIntoCenter();
    };

    const toggleBookmark = useCallback((pageNum) => {
        setBookmarks((prev) => {
            const next = { ...prev };
            if (Object.prototype.hasOwnProperty.call(next, pageNum)) {
                delete next[pageNum];
                setAnnouncement(`Removed bookmark from page ${pageNum}.`);
            } else {
                next[pageNum] = '';
                setAnnouncement(`Bookmarked page ${pageNum}.`);
            }
            return next;
        });
    }, []);

    const updateBookmarkNote = (pageNum, note) => {
        setBookmarks((prev) => ({
            ...prev,
            [pageNum]: note
        }));
    };

    // Open Clean Reflowed Text View for Current Page
    const openTextView = async () => {
        if (!pdfDoc) return;
        setShowTextModal(true);
        setCopiedText(false);
        try {
            const page = await pdfDoc.getPage(currentPage);
            const textContent = await page.getTextContent();
            const text = buildReadablePageText(textContent);
            setExtractedPageText(text || 'No selectable text detected on this page (it may be a scanned image).');
        } catch {
            setExtractedPageText('Unable to extract text from this page.');
        }
    };

    const handleCopyPageText = async () => {
        if (!extractedPageText) return;
        try {
            await navigator.clipboard.writeText(extractedPageText);
            setCopiedText(true);
            setTimeout(() => setCopiedText(false), 2000);
        } catch {
            // Clipboard fallback ignored
        }
    };

    const toggleFullscreen = useCallback(() => {
        if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen?.().catch(() => {});
        } else {
            document.exitFullscreen?.().catch(() => {});
        }
    }, []);

    const pageStep = viewMode === 'double' && stageSize.width >= 680 ? 2 : 1;

    useEffect(() => {
        if (!pdfDoc || needsPassword) return undefined;

        const handleKeyDown = (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
                e.preventDefault();
                setShowSearchBar(true);
                setTimeout(() => searchInputRef.current?.focus(), 40);
                return;
            }

            if (e.key === 'Escape') {
                setShowCustomizeMenu(false);
                setShowTextModal(false);
                if (showSearchBar) {
                    setShowSearchBar(false);
                    setActiveSearchQuery('');
                    setSearchMatches([]);
                }
                return;
            }

            const tag = document.activeElement?.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || showTextModal) return;

            if (e.key === 'ArrowRight' || (viewMode !== 'scroll' && e.key === 'PageDown')) {
                e.preventDefault();
                jumpToPage(currentPage + pageStep);
            } else if (e.key === 'ArrowLeft' || (viewMode !== 'scroll' && e.key === 'PageUp')) {
                e.preventDefault();
                jumpToPage(currentPage - pageStep);
            } else if (e.key === 'Home') {
                e.preventDefault();
                jumpToPage(1);
            } else if (e.key === 'End') {
                e.preventDefault();
                jumpToPage(numPages);
            } else if (e.key === '+' || e.key === '=') {
                e.preventDefault();
                setZoom((z) => Math.min(3.0, Number((z + 0.15).toFixed(2))));
            } else if (e.key === '-') {
                e.preventDefault();
                setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))));
            } else if (e.key === '0') {
                e.preventDefault();
                setZoom(1);
            } else if (e.key.toLowerCase() === 'r') {
                e.preventDefault();
                setRotation((r) => (r + 90) % 360);
            } else if (e.key.toLowerCase() === 'b') {
                e.preventDefault();
                toggleBookmark(currentPage);
            } else if (e.key.toLowerCase() === 'f') {
                e.preventDefault();
                toggleFullscreen();
            } else if (e.key === '/') {
                e.preventDefault();
                setShowSearchBar(true);
                setTimeout(() => searchInputRef.current?.focus(), 40);
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [pdfDoc, needsPassword, viewMode, currentPage, numPages, pageStep, showSearchBar, showTextModal, jumpToPage, toggleFullscreen, toggleBookmark]);

    const getTouchDist = (t1, t2) => Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);

    const handleTouchStart = (e) => {
        if (e.touches.length === 2 && pdfDoc && !needsPassword) {
            const dist = getTouchDist(e.touches[0], e.touches[1]);
            pinchRef.current = {
                active: true,
                startDist: Math.max(10, dist),
                startZoom: zoom,
                liveScale: zoom
            };
            touchSwipeRef.current = null;
            return;
        }

        if (e.touches.length === 1 && !pinchRef.current.active) {
            if (readingGuide && stageRef.current) {
                const rect = stageRef.current.getBoundingClientRect();
                setGuideY(e.touches[0].clientY - rect.top);
            }
            if (viewMode !== 'scroll' && zoom <= 1.05) {
                touchSwipeRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
            }
        }
    };

    const handleTouchMove = (e) => {
        if (e.touches.length === 2 && pinchRef.current.active) {
            const dist = getTouchDist(e.touches[0], e.touches[1]);
            const nextScale = Math.max(0.5, Math.min(3.0, pinchRef.current.startZoom * (dist / pinchRef.current.startDist)));
            pinchRef.current.liveScale = nextScale;
            setPinchRatio(nextScale / zoom);
            return;
        }

        if (readingGuide && e.touches.length === 1 && stageRef.current) {
            const rect = stageRef.current.getBoundingClientRect();
            setGuideY(e.touches[0].clientY - rect.top);
        }
    };

    const handleTouchEnd = (e) => {
        if (pinchRef.current.active) {
            if (e.touches.length < 2) {
                const finalZoom = Number(pinchRef.current.liveScale.toFixed(2));
                pinchRef.current.active = false;
                setPinchRatio(1);
                setZoom(finalZoom);
            }
            return;
        }

        if (e.changedTouches.length === 1 && pdfDoc && !needsPassword) {
            const swipeDx = touchSwipeRef.current ? Math.abs(e.changedTouches[0].clientX - touchSwipeRef.current.x) : 0;
            const swipeDy = touchSwipeRef.current ? Math.abs(e.changedTouches[0].clientY - touchSwipeRef.current.y) : 0;
            const movedSignificantly = swipeDx > 16 || swipeDy > 16;

            if (!annotateMode && !movedSignificantly) {
                const now = Date.now();
                if (now - lastTapRef.current < 260) {
                    lastTapRef.current = 0;
                    touchSwipeRef.current = null;
                    setZoom((z) => (z > 1.15 ? 1 : 1.65));
                    return;
                }
                lastTapRef.current = now;
            }
        }

        if (!touchSwipeRef.current || viewMode === 'scroll' || e.changedTouches.length !== 1) {
            touchSwipeRef.current = null;
            return;
        }
        const dx = e.changedTouches[0].clientX - touchSwipeRef.current.x;
        const dy = e.changedTouches[0].clientY - touchSwipeRef.current.y;
        touchSwipeRef.current = null;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.25) {
            if (dx < 0) jumpToPage(currentPage + pageStep);
            else jumpToPage(currentPage - pageStep);
        }
    };

    const handleCloseDocument = useCallback(() => {
        setPdfDoc((prev) => {
            if (prev && typeof prev.destroy === 'function') {
                prev.destroy().catch(() => {});
            }
            activePdfDocRef.current = null;
            return null;
        });
        setFile(null);
        setNumPages(0);
        setCurrentPage(1);
        setNeedsPassword(false);
        setPasswordInput('');
        setError(null);
        setSearchMatches([]);
        setSearchQuery('');
        setActiveSearchQuery('');
        setShowSearchBar(false);
        setAnnotateMode(false);
        setAnnotationsByPage({});
        setResumePromptPage(null);
        setShowTextModal(false);
    }, []);

    const handleAddAnnotation = useCallback((pageNum, annotation) => {
        setAnnotationsByPage((prev) => ({
            ...prev,
            [pageNum]: [...(prev[pageNum] || []), annotation]
        }));
    }, []);

    const handleRemoveAnnotation = useCallback((pageNum, annId) => {
        setAnnotationsByPage((prev) => {
            const list = prev[pageNum] || [];
            const nextList = list.filter((a) => a.id !== annId);
            if (nextList.length === 0) {
                const copy = { ...prev };
                delete copy[pageNum];
                return copy;
            }
            return { ...prev, [pageNum]: nextList };
        });
    }, []);

    const handleUndoPageAnnotation = useCallback(() => {
        setAnnotationsByPage((prev) => {
            const list = prev[currentPage];
            if (!list || list.length === 0) return prev;
            const nextList = list.slice(0, -1);
            if (nextList.length === 0) {
                const copy = { ...prev };
                delete copy[currentPage];
                return copy;
            }
            return { ...prev, [currentPage]: nextList };
        });
    }, [currentPage]);

    const handleClearPageAnnotations = useCallback(() => {
        setAnnotationsByPage((prev) => {
            if (!prev[currentPage]?.length) return prev;
            const copy = { ...prev };
            delete copy[currentPage];
            return copy;
        });
    }, [currentPage]);

    const buildAnnotatedExportFile = useCallback(async () => {
        if (!file) return null;
        const total = countTotalAnnotations(annotationsByPage);
        if (total === 0) return file;

        const rawBytes = new Uint8Array(await file.arrayBuffer());
        const flattenedBytes = await flattenAnnotationsToPdfBytes(rawBytes, annotationsByPage, {
            password: passwordInput || ''
        });
        const baseName = (file.name || 'document.pdf').replace(/\.pdf$/i, '');
        return new File([flattenedBytes], `${baseName}_annotated.pdf`, {
            type: 'application/pdf',
            lastModified: Date.now()
        });
    }, [file, annotationsByPage, passwordInput]);

    const handleDownloadCopy = async () => {
        if (!file || exporting) return;
        setExporting(true);
        try {
            const exportFile = await buildAnnotatedExportFile();
            if (!exportFile) return;
            const url = URL.createObjectURL(exportFile);
            const link = document.createElement('a');
            link.href = url;
            link.download = exportFile.name || 'document.pdf';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            setTimeout(() => URL.revokeObjectURL(url), 1200);
        } catch (err) {
            console.error('Failed to export annotated PDF:', err);
            setError('Could not flatten annotations for export.');
        } finally {
            setExporting(false);
        }
    };

    const handlePrint = async () => {
        if (!file) return;
        try {
            const targetFile = countTotalAnnotations(annotationsByPage) > 0
                ? (await buildAnnotatedExportFile()) || file
                : file;
            const url = URL.createObjectURL(targetFile);
            const printWin = window.open(url, '_blank');
            if (printWin) {
                printWin.addEventListener('load', () => {
                    printWin.print();
                });
            }
            setTimeout(() => URL.revokeObjectURL(url), 15000);
        } catch (err) {
            console.warn('Print preparation failed:', err);
            setError('Could not prepare annotated PDF for printing.');
        }
    };

    const handleBack = () => {
        if (window.history.length > 1) {
            navigate(-1);
        } else {
            navigate('/workspace');
        }
    };

    const handleDragOver = (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!isDraggingOver) setIsDraggingOver(true);
    };

    const handleDragLeave = (e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDraggingOver(false);
    };

    const handleDrop = (e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDraggingOver(false);
        const dropped = e.dataTransfer?.files?.[0];
        if (dropped) loadPdfFile(dropped);
    };

    const isTwoUpDesktop = viewMode === 'double' && stageSize.width >= 680 && numPages > 1;
    const maxPageWidth = isTwoUpDesktop
        ? Math.min(620, Math.floor((stageSize.width - 24) / 2))
        : Math.min(920, stageSize.width);
    const maxPageHeight = stageSize.height;

    const visiblePages = pdfDoc
        ? (viewMode === 'scroll'
            ? Array.from({ length: numPages }, (_, idx) => idx + 1)
            : isTwoUpDesktop
                ? [currentPage, ...(currentPage + 1 <= numPages ? [currentPage + 1] : [])]
                : [currentPage])
        : [];

    const activeMatch = searchMatches.length > 0 ? searchMatches[activeMatchIdx] : null;
    const bookmarkedPages = Object.keys(bookmarks).map(Number).sort((a, b) => a - b);
    const isCurrentBookmarked = Object.prototype.hasOwnProperty.call(bookmarks, currentPage);
    const sidebarPages = sidebarTab === 'saved'
        ? bookmarkedPages
        : Array.from({ length: numPages }, (_, idx) => idx + 1);

    const progressPct = numPages > 0 ? Math.min(100, Math.round((currentPage / numPages) * 100)) : 0;
    const totalAnnotations = countTotalAnnotations(annotationsByPage);
    const currentPageAnnotCount = (annotationsByPage[currentPage] || []).length;

    const computedFilter = (() => {
        const b = `brightness(${brightness / 100})`;
        if (theme === 'sepia') return `sepia(0.24) ${b} contrast(0.98)`;
        if (theme === 'contrast') return `contrast(1.2) ${b}`;
        if (theme === 'night') return `invert(0.91) hue-rotate(180deg) ${b}`;
        return brightness === 100 ? 'none' : b;
    })();

    return (
        <div
            className={`pv-root pv-theme-${theme}`}
            style={{ '--pv-canvas-filter': computedFilter }}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
        >
            <SEO
                title={file ? `${file.name} – PDF Viewer` : 'Free Online PDF Viewer – Read & Annotate PDFs'}
                description="Open, read, highlight text, add sticky margin notes, and export annotated PDFs privately in your browser on Noteground."
                canonicalPath="/workspace/pdf-viewer"
                structuredData={buildToolStructuredData({
                    name: 'Free Online PDF Viewer – Read & Annotate PDFs',
                    description: 'Open, read, highlight text, add sticky margin notes, and export annotated PDFs privately in your browser on Noteground.',
                    path: '/workspace/pdf-viewer'
                })}
            />

            <style>{`
                .pv-root {
                    --pv-bg: #f8fafc;
                    --pv-surface: #ffffff;
                    --pv-surface-soft: #f8fafc;
                    --pv-border: rgba(15, 23, 42, 0.08);
                    --pv-text: #0f172a;
                    --pv-muted: #64748b;
                    --pv-accent: #4f46e5;
                    --pv-accent-grad: linear-gradient(135deg, #6366f1 0%, #4f46e5 100%);
                    --pv-depth-card: 0 10px 26px -14px rgba(15, 23, 42, 0.14), 0 4px 12px -6px rgba(79, 70, 229, 0.16), inset 0 1px 0 #ffffff;
                    --pv-depth-inset-lg: inset 0 4px 10px rgba(79, 70, 229, 0.1), inset 0 -1px 0 rgba(255, 255, 255, 0.88);
                    --pv-hl-bg: rgba(250, 204, 21, 0.42);
                    --pv-hl-active-bg: rgba(249, 115, 22, 0.5);
                    --pv-hl-blend: multiply;

                    height: 100vh;
                    height: 100dvh;
                    width: 100%;
                    background: var(--pv-bg);
                    color: var(--pv-text);
                    display: flex;
                    flex-direction: column;
                    overflow: hidden;
                    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                }

                .pv-root.pv-theme-sepia {
                    --pv-bg: #ebe3d5;
                    --pv-surface: #f7f1e5;
                    --pv-surface-soft: #efe7d8;
                    --pv-border: #dcd0ba;
                    --pv-text: #3b2f22;
                    --pv-muted: #786552;
                }

                .pv-root.pv-theme-contrast {
                    --pv-bg: #e2e8f0;
                    --pv-surface: #ffffff;
                    --pv-surface-soft: #f1f5f9;
                    --pv-border: #94a3b8;
                    --pv-text: #020617;
                    --pv-muted: #334155;
                }

                .pv-root.pv-theme-night {
                    --pv-bg: #0b1120;
                    --pv-surface: #131c31;
                    --pv-surface-soft: #1b2640;
                    --pv-border: #263452;
                    --pv-text: #f1f5f9;
                    --pv-muted: #94a3b8;
                    --pv-depth-card: 0 12px 28px -14px rgba(2, 6, 23, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.06);
                    --pv-depth-inset-lg: inset 0 4px 12px rgba(2, 6, 23, 0.45);
                    --pv-hl-bg: rgba(250, 204, 21, 0.34);
                    --pv-hl-active-bg: rgba(249, 115, 22, 0.52);
                    --pv-hl-blend: screen;
                }

                .pv-skip-link {
                    position: absolute;
                    left: -9999px;
                    top: 8px;
                    z-index: 999;
                    background: var(--pv-accent);
                    color: #ffffff;
                    padding: 0.45rem 0.85rem;
                    border-radius: 8px;
                    font-size: 0.78rem;
                    font-weight: 700;
                    text-decoration: none;
                }

                .pv-skip-link:focus {
                    left: 12px;
                }

                .pv-sr-only {
                    position: absolute;
                    width: 1px;
                    height: 1px;
                    overflow: hidden;
                    clip: rect(0, 0, 0, 0);
                    white-space: nowrap;
                }

                .pv-root button:focus-visible,
                .pv-root input:focus-visible {
                    outline: 2px solid var(--pv-accent);
                    outline-offset: 2px;
                }

                /* ── Unified Translucent Top Header ── */
                .pv-header {
                    z-index: 40;
                    background: var(--pv-surface);
                    border-bottom: 1px solid var(--pv-border);
                    padding: calc(env(safe-area-inset-top, 0px) + 0.5rem) 0.9rem 0.52rem;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.65rem;
                    box-shadow: 0 2px 10px rgba(15, 23, 42, 0.04);
                    flex-shrink: 0;
                    position: relative;
                }

                .pv-header.pv-header--bare {
                    background: transparent;
                    border-bottom: none;
                    box-shadow: none;
                    max-width: 1260px;
                    width: 100%;
                    margin: 0 auto;
                    padding: calc(env(safe-area-inset-top, 0px) + 0.8rem) 1rem 0.5rem;
                }

                .pv-progress-line {
                    position: absolute;
                    left: 0;
                    bottom: 0;
                    height: 2.5px;
                    background: var(--pv-accent-grad);
                    transition: width 0.2s ease;
                    pointer-events: none;
                }

                .pv-header-left {
                    display: flex;
                    align-items: center;
                    gap: 0.48rem;
                    min-width: 0;
                    flex: 1 1 auto;
                }

                .pv-bare-back-btn {
                    width: 30px;
                    height: 30px;
                    padding: 0;
                    border: none;
                    border-radius: 999px;
                    background: transparent;
                    color: var(--pv-text);
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    flex-shrink: 0;
                    transition: transform 0.16s ease, color 0.16s ease;
                }

                .pv-bare-back-btn:hover {
                    color: var(--pv-accent);
                    transform: translateX(-1px);
                }

                .pv-brand-icon {
                    color: var(--pv-accent);
                    flex-shrink: 0;
                }

                .pv-doc-meta {
                    min-width: 0;
                    display: flex;
                    flex-direction: column;
                }

                .pv-doc-title {
                    margin: 0;
                    font-size: 0.96rem;
                    font-weight: 550;
                    color: var(--pv-text);
                    letter-spacing: -0.015em;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }

                .pv-doc-sub {
                    font-size: 0.68rem;
                    color: var(--pv-muted);
                    font-weight: 500;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }

                .pv-bare-clear-btn {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.24rem;
                    padding: 0.25rem 0.35rem;
                    border: none;
                    background: transparent;
                    color: var(--pv-accent);
                    font-size: 0.76rem;
                    font-weight: 550;
                    cursor: pointer;
                    flex-shrink: 0;
                    transition: opacity 0.16s ease, transform 0.16s ease;
                }

                .pv-bare-clear-btn:hover {
                    opacity: 0.8;
                    transform: translateY(-1px);
                }

                .pv-tool-group {
                    display: inline-flex;
                    align-items: center;
                    gap: 2px;
                    background: var(--pv-surface-soft);
                    border: 1px solid var(--pv-border);
                    border-radius: 999px;
                    padding: 2px 4px;
                }

                .pv-header-cluster {
                    display: inline-flex;
                    align-items: center;
                    gap: 2px;
                    background: var(--pv-surface-soft);
                    border: 1px solid var(--pv-border);
                    border-radius: 12px;
                    padding: 2px;
                }

                .pv-cluster-btn {
                    background: transparent;
                    border: none;
                    height: 28px;
                    padding: 0 0.5rem;
                    border-radius: 9px;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    gap: 0.32rem;
                    color: var(--pv-text);
                    font-size: 0.73rem;
                    font-weight: 550;
                    cursor: pointer;
                    transition: background 0.14s ease, color 0.14s ease, box-shadow 0.14s ease;
                    flex-shrink: 0;
                }

                .pv-cluster-btn:hover:not(:disabled),
                .pv-cluster-btn.is-active {
                    background: var(--pv-surface);
                    color: var(--pv-accent);
                    box-shadow: 0 2px 6px -2px rgba(15, 23, 42, 0.1);
                }

                .pv-tool-btn {
                    background: transparent;
                    border: none;
                    width: 28px;
                    height: 28px;
                    border-radius: 999px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    color: var(--pv-text);
                    cursor: pointer;
                    transition: background 0.14s ease, color 0.14s ease;
                }

                .pv-tool-btn:hover:not(:disabled),
                .pv-tool-btn.is-active {
                    background: var(--pv-surface);
                    color: var(--pv-accent);
                }

                .pv-tool-btn:disabled {
                    opacity: 0.35;
                    cursor: not-allowed;
                }

                .pv-page-jump {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.25rem;
                    font-size: 0.74rem;
                    font-weight: 550;
                    color: var(--pv-text);
                    padding: 0 0.25rem;
                }

                .pv-page-input {
                    width: 34px;
                    height: 22px;
                    border: 1px solid var(--pv-border);
                    border-radius: 6px;
                    background: var(--pv-surface);
                    color: var(--pv-text);
                    font-size: 0.74rem;
                    font-weight: 550;
                    text-align: center;
                    padding: 0;
                }

                .pv-zoom-btn {
                    background: transparent;
                    border: none;
                    color: var(--pv-text);
                    font-size: 0.73rem;
                    font-weight: 550;
                    min-width: 42px;
                    height: 28px;
                    cursor: pointer;
                    border-radius: 999px;
                }

                .pv-zoom-btn:hover {
                    background: var(--pv-surface);
                    color: var(--pv-accent);
                }

                .pv-header-actions {
                    display: flex;
                    align-items: center;
                    justify-content: flex-end;
                    gap: 0.42rem;
                    flex: 0 0 auto;
                    position: relative;
                }

                .pv-icon-btn {
                    background: var(--pv-surface-soft);
                    border: 1px solid var(--pv-border);
                    color: var(--pv-text);
                    height: 32px;
                    padding: 0 0.62rem;
                    border-radius: 8px;
                    font-size: 0.74rem;
                    font-weight: 600;
                    display: inline-flex;
                    align-items: center;
                    gap: 0.32rem;
                    cursor: pointer;
                    transition: all 0.15s ease;
                    flex-shrink: 0;
                }

                .pv-icon-btn.compact {
                    padding: 0;
                    width: 32px;
                    justify-content: center;
                }

                .pv-icon-btn.bare {
                    border-color: transparent;
                    background: transparent;
                }

                .pv-icon-btn:hover:not(:disabled),
                .pv-icon-btn.is-active {
                    border-color: rgba(79, 70, 229, 0.45);
                    color: var(--pv-accent);
                    background: var(--pv-surface);
                }

                .pv-icon-btn.primary {
                    background: var(--pv-accent-grad);
                    border-color: transparent;
                    color: #ffffff;
                    box-shadow: 0 6px 16px -6px rgba(79, 70, 229, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.24);
                }

                .pv-icon-btn.primary:hover:not(:disabled) {
                    opacity: 0.92;
                    color: #ffffff;
                }

                /* ── Customize Popover / Mobile Bottom Sheet ── */
                .pv-customize-backdrop {
                    display: none;
                }

                .pv-customize-popover {
                    position: fixed;
                    top: calc(env(safe-area-inset-top, 0px) + 56px);
                    right: 16px;
                    width: min(304px, calc(100vw - 24px));
                    box-sizing: border-box;
                    background: var(--pv-surface);
                    border: 1px solid var(--pv-border);
                    border-radius: 16px;
                    box-shadow: 0 18px 40px rgba(15, 23, 42, 0.22);
                    padding: 0.9rem;
                    z-index: 95;
                    display: flex;
                    flex-direction: column;
                    gap: 0.85rem;
                    max-height: calc(100vh - 80px);
                    overflow-y: auto;
                    overflow-x: hidden;
                }

                .pv-mobile-actions-grid {
                    display: none;
                }

                .pv-pop-header {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    font-size: 0.82rem;
                    font-weight: 800;
                    color: var(--pv-text);
                }

                .pv-pref-section {
                    display: flex;
                    flex-direction: column;
                    gap: 0.38rem;
                }

                .pv-pref-row {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    font-size: 0.72rem;
                    font-weight: 700;
                    color: var(--pv-text);
                }

                .pv-pref-label {
                    font-size: 0.67rem;
                    font-weight: 800;
                    text-transform: uppercase;
                    letter-spacing: 0.05em;
                    color: var(--pv-muted);
                }

                .pv-segmented {
                    display: grid;
                    grid-template-columns: repeat(4, 1fr);
                    gap: 0.25rem;
                    background: var(--pv-surface-soft);
                    padding: 3px;
                    border-radius: 9px;
                    border: 1px solid var(--pv-border);
                }

                .pv-segmented.three {
                    grid-template-columns: repeat(3, 1fr);
                }

                .pv-segmented.two {
                    grid-template-columns: repeat(2, 1fr);
                }

                .pv-seg-btn {
                    background: transparent;
                    border: none;
                    border-radius: 7px;
                    padding: 0.38rem 0.25rem;
                    font-size: 0.7rem;
                    font-weight: 600;
                    color: var(--pv-muted);
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    gap: 0.25rem;
                    cursor: pointer;
                    transition: all 0.15s ease;
                }

                .pv-seg-btn.is-active {
                    background: var(--pv-surface);
                    color: var(--pv-accent);
                    box-shadow: 0 1px 4px rgba(15, 23, 42, 0.12);
                }

                .pv-range {
                    width: 100%;
                    accent-color: var(--pv-accent);
                    cursor: pointer;
                }

                .pv-toggle-btn {
                    width: 38px;
                    height: 22px;
                    border-radius: 999px;
                    border: 1px solid var(--pv-border);
                    background: var(--pv-surface-soft);
                    position: relative;
                    cursor: pointer;
                    transition: background 0.18s ease;
                    flex-shrink: 0;
                }

                .pv-toggle-btn.on {
                    background: var(--pv-accent);
                    border-color: var(--pv-accent);
                }

                .pv-toggle-knob {
                    width: 16px;
                    height: 16px;
                    border-radius: 50%;
                    background: #ffffff;
                    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
                    position: absolute;
                    top: 2px;
                    left: 2px;
                    transition: transform 0.18s ease;
                }

                .pv-toggle-btn.on .pv-toggle-knob {
                    transform: translateX(16px);
                }

                .pv-shortcuts-hint {
                    font-size: 0.67rem;
                    color: var(--pv-muted);
                    border-top: 1px solid var(--pv-border);
                    padding-top: 0.55rem;
                    line-height: 1.45;
                }

                /* ── Search Bar Strip ── */
                .pv-search-strip {
                    background: var(--pv-surface);
                    border-bottom: 1px solid var(--pv-border);
                    padding: 0.45rem 0.85rem;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 0.45rem;
                    flex-shrink: 0;
                    flex-wrap: wrap;
                }

                .pv-search-input {
                    width: min(290px, 50vw);
                    height: 30px;
                    border-radius: 8px;
                    border: 1px solid var(--pv-border);
                    background: var(--pv-surface-soft);
                    color: var(--pv-text);
                    padding: 0 0.65rem;
                    font-size: 0.78rem;
                }

                .pv-search-meta {
                    font-size: 0.72rem;
                    font-weight: 700;
                    color: var(--pv-muted);
                    white-space: nowrap;
                }

                /* ── Quick Annotate Toolbar & Page Overlay ── */
                .pv-annot-strip {
                    background: var(--pv-surface);
                    border-bottom: 1px solid var(--pv-border);
                    padding: 0.42rem 0.85rem;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 0.5rem;
                    flex-shrink: 0;
                    flex-wrap: wrap;
                }

                .pv-color-swatch {
                    width: 20px;
                    height: 20px;
                    border-radius: 999px;
                    border: 2px solid transparent;
                    cursor: pointer;
                    transition: transform 0.14s ease, border-color 0.14s ease;
                    flex-shrink: 0;
                }

                .pv-color-swatch.is-active {
                    border-color: var(--pv-text);
                    transform: scale(1.15);
                }

                .pv-annot-layer {
                    position: absolute;
                    inset: 0;
                    z-index: 4;
                    pointer-events: none;
                }

                .pv-annot-layer.is-drawing {
                    pointer-events: auto;
                    touch-action: none;
                    cursor: crosshair;
                }

                .pv-annot-svg {
                    position: absolute;
                    inset: 0;
                    width: 100%;
                    height: 100%;
                    pointer-events: none;
                }

                .pv-annot-rect {
                    position: absolute;
                    opacity: 0.34;
                    mix-blend-mode: multiply;
                    border-radius: 2px;
                    pointer-events: none;
                }

                .pv-annot-rect.draft {
                    outline: 1px dashed rgba(15, 23, 42, 0.55);
                }

                .pv-annot-del-btn {
                    position: absolute;
                    top: -9px;
                    right: -9px;
                    width: 18px;
                    height: 18px;
                    border-radius: 999px;
                    border: 1px solid #ffffff;
                    background: #ef4444;
                    color: #ffffff;
                    font-size: 12px;
                    line-height: 1;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    pointer-events: auto;
                    opacity: 0.92;
                }

                .pv-annot-note-wrap {
                    position: absolute;
                    transform: translate(-50%, -50%);
                    pointer-events: auto;
                    z-index: 6;
                }

                .pv-annot-note-pin {
                    width: 24px;
                    height: 24px;
                    border-radius: 7px;
                    border: 1.5px solid rgba(15, 23, 42, 0.35);
                    color: #0f172a;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    box-shadow: 0 3px 8px rgba(15, 23, 42, 0.2);
                }

                .pv-annot-note-bubble {
                    position: absolute;
                    top: 28px;
                    left: 0;
                    min-width: 130px;
                    max-width: 220px;
                    background: #fef9c3;
                    color: #0f172a;
                    border: 1px solid #eab308;
                    border-radius: 8px;
                    padding: 0.35rem 0.5rem;
                    font-size: 0.72rem;
                    line-height: 1.35;
                    box-shadow: 0 8px 18px rgba(15, 23, 42, 0.16);
                    display: none;
                    align-items: flex-start;
                    gap: 0.35rem;
                    word-break: break-word;
                }

                .pv-annot-note-wrap:hover .pv-annot-note-bubble,
                .pv-annot-note-bubble.is-expanded {
                    display: flex;
                }

                .pv-annot-note-del {
                    background: transparent;
                    border: none;
                    color: #e11d48;
                    padding: 1px;
                    cursor: pointer;
                    flex-shrink: 0;
                }

                .pv-annot-note-popover {
                    position: absolute;
                    width: 220px;
                    background: var(--pv-surface);
                    border: 1px solid var(--pv-border);
                    border-radius: 11px;
                    padding: 0.55rem;
                    box-shadow: 0 12px 28px rgba(15, 23, 42, 0.22);
                    display: flex;
                    flex-direction: column;
                    gap: 0.45rem;
                    z-index: 12;
                    pointer-events: auto;
                }

                .pv-annot-note-input {
                    width: 100%;
                    border: 1px solid var(--pv-border);
                    border-radius: 7px;
                    background: var(--pv-surface-soft);
                    color: var(--pv-text);
                    padding: 0.4rem 0.5rem;
                    font-size: 0.76rem;
                    resize: none;
                }

                .pv-annot-badge {
                    font-size: 0.65rem;
                    font-weight: 800;
                    background: var(--pv-accent);
                    color: #ffffff;
                    border-radius: 999px;
                    padding: 0 5px;
                    line-height: 1.35;
                }

                /* ── Workspace Body & Stage Column ── */
                .pv-workspace {
                    flex: 1;
                    min-height: 0;
                    display: flex;
                    position: relative;
                    overflow: hidden;
                }

                .pv-stage-col {
                    flex: 1;
                    min-width: 0;
                    min-height: 0;
                    position: relative;
                    display: flex;
                    flex-direction: column;
                    overflow: hidden;
                }

                /* Floating Translucent Annotation & Search Docks (No stage reflow) */
                .pv-floating-dock-top {
                    position: absolute;
                    top: 12px;
                    left: 50%;
                    transform: translateX(-50%);
                    z-index: 38;
                    max-width: calc(100% - 24px);
                    background: rgba(255, 255, 255, 0.92);
                    backdrop-filter: blur(16px);
                    -webkit-backdrop-filter: blur(16px);
                    border: 1px solid var(--pv-border);
                    border-radius: 16px;
                    padding: 0.4rem 0.65rem;
                    box-shadow: 0 14px 32px -12px rgba(15, 23, 42, 0.18), 0 4px 12px -4px rgba(79, 70, 229, 0.14);
                    display: inline-flex;
                    align-items: center;
                    gap: 0.45rem;
                    flex-wrap: wrap;
                    justify-content: center;
                }

                .pv-root.pv-theme-night .pv-floating-dock-top,
                .pv-root.pv-theme-night .pv-reader-dock {
                    background: rgba(19, 28, 49, 0.92);
                }

                /* Floating Bottom Glass Reader Dock */
                .pv-reader-dock {
                    position: absolute;
                    bottom: max(14px, env(safe-area-inset-bottom, 0px));
                    left: 50%;
                    transform: translateX(-50%);
                    z-index: 38;
                    max-width: calc(100% - 20px);
                    background: rgba(255, 255, 255, 0.92);
                    backdrop-filter: blur(16px);
                    -webkit-backdrop-filter: blur(16px);
                    border: 1px solid rgba(79, 70, 229, 0.16);
                    border-radius: 999px;
                    padding: 0.34rem 0.55rem;
                    box-shadow: 0 16px 36px -12px rgba(15, 23, 42, 0.2), 0 6px 16px -6px rgba(79, 70, 229, 0.18), inset 0 1px 0 rgba(255, 255, 255, 0.85);
                    display: inline-flex;
                    align-items: center;
                    gap: 0.32rem;
                    overflow-x: auto;
                    scrollbar-width: none;
                }

                .pv-reader-dock::-webkit-scrollbar { display: none; }

                .pv-dock-divider {
                    width: 1px;
                    height: 18px;
                    background: var(--pv-border);
                    flex-shrink: 0;
                    margin: 0 0.1rem;
                }

                .pv-thumb-sidebar {
                    width: 168px;
                    background: var(--pv-surface);
                    border-right: 1px solid var(--pv-border);
                    display: flex;
                    flex-direction: column;
                    flex-shrink: 0;
                }

                .pv-sidebar-tabs {
                    display: grid;
                    grid-template-columns: 1fr 1fr;
                    gap: 3px;
                    margin: 0.55rem 0.5rem 0.4rem;
                    padding: 3px;
                    background: var(--pv-surface-soft);
                    border: 1px solid var(--pv-border);
                    border-radius: 10px;
                    flex-shrink: 0;
                }

                .pv-sidebar-tab {
                    background: transparent;
                    border: none;
                    border-radius: 7px;
                    padding: 0.32rem 0.3rem;
                    font-size: 0.7rem;
                    font-weight: 550;
                    color: var(--pv-muted);
                    cursor: pointer;
                    transition: all 0.14s ease;
                }

                .pv-sidebar-tab.is-active {
                    background: var(--pv-surface);
                    color: var(--pv-accent);
                    box-shadow: 0 2px 6px -2px rgba(15, 23, 42, 0.12);
                }

                .pv-sidebar-list {
                    flex: 1;
                    overflow-y: auto;
                    padding: 0.5rem 0.5rem 1.25rem;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    gap: 0.55rem;
                }

                .pv-bookmark-note-box {
                    padding: 0.55rem;
                    border-top: 1px solid var(--pv-border);
                    background: var(--pv-surface-soft);
                    display: flex;
                    flex-direction: column;
                    gap: 0.3rem;
                    flex-shrink: 0;
                }

                .pv-bookmark-note-input {
                    width: 100%;
                    border: 1px solid var(--pv-border);
                    border-radius: 8px;
                    background: var(--pv-surface);
                    color: var(--pv-text);
                    padding: 0.35rem 0.45rem;
                    font-size: 0.72rem;
                }

                .pv-thumb-btn {
                    background: transparent;
                    border: 2px solid transparent;
                    border-radius: 10px;
                    padding: 0.3rem;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    gap: 0.24rem;
                    cursor: pointer;
                    transition: all 0.14s ease;
                    max-width: 144px;
                }

                .pv-thumb-btn:hover {
                    background: var(--pv-surface-soft);
                }

                .pv-thumb-btn.is-active {
                    border-color: var(--pv-accent);
                    background: rgba(79, 70, 229, 0.06);
                }

                .pv-thumb-frame {
                    position: relative;
                    border-radius: 0;
                    overflow: hidden;
                    box-shadow: 0 2px 8px rgba(15, 23, 42, 0.12);
                    background: #ffffff;
                    width: 122px;
                    max-width: 100%;
                    min-height: 78px;
                }

                .pv-thumb-frame.is-loading {
                    height: 88px;
                }

                .pv-sidebar-backdrop {
                    display: none;
                }

                .pv-thumb-skeleton {
                    position: absolute;
                    inset: 0;
                    background: linear-gradient(110deg, #f1f5f9 25%, #e2e8f0 45%, #f1f5f9 65%);
                    background-size: 200% 100%;
                    animation: pvShimmer 1.3s ease-in-out infinite;
                }

                @keyframes pvShimmer {
                    0% { background-position: 180% 0; }
                    100% { background-position: -20% 0; }
                }

                .pv-thumb-bookmark {
                    position: absolute;
                    top: 4px;
                    right: 4px;
                    width: 18px;
                    height: 18px;
                    border-radius: 50%;
                    background: var(--pv-accent);
                    color: #ffffff;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    box-shadow: 0 2px 5px rgba(0, 0, 0, 0.25);
                }

                .pv-thumb-canvas {
                    display: block;
                    width: 100%;
                    max-width: 100%;
                    height: auto;
                    opacity: 0;
                    filter: var(--pv-canvas-filter);
                    transition: opacity 0.18s ease;
                }

                .pv-thumb-frame.is-ready .pv-thumb-canvas {
                    opacity: 1;
                }

                .pv-thumb-num {
                    font-size: 0.68rem;
                    font-weight: 550;
                    color: var(--pv-muted);
                }

                .pv-thumb-note {
                    font-size: 0.66rem;
                    color: var(--pv-text);
                    max-width: 126px;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }

                .pv-thumb-btn.is-active .pv-thumb-num {
                    color: var(--pv-accent);
                }

                .pv-stage {
                    flex: 1;
                    min-width: 0;
                    position: relative;
                    display: flex;
                    flex-direction: column;
                    overflow: auto;
                    padding: 1.25rem 0.85rem 5.4rem;
                    touch-action: pan-x pan-y;
                    -webkit-overflow-scrolling: touch;
                }

                .pv-stage.has-top-dock {
                    padding-top: 4.1rem;
                }

                .pv-stage.has-two-docks {
                    padding-top: 7.1rem;
                }

                .pv-stage.is-empty {
                    padding: 0.75rem 0.85rem 1.75rem;
                }

                .pv-page-loading {
                    position: absolute;
                    inset: 0;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    background: linear-gradient(110deg, #f8fafc 20%, #eef2ff 48%, #f8fafc 76%);
                    background-size: 200% 100%;
                    animation: pvShimmer 1.35s ease-in-out infinite;
                    z-index: 2;
                    pointer-events: none;
                }

                .pv-page-loading-pill {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.45rem;
                    padding: 0.48rem 0.85rem;
                    border-radius: 999px;
                    background: rgba(255, 255, 255, 0.94);
                    border: 1px solid rgba(79, 70, 229, 0.18);
                    color: var(--pv-accent);
                    font-size: 0.76rem;
                    font-weight: 550;
                    box-shadow: 0 6px 18px -6px rgba(79, 70, 229, 0.25);
                }

                .pv-page-error {
                    position: absolute;
                    inset: 0;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    gap: 0.4rem;
                    color: #e11d48;
                    font-size: 0.8rem;
                    font-weight: 550;
                    z-index: 2;
                }

                .pv-pages-inner {
                    min-height: 100%;
                    min-width: 100%;
                    width: max-content;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: flex-start;
                    gap: 1rem;
                    transform-origin: center top;
                    transition: transform 0.08s linear;
                }

                .pv-pages-inner.is-centered {
                    justify-content: center;
                }

                .pv-pages-inner.is-double {
                    flex-direction: row;
                    flex-wrap: nowrap;
                    justify-content: center;
                    align-items: center;
                    gap: 1rem;
                }

                .pv-page-frame {
                    position: relative;
                    background: #ffffff;
                    box-shadow: 0 6px 22px rgba(15, 23, 42, 0.12), 0 1px 4px rgba(15, 23, 42, 0.06);
                    border: 1px solid var(--pv-border);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    flex-shrink: 0;
                }

                .pv-page-frame.is-search-match {
                    outline: 2px solid rgba(249, 115, 22, 0.55);
                }

                .pv-page-canvas {
                    display: block;
                    filter: var(--pv-canvas-filter);
                    transition: filter 0.2s ease;
                }

                /* Exact Search Highlight Overlay */
                .pv-highlight-layer {
                    position: absolute;
                    inset: 0;
                    pointer-events: none;
                    overflow: hidden;
                    z-index: 4;
                }

                .pv-search-highlight {
                    position: absolute;
                    border-radius: 3px;
                    background: var(--pv-hl-bg);
                    mix-blend-mode: var(--pv-hl-blend);
                    transform-origin: 0 0;
                    transition: background 0.15s ease;
                }

                .pv-search-highlight.is-active {
                    background: var(--pv-hl-active-bg);
                    box-shadow: 0 0 0 2px #ea580c;
                    z-index: 5;
                }

                /* Floating Resume Pill */
                .pv-resume-pill {
                    position: absolute;
                    bottom: 68px;
                    left: 50%;
                    transform: translateX(-50%);
                    z-index: 42;
                    background: #0f172a;
                    color: #ffffff;
                    padding: 0.42rem 0.55rem 0.42rem 0.9rem;
                    border-radius: 999px;
                    display: inline-flex;
                    align-items: center;
                    gap: 0.55rem;
                    font-size: 0.76rem;
                    font-weight: 550;
                    white-space: nowrap;
                    box-shadow: 0 12px 28px rgba(15, 23, 42, 0.35);
                }

                .pv-resume-go {
                    background: #4f46e5;
                    border: none;
                    color: #ffffff;
                    border-radius: 999px;
                    padding: 0.28rem 0.7rem;
                    font-size: 0.74rem;
                    font-weight: 700;
                    cursor: pointer;
                }

                .pv-resume-dismiss {
                    background: transparent;
                    border: none;
                    color: #94a3b8;
                    padding: 2px;
                    display: flex;
                    cursor: pointer;
                }

                /* Accessible Reflowed Text Reader Modal */
                .pv-text-overlay {
                    position: fixed;
                    inset: 0;
                    background: rgba(15, 23, 42, 0.55);
                    backdrop-filter: blur(4px);
                    z-index: 95;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    padding: 1rem;
                }

                .pv-text-modal {
                    width: min(680px, 100%);
                    max-height: 85vh;
                    background: var(--pv-surface);
                    color: var(--pv-text);
                    border: 1px solid var(--pv-border);
                    border-radius: 16px;
                    box-shadow: 0 24px 48px rgba(15, 23, 42, 0.28);
                    display: flex;
                    flex-direction: column;
                    overflow: hidden;
                }

                .pv-text-modal-head {
                    padding: 0.75rem 1rem;
                    border-bottom: 1px solid var(--pv-border);
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.6rem;
                }

                .pv-text-modal-body {
                    flex: 1;
                    overflow-y: auto;
                    padding: 1.15rem 1.25rem;
                    line-height: 1.65;
                    white-space: pre-wrap;
                    word-break: break-word;
                }

                .pv-text-mark {
                    background: #fde047;
                    color: #0f172a;
                    padding: 0 2px;
                    border-radius: 3px;
                }

                /* Accessibility Reading Guide Bar */
                .pv-reading-guide {
                    position: fixed;
                    left: 0;
                    right: 0;
                    height: 36px;
                    pointer-events: none;
                    background: rgba(79, 70, 229, 0.11);
                    border-top: 1px solid rgba(79, 70, 229, 0.35);
                    border-bottom: 1px solid rgba(79, 70, 229, 0.35);
                    z-index: 25;
                }

                /* Empty Dropzone, Indigo Depth UI & Password Card */
                .pv-dropzone-wrap {
                    flex: 0 0 auto;
                    width: 100%;
                    max-width: 680px;
                    margin: auto;
                    padding: 1rem 0.5rem 2.25rem;
                    display: flex;
                    flex-direction: column;
                    align-items: stretch;
                    justify-content: center;
                    justify-content: safe center;
                    gap: 1rem;
                }

                .pv-dropzone {
                    position: relative;
                    width: 100%;
                    height: 164px;
                    border: 1.5px dashed rgba(79, 70, 229, 0.34);
                    border-radius: 22px;
                    background: linear-gradient(135deg, rgb(238, 242, 255) 0%, rgb(224, 231, 255) 52%, rgb(233, 238, 255) 100%);
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    text-align: center;
                    padding: 1.15rem 1.25rem;
                    cursor: pointer;
                    box-shadow: var(--pv-depth-inset-lg), 0 12px 26px -16px rgba(79, 70, 229, 0.24);
                    transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.2s ease, box-shadow 0.2s ease;
                    overflow: hidden;
                }

                .pv-root.pv-theme-night .pv-dropzone {
                    background: linear-gradient(135deg, rgba(30, 41, 74, 0.92) 0%, rgba(23, 32, 60, 0.96) 100%);
                    border-color: rgba(129, 140, 248, 0.38);
                }

                .pv-dropzone::before {
                    content: '';
                    position: absolute;
                    inset: 8px;
                    border-radius: 16px;
                    border: 1px dashed rgba(79, 70, 229, 0.16);
                    pointer-events: none;
                }

                .pv-dropzone.dragging,
                .pv-dropzone:hover {
                    transform: translateY(-2px);
                    border-color: var(--pv-accent);
                    box-shadow: var(--pv-depth-inset-lg), 0 18px 34px -14px rgba(79, 70, 229, 0.32);
                }

                .pv-hero-emblem {
                    position: relative;
                    width: 82px;
                    height: 50px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    margin-bottom: 0.65rem;
                }

                .pv-paper-card {
                    position: absolute;
                    width: 32px;
                    height: 38px;
                    border-radius: 6px;
                    background: var(--pv-surface);
                    border: 1px solid rgba(79, 70, 229, 0.22);
                    box-shadow: 0 6px 14px -6px rgba(15, 23, 42, 0.16);
                    padding: 6px 4px;
                    display: flex;
                    flex-direction: column;
                    gap: 4px;
                    transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
                }

                .pv-paper-back { transform: translate(-18px, 3px) rotate(-13deg); opacity: 0.9; }
                .pv-paper-front { transform: translate(18px, 3px) rotate(13deg); opacity: 0.94; }
                .pv-mini-line { display: block; height: 3px; width: 100%; border-radius: 2px; background: rgba(79, 70, 229, 0.22); }
                .pv-mini-line.short { width: 65%; }
                .pv-dropzone:hover .pv-paper-back, .pv-dropzone.dragging .pv-paper-back { transform: translate(-22px, 0) rotate(-17deg); }
                .pv-dropzone:hover .pv-paper-front, .pv-dropzone.dragging .pv-paper-front { transform: translate(22px, 0) rotate(17deg); }

                .pv-dropzone-icon {
                    position: relative;
                    z-index: 2;
                    width: 44px;
                    height: 44px;
                    border-radius: 13px;
                    background: var(--pv-accent-grad);
                    color: #ffffff;
                    border: 1px solid rgba(255, 255, 255, 0.35);
                    box-shadow: 0 8px 18px -6px rgba(79, 70, 229, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.32);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                }

                .pv-dropzone-title {
                    font-size: 1rem;
                    font-weight: 550;
                    color: var(--pv-text);
                    margin: 0 0 0.2rem;
                    line-height: 1.3;
                    position: relative;
                    z-index: 2;
                }

                .pv-dropzone-title span { color: var(--pv-accent); }
                .pv-dropzone-sub {
                    font-size: 0.78rem;
                    font-weight: 450;
                    color: var(--pv-muted);
                    margin: 0;
                    line-height: 1.4;
                    position: relative;
                    z-index: 2;
                }

                .pv-capabilities {
                    display: grid;
                    grid-template-columns: repeat(3, minmax(0, 1fr));
                    gap: 0.5rem;
                    width: 100%;
                }

                .pv-cap-item {
                    background: var(--pv-surface);
                    border: 1px solid var(--pv-border);
                    border-radius: 12px;
                    padding: 0.55rem 0.65rem;
                    display: flex;
                    align-items: center;
                    gap: 0.45rem;
                    box-shadow: var(--pv-depth-card);
                }

                .pv-cap-icon {
                    color: var(--pv-accent);
                    display: inline-flex;
                    flex-shrink: 0;
                }

                .pv-cap-text { min-width: 0; }
                .pv-cap-text h3 {
                    margin: 0;
                    font-size: 0.74rem;
                    font-weight: 550;
                    color: var(--pv-text);
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }

                .pv-cap-text p {
                    margin: 0.08rem 0 0;
                    font-size: 0.65rem;
                    font-weight: 450;
                    color: var(--pv-muted);
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }

                .pv-offline-shelf {
                    width: 100%;
                    background: var(--pv-surface);
                    border: 1px solid var(--pv-border);
                    border-radius: 18px;
                    padding: 0.85rem;
                    display: flex;
                    flex-direction: column;
                    gap: 0.55rem;
                    box-shadow: var(--pv-depth-card);
                }

                .pv-offline-item {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.65rem;
                    padding: 0.55rem 0.72rem;
                    border-radius: 12px;
                    background: var(--pv-surface-soft);
                    border: 1px solid var(--pv-border);
                }

                .pv-offline-open-btn {
                    background: transparent;
                    border: none;
                    text-align: left;
                    flex: 1;
                    min-width: 0;
                    display: flex;
                    flex-direction: column;
                    gap: 0.12rem;
                    cursor: pointer;
                    padding: 0;
                    color: var(--pv-text);
                }

                .pv-loading-card {
                    width: min(360px, 100%);
                    margin: auto;
                    background: var(--pv-surface);
                    border: 1px solid var(--pv-border);
                    border-radius: 20px;
                    padding: 1.5rem 1.25rem;
                    box-shadow: var(--pv-depth-card);
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    gap: 0.75rem;
                    text-align: center;
                }

                .pv-loading-badge {
                    width: 46px;
                    height: 46px;
                    border-radius: 14px;
                    background: var(--pv-accent-grad);
                    color: #ffffff;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    box-shadow: 0 8px 18px -6px rgba(79, 70, 229, 0.42);
                }

                .pv-loading-bar {
                    width: 100%;
                    height: 6px;
                    border-radius: 999px;
                    background: rgba(79, 70, 229, 0.14);
                    overflow: hidden;
                }

                .pv-loading-bar-fill {
                    width: 48%;
                    height: 100%;
                    border-radius: 999px;
                    background: var(--pv-accent-grad);
                    animation: pvLoadSlide 1.15s ease-in-out infinite alternate;
                }

                @keyframes pvLoadSlide {
                    0% { transform: translateX(-15%); }
                    100% { transform: translateX(125%); }
                }

                .spin { animation: pvSpin 1s linear infinite; }
                @keyframes pvSpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }

                .pv-password-card {
                    max-width: 400px;
                    width: 100%;
                    background: var(--pv-surface);
                    border-radius: 20px;
                    border: 1px solid var(--pv-border);
                    padding: 1.5rem;
                    box-shadow: var(--pv-depth-card);
                    display: flex;
                    flex-direction: column;
                    gap: 0.85rem;
                    margin: auto;
                }

                .pv-pw-input {
                    width: 100%;
                    height: 38px;
                    border-radius: 8px;
                    border: 1px solid var(--pv-border);
                    background: var(--pv-surface-soft);
                    color: var(--pv-text);
                    padding: 0 0.75rem;
                    font-size: 0.85rem;
                }

                @media (max-width: 1024px) {
                    .pv-header {
                        padding: calc(env(safe-area-inset-top, 0px) + 0.48rem) 0.65rem 0.48rem;
                    }
                    .pv-hide-md {
                        display: none;
                    }
                }

                @media (max-width: 768px) {
                    .pv-dropzone { height: 148px; }
                    .pv-cap-item { padding: 0.38rem 0.42rem; gap: 0.3rem; }
                    .pv-cap-text h3 { font-size: 0.66rem; }
                    .pv-cap-text p { display: none; }
                }

                @media (max-width: 640px) {
                    .pv-header:not(.pv-header--bare) .pv-brand-icon {
                        display: none;
                    }

                    .pv-header {
                        gap: 0.35rem;
                        padding: calc(env(safe-area-inset-top, 0px) + 0.44rem) 0.55rem 0.44rem;
                    }

                    .pv-header-left {
                        gap: 0.32rem;
                    }

                    .pv-header-actions {
                        gap: 0.28rem;
                    }

                    .pv-doc-title {
                        font-size: 0.86rem;
                    }

                    .pv-doc-sub {
                        font-size: 0.62rem;
                    }

                    .pv-header-cluster {
                        border-radius: 10px;
                    }

                    .pv-sidebar-backdrop {
                        display: block;
                        position: absolute;
                        inset: 0;
                        background: rgba(15, 23, 42, 0.32);
                        backdrop-filter: blur(2px);
                        z-index: 42;
                    }

                    .pv-thumb-sidebar {
                        position: absolute;
                        top: 0;
                        bottom: 0;
                        left: 0;
                        width: 162px;
                        z-index: 44;
                        box-shadow: 8px 0 24px rgba(15, 23, 42, 0.18);
                    }

                    .pv-hide-sm {
                        display: none !important;
                    }

                    .pv-cluster-btn {
                        height: 26px;
                        padding: 0 0.38rem;
                    }

                    .pv-icon-btn.primary {
                        height: 28px;
                        width: 30px;
                        padding: 0;
                        justify-content: center;
                    }

                    .pv-icon-btn.compact {
                        width: 28px;
                        height: 28px;
                    }

                    .pv-bare-clear-btn {
                        font-size: 0.72rem;
                        padding: 0.2rem;
                    }

                    .pv-stage {
                        padding: 0.7rem 0.45rem 4.9rem;
                    }

                    .pv-floating-dock-top {
                        left: 8px;
                        right: 8px;
                        transform: none;
                        width: calc(100% - 16px);
                        max-width: none;
                        padding: 0.36rem 0.48rem;
                        gap: 0.32rem;
                    }

                    .pv-search-input {
                        flex: 1 1 110px;
                        width: auto;
                        min-width: 0;
                    }

                    .pv-reader-dock {
                        bottom: max(10px, env(safe-area-inset-bottom, 0px));
                        max-width: calc(100% - 16px);
                        padding: 0.25rem 0.38rem;
                        gap: 0.12rem;
                    }

                    .pv-reader-dock .pv-tool-btn {
                        width: 25px;
                        height: 25px;
                    }

                    .pv-reader-dock .pv-zoom-btn {
                        min-width: 34px;
                        height: 25px;
                        font-size: 0.67rem;
                        padding: 0 0.15rem;
                    }

                    .pv-reader-dock .pv-page-jump {
                        font-size: 0.68rem;
                        padding: 0 0.1rem;
                        gap: 0.18rem;
                    }

                    .pv-reader-dock .pv-page-input {
                        width: 27px;
                        height: 20px;
                        font-size: 0.68rem;
                    }

                    .pv-dock-divider {
                        height: 15px;
                        margin: 0 0.04rem;
                    }

                    .pv-resume-pill {
                        bottom: 58px;
                        font-size: 0.72rem;
                        padding: 0.34rem 0.5rem 0.34rem 0.75rem;
                    }

                    .pv-customize-backdrop {
                        display: block;
                        position: fixed;
                        inset: 0;
                        background: rgba(15, 23, 42, 0.44);
                        z-index: 90;
                    }

                    .pv-customize-popover {
                        position: fixed;
                        top: auto;
                        bottom: 0;
                        left: 0;
                        right: 0;
                        width: 100%;
                        max-width: 100vw;
                        border-radius: 18px 18px 0 0;
                        padding: 1rem 1rem calc(env(safe-area-inset-bottom, 0px) + 1.25rem);
                        max-height: 82vh;
                        z-index: 95;
                    }

                    .pv-mobile-actions-grid {
                        display: grid;
                        grid-template-columns: repeat(3, minmax(0, 1fr));
                        gap: 0.45rem;
                    }
                }

                @media (prefers-reduced-motion: reduce) {
                    .pv-stage,
                    .pv-page-canvas,
                    .pv-thumb-btn,
                    .pv-pages-inner {
                        scroll-behavior: auto;
                        transition: none;
                    }
                }
            `}</style>

            <a href="#pv-main-stage" className="pv-skip-link">Skip to document</a>
            <div className="pv-sr-only" aria-live="polite">{announcement}</div>

            <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                style={{ display: 'none' }}
                onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) loadPdfFile(f);
                }}
            />

            <header className={`pv-header ${!file && !loading ? 'pv-header--bare' : ''}`} role="banner">
                <div className="pv-header-left">
                    <button
                        type="button"
                        className="pv-bare-back-btn"
                        onClick={handleBack}
                        aria-label="Go back"
                    >
                        <ChevronLeft size={20} strokeWidth={2.1} />
                    </button>

                    {pdfDoc && !needsPassword && (
                        <button
                            type="button"
                            className={`pv-icon-btn compact ${showThumbnails ? 'is-active' : ''}`}
                            onClick={() => setShowThumbnails((s) => !s)}
                            aria-label="Toggle page thumbnails"
                            aria-expanded={showThumbnails}
                            title="Thumbnails & Bookmarks"
                        >
                            <PanelLeft size={16} />
                        </button>
                    )}

                    <BookOpen size={18} strokeWidth={2} className="pv-brand-icon" aria-hidden="true" />
                    <div className="pv-doc-meta">
                        <h1 className="pv-doc-title">{file ? file.name : 'PDF Viewer & Annotator'}</h1>
                        {file && (
                            <span className="pv-doc-sub">
                                {`${numPages || '...'} ${numPages === 1 ? 'page' : 'pages'} · ${formatFileSize(file.size)}`}
                            </span>
                        )}
                    </div>
                </div>

                <div className="pv-header-actions" ref={customMenuRef}>
                    {file ? (
                        <>
                            <div className="pv-header-cluster">
                                <button
                                    type="button"
                                    className={`pv-cluster-btn ${annotateMode ? 'is-active' : ''}`}
                                    onClick={() => setAnnotateMode((a) => !a)}
                                    aria-label="Annotate & highlight PDF"
                                    aria-expanded={annotateMode}
                                    title="Highlight & Margin Notes"
                                >
                                    <Highlighter size={14} />
                                    <span className="pv-hide-md">Annotate</span>
                                    {totalAnnotations > 0 && <span className="pv-annot-badge">{totalAnnotations}</span>}
                                </button>

                                <button
                                    type="button"
                                    className={`pv-cluster-btn ${showSearchBar ? 'is-active' : ''}`}
                                    onClick={() => {
                                        setShowSearchBar((s) => {
                                            const next = !s;
                                            if (next) setTimeout(() => searchInputRef.current?.focus(), 40);
                                            return next;
                                        });
                                    }}
                                    aria-label="Find text in PDF"
                                    aria-expanded={showSearchBar}
                                    title="Search (Ctrl+F)"
                                >
                                    <Search size={14} />
                                </button>

                                <button
                                    type="button"
                                    className={`pv-cluster-btn ${showCustomizeMenu ? 'is-active' : ''}`}
                                    onClick={() => {
                                        if (typeof window !== 'undefined' && window.innerWidth <= 900) {
                                            setShowThumbnails(false);
                                        }
                                        setShowChainMenu(false);
                                        setShowCustomizeMenu((s) => !s);
                                    }}
                                    aria-label="Customize reading view"
                                    aria-expanded={showCustomizeMenu}
                                    title="Customize view"
                                >
                                    <SlidersHorizontal size={14} />
                                </button>

                                <button
                                    type="button"
                                    className="pv-cluster-btn pv-hide-sm"
                                    onClick={handlePrint}
                                    aria-label="Print PDF"
                                    title="Print"
                                >
                                    <Printer size={14} />
                                </button>

                                <button
                                    type="button"
                                    className="pv-cluster-btn pv-hide-sm"
                                    onClick={() => fileInputRef.current?.click()}
                                    aria-label="Open another PDF"
                                    title="Open another PDF"
                                >
                                    <Upload size={14} />
                                    <span className="pv-hide-md">Open</span>
                                </button>

                                <div ref={chainMenuRef} className="pv-hide-sm" style={{ position: 'relative' }}>
                                    <button
                                        type="button"
                                        className={`pv-cluster-btn ${showChainMenu ? 'is-active' : ''}`}
                                        onClick={() => {
                                            if (typeof window !== 'undefined' && window.innerWidth <= 900) {
                                                setShowThumbnails(false);
                                            }
                                            setShowCustomizeMenu(false);
                                            setShowChainMenu((s) => !s);
                                        }}
                                        aria-label="Send PDF to another workspace tool"
                                        aria-expanded={showChainMenu}
                                        title="Send to another tool"
                                    >
                                        <Send size={14} />
                                        <span className="pv-hide-md">Send</span>
                                    </button>
                                </div>
                            </div>

                            <button
                                type="button"
                                className="pv-icon-btn primary"
                                onClick={handleDownloadCopy}
                                disabled={exporting}
                                aria-label="Save PDF"
                            >
                                <Download size={14} />
                                <span className="pv-hide-sm">
                                    {exporting ? 'Saving...' : totalAnnotations > 0 ? 'Save Annotated' : 'Save'}
                                </span>
                            </button>

                            <button
                                type="button"
                                className="pv-bare-clear-btn"
                                onClick={handleCloseDocument}
                                title="Close current PDF"
                            >
                                Clear
                            </button>
                        </>
                    ) : (
                        <button
                            type="button"
                            className={`pv-icon-btn compact bare ${showCustomizeMenu ? 'is-active' : ''}`}
                            onClick={() => setShowCustomizeMenu((s) => !s)}
                            aria-label="Customize reading view"
                            aria-expanded={showCustomizeMenu}
                            title="Customize view"
                        >
                            <SlidersHorizontal size={15} />
                        </button>
                    )}
                </div>

                {pdfDoc && !needsPassword && (
                    <div className="pv-progress-line" style={{ width: `${progressPct}%` }} aria-hidden="true" />
                )}
            </header>

            {error && !needsPassword && (
                <div role="alert" style={{ margin: '0.75rem auto 0', padding: '0.55rem 0.9rem', borderRadius: '10px', background: '#fff1f2', color: '#e11d48', fontSize: '0.8rem', fontWeight: 550, display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                    <AlertCircle size={15} />
                    <span>{error}</span>
                </div>
            )}

            <div className="pv-workspace">
                {showThumbnails && pdfDoc && !needsPassword && (
                    <>
                        <div
                            className="pv-sidebar-backdrop"
                            onClick={() => setShowThumbnails(false)}
                            aria-hidden="true"
                        />
                        <aside className="pv-thumb-sidebar" aria-label="Page thumbnails and bookmarks">
                        <div className="pv-sidebar-tabs">
                            <button
                                type="button"
                                className={`pv-sidebar-tab ${sidebarTab === 'all' ? 'is-active' : ''}`}
                                onClick={() => setSidebarTab('all')}
                            >
                                Pages ({numPages})
                            </button>
                            <button
                                type="button"
                                className={`pv-sidebar-tab ${sidebarTab === 'saved' ? 'is-active' : ''}`}
                                onClick={() => setSidebarTab('saved')}
                            >
                                Saved ({bookmarkedPages.length})
                            </button>
                        </div>

                        <div className="pv-sidebar-list">
                            {sidebarPages.length === 0 ? (
                                <span style={{ fontSize: '0.74rem', color: 'var(--pv-muted)', textAlign: 'center', padding: '1.5rem 0.5rem' }}>
                                    Tap Bookmark to save important pages here.
                                </span>
                            ) : (
                                sidebarPages.map((pageNum) => (
                                    <PdfThumbnail
                                        key={pageNum}
                                        pdfDoc={pdfDoc}
                                        pageNumber={pageNum}
                                        rotation={rotation}
                                        isActive={currentPage === pageNum}
                                        isBookmarked={Object.prototype.hasOwnProperty.call(bookmarks, pageNum)}
                                        noteText={bookmarks[pageNum]}
                                        onSelect={(p) => {
                                            jumpToPage(p);
                                            if (window.innerWidth <= 768) setShowThumbnails(false);
                                        }}
                                    />
                                ))
                            )}
                        </div>

                        {isCurrentBookmarked && (
                            <div className="pv-bookmark-note-box">
                                <label className="pv-pref-label" htmlFor="pv-bm-note">Page {currentPage} Note</label>
                                <input
                                    id="pv-bm-note"
                                    type="text"
                                    className="pv-bookmark-note-input"
                                    placeholder="e.g. Important formula"
                                    value={bookmarks[currentPage] || ''}
                                    onChange={(e) => updateBookmarkNote(currentPage, e.target.value)}
                                />
                            </div>
                        )}
                        </aside>
                    </>
                )}

                <div className="pv-stage-col">
                    {annotateMode && pdfDoc && !needsPassword && (
                        <div className="pv-floating-dock-top" role="toolbar" aria-label="PDF annotation tools">
                            <div className="pv-tool-group">
                                <button
                                    type="button"
                                    className={`pv-tool-btn ${annotTool === 'rect' ? 'is-active' : ''}`}
                                    onClick={() => setAnnotTool('rect')}
                                    aria-label="Highlight rectangle tool"
                                    title="Drag to highlight text area"
                                >
                                    <Highlighter size={14} />
                                </button>
                                <button
                                    type="button"
                                    className={`pv-tool-btn ${annotTool === 'freehand' ? 'is-active' : ''}`}
                                    onClick={() => setAnnotTool('freehand')}
                                    aria-label="Freehand pen tool"
                                    title="Draw freehand underline or mark"
                                >
                                    <PenTool size={14} />
                                </button>
                                <button
                                    type="button"
                                    className={`pv-tool-btn ${annotTool === 'note' ? 'is-active' : ''}`}
                                    onClick={() => setAnnotTool('note')}
                                    aria-label="Margin note tool"
                                    title="Tap page to drop a margin note"
                                >
                                    <StickyNote size={14} />
                                </button>
                            </div>

                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.32rem' }} aria-label="Annotation color">
                                {HIGHLIGHT_COLORS.map((swatch) => (
                                    <button
                                        key={swatch.id}
                                        type="button"
                                        className={`pv-color-swatch ${annotColor === swatch.hex ? 'is-active' : ''}`}
                                        style={{ background: swatch.hex }}
                                        onClick={() => setAnnotColor(swatch.hex)}
                                        aria-label={`Use ${swatch.label} color`}
                                        title={swatch.label}
                                    />
                                ))}
                            </div>

                            <div className="pv-tool-group">
                                <button
                                    type="button"
                                    className="pv-tool-btn"
                                    onClick={handleUndoPageAnnotation}
                                    disabled={currentPageAnnotCount === 0}
                                    aria-label="Undo last annotation on current page"
                                    title="Undo last mark on page"
                                >
                                    <Undo2 size={14} />
                                </button>
                                <button
                                    type="button"
                                    className="pv-tool-btn"
                                    onClick={handleClearPageAnnotations}
                                    disabled={currentPageAnnotCount === 0}
                                    aria-label="Clear annotations on current page"
                                    title="Clear current page marks"
                                >
                                    <Trash2 size={14} />
                                </button>
                            </div>

                            <span className="pv-search-meta pv-hide-sm">
                                {annotTool === 'rect'
                                    ? 'Drag to highlight'
                                    : annotTool === 'freehand'
                                        ? 'Draw on page'
                                        : 'Tap page to pin note'}
                            </span>

                            <button
                                type="button"
                                className="pv-tool-btn"
                                onClick={() => setAnnotateMode(false)}
                                aria-label="Done annotating"
                            >
                                <X size={15} />
                            </button>
                        </div>
                    )}

                    {showSearchBar && pdfDoc && !needsPassword && (
                        <form
                            className="pv-floating-dock-top"
                            style={{ top: annotateMode ? '64px' : '12px' }}
                            role="search"
                            onSubmit={(e) => {
                                e.preventDefault();
                                runSearch(searchQuery);
                            }}
                        >
                            <input
                                ref={searchInputRef}
                                type="search"
                                className="pv-search-input"
                                placeholder="Find & highlight in PDF..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                aria-label="Find and highlight text in PDF"
                            />
                            <button type="submit" className="pv-icon-btn" style={{ height: '28px' }} disabled={searching || !searchQuery.trim()}>
                                {searching ? '...' : 'Find'}
                            </button>
                            {activeSearchQuery && !searching && (
                                searchMatches.length > 0 ? (
                                    <>
                                        <span className="pv-search-meta">
                                            {activeMatchIdx + 1} / {searchMatches.length}
                                        </span>
                                        <button type="button" className="pv-tool-btn" onClick={() => cycleMatch(-1)} aria-label="Previous match">
                                            <ChevronLeft size={15} />
                                        </button>
                                        <button type="button" className="pv-tool-btn" onClick={() => cycleMatch(1)} aria-label="Next match">
                                            <ChevronRight size={15} />
                                        </button>
                                    </>
                                ) : (
                                    <span className="pv-search-meta">0 matches</span>
                                )
                            )}
                            <button
                                type="button"
                                className="pv-tool-btn"
                                onClick={() => {
                                    setShowSearchBar(false);
                                    setActiveSearchQuery('');
                                    setSearchMatches([]);
                                }}
                                aria-label="Close search"
                            >
                                <X size={15} />
                            </button>
                        </form>
                    )}

                    <main
                        id="pv-main-stage"
                        ref={stageRef}
                        className={`pv-stage ${!file && !loading ? 'is-empty' : ''} ${(annotateMode && showSearchBar) ? 'has-two-docks' : (annotateMode || showSearchBar) ? 'has-top-dock' : ''}`}
                        data-allow-pinch="true"
                        role="main"
                        aria-label="PDF document pages"
                        onMouseMove={(e) => {
                            if (readingGuide) setGuideY(e.clientY);
                        }}
                        onTouchStart={handleTouchStart}
                        onTouchMove={handleTouchMove}
                        onTouchEnd={handleTouchEnd}
                    >
                    {readingGuide && pdfDoc && !needsPassword && (
                        <div className="pv-reading-guide" style={{ top: `${Math.max(48, guideY - 18)}px` }} aria-hidden="true" />
                    )}

                    {needsPassword ? (
                        <form
                            className="pv-password-card"
                            onSubmit={(e) => {
                                e.preventDefault();
                                if (file && passwordInput) loadPdfFile(file, passwordInput);
                            }}
                        >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700 }}>
                                <Lock size={17} style={{ color: 'var(--pv-accent)' }} />
                                <span>Password Required</span>
                            </div>
                            <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--pv-muted)' }}>
                                This PDF is encrypted. Enter its password to view it locally.
                            </p>
                            {error && (
                                <span style={{ fontSize: '0.76rem', color: '#e11d48', fontWeight: 550 }}>{error}</span>
                            )}
                            <input
                                type="password"
                                className="pv-pw-input"
                                placeholder="Enter PDF password"
                                value={passwordInput}
                                onChange={(e) => setPasswordInput(e.target.value)}
                                autoFocus
                            />
                            <button type="submit" className="pv-icon-btn primary" style={{ justifyContent: 'center', height: '38px' }}>
                                Unlock & View
                            </button>
                        </form>
                    ) : !file && !loading ? (
                        <div className="pv-dropzone-wrap">
                            <div
                                role="button"
                                tabIndex={0}
                                className={`pv-dropzone ${isDraggingOver ? 'dragging' : ''}`}
                                onClick={() => fileInputRef.current?.click()}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault();
                                        fileInputRef.current?.click();
                                    }
                                }}
                            >
                                <div className="pv-hero-emblem" aria-hidden="true">
                                    <span className="pv-paper-card pv-paper-back">
                                        <span className="pv-mini-line" />
                                        <span className="pv-mini-line short" />
                                    </span>
                                    <span className="pv-paper-card pv-paper-front">
                                        <span className="pv-mini-line" />
                                        <span className="pv-mini-line short" />
                                    </span>
                                    <span className="pv-dropzone-icon">
                                        <BookOpen size={20} strokeWidth={2.1} />
                                    </span>
                                </div>
                                <p className="pv-dropzone-title">
                                    Drop PDF here or <span>browse</span>
                                </p>
                                <p className="pv-dropzone-sub">
                                    Read, highlight text, pin margin notes &amp; save locally
                                </p>
                            </div>

                            <div className="pv-capabilities">
                                <div className="pv-cap-item">
                                    <span className="pv-cap-icon"><Highlighter size={14} strokeWidth={2} /></span>
                                    <div className="pv-cap-text">
                                        <h3>Highlight &amp; Ink</h3>
                                        <p>Mark passages cleanly</p>
                                    </div>
                                </div>
                                <div className="pv-cap-item">
                                    <span className="pv-cap-icon"><StickyNote size={14} strokeWidth={2} /></span>
                                    <div className="pv-cap-text">
                                        <h3>Margin Notes</h3>
                                        <p>Pin page reminders</p>
                                    </div>
                                </div>
                                <div className="pv-cap-item">
                                    <span className="pv-cap-icon"><Sparkles size={14} strokeWidth={2} /></span>
                                    <div className="pv-cap-text">
                                        <h3>Reading Themes</h3>
                                        <p>Light, Sepia &amp; Night</p>
                                    </div>
                                </div>
                            </div>

                            {offlineShelf.length > 0 && (
                                <section className="pv-offline-shelf" aria-label="Saved Offline Notes">
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.76rem', fontWeight: 550, color: 'var(--pv-text)' }}>
                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                                            <HardDrive size={14} style={{ color: 'var(--pv-accent)' }} />
                                            Offline Library ({offlineShelf.length})
                                        </span>
                                        <span style={{ fontSize: '0.68rem', color: 'var(--pv-muted)', fontWeight: 500 }}>Available offline</span>
                                    </div>

                                    {offlineShelf.map((item) => (
                                        <div key={item.id} className="pv-offline-item">
                                            <button
                                                type="button"
                                                className="pv-offline-open-btn"
                                                onClick={() => {
                                                    const f = toOfflineFile(item);
                                                    if (f) loadPdfFile(f);
                                                }}
                                            >
                                                <span style={{ fontSize: '0.82rem', fontWeight: 550, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                    {item.title}
                                                </span>
                                                <span style={{ fontSize: '0.68rem', color: 'var(--pv-muted)', fontWeight: 450 }}>
                                                    {item.subject} · {item.pages || 1} pages · {formatFileSize(item.sizeBytes)}
                                                </span>
                                            </button>

                                            <button
                                                type="button"
                                                className="pv-tool-btn"
                                                aria-label={`Remove ${item.title} from offline library`}
                                                onClick={async () => {
                                                    await removeOfflineNote(item.id);
                                                    setOfflineShelf((prev) => prev.filter((x) => x.id !== item.id));
                                                }}
                                            >
                                                <Trash2 size={14} />
                                            </button>
                                        </div>
                                    ))}
                                </section>
                            )}
                        </div>
                    ) : loading && !pdfDoc ? (
                        <div className="pv-loading-card" role="status" aria-live="polite">
                            <span className="pv-loading-badge">
                                <RotateCw size={20} className="spin" />
                            </span>
                            <div style={{ fontSize: '0.92rem', fontWeight: 550, color: 'var(--pv-text)' }}>
                                Opening PDF locally...
                            </div>
                            <div className="pv-loading-bar" aria-hidden="true">
                                <div className="pv-loading-bar-fill" />
                            </div>
                        </div>
                    ) : (
                        <div
                            className={`pv-pages-inner ${viewMode !== 'scroll' ? 'is-centered' : ''} ${isTwoUpDesktop ? 'is-double' : ''}`}
                            style={{ transform: pinchRatio !== 1 ? `scale(${pinchRatio})` : undefined }}
                        >
                            {visiblePages.map((pageNum) => (
                                <PdfPageCanvas
                                    key={pageNum}
                                    pdfDoc={pdfDoc}
                                    pageNumber={pageNum}
                                    zoom={zoom}
                                    rotation={rotation}
                                    fitMode={fitMode}
                                    maxPageWidth={maxPageWidth}
                                    maxPageHeight={maxPageHeight}
                                    viewMode={viewMode}
                                    searchQuery={activeSearchQuery}
                                    activeMatch={activeMatch}
                                    annotateMode={annotateMode}
                                    annotTool={annotTool}
                                    annotColor={annotColor}
                                    pageAnnotations={annotationsByPage[pageNum] || []}
                                    onAddAnnotation={handleAddAnnotation}
                                    onRemoveAnnotation={handleRemoveAnnotation}
                                    onBecomeVisible={handleVisiblePageChange}
                                />
                            ))}
                        </div>
                    )}
                </main>

                {pdfDoc && !needsPassword && (
                    <nav className="pv-reader-dock" aria-label="Document controls">
                        <button
                            type="button"
                            className="pv-tool-btn"
                            onClick={() => jumpToPage(currentPage - pageStep)}
                            disabled={currentPage <= 1}
                            aria-label="Previous page"
                        >
                            <ChevronLeft size={15} />
                        </button>

                        <form
                            className="pv-page-jump"
                            onSubmit={(e) => {
                                e.preventDefault();
                                const parsed = parseInt(pageInput, 10);
                                if (!Number.isNaN(parsed)) jumpToPage(parsed);
                            }}
                        >
                            <input
                                type="text"
                                inputMode="numeric"
                                className="pv-page-input"
                                value={pageInput}
                                onChange={(e) => setPageInput(e.target.value)}
                                onBlur={() => {
                                    const parsed = parseInt(pageInput, 10);
                                    if (!Number.isNaN(parsed)) jumpToPage(parsed);
                                    else setPageInput(String(currentPage));
                                }}
                                aria-label="Current page number"
                            />
                            <span>/ {numPages}</span>
                        </form>

                        <button
                            type="button"
                            className="pv-tool-btn"
                            onClick={() => jumpToPage(currentPage + pageStep)}
                            disabled={currentPage + (isTwoUpDesktop ? 1 : 0) >= numPages}
                            aria-label="Next page"
                        >
                            <ChevronRight size={15} />
                        </button>

                        <span className="pv-dock-divider" aria-hidden="true" />

                        <button
                            type="button"
                            className="pv-tool-btn"
                            onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
                            disabled={zoom <= 0.5}
                            aria-label="Zoom out"
                        >
                            <ZoomOut size={14} />
                        </button>
                        <button
                            type="button"
                            className="pv-zoom-btn"
                            onClick={() => setZoom(1)}
                            aria-label="Reset zoom to 100%"
                            title="Reset zoom"
                        >
                            {Math.round(zoom * pinchRatio * 100)}%
                        </button>
                        <button
                            type="button"
                            className="pv-tool-btn"
                            onClick={() => setZoom((z) => Math.min(3.0, Number((z + 0.15).toFixed(2))))}
                            disabled={zoom >= 3.0}
                            aria-label="Zoom in"
                        >
                            <ZoomIn size={14} />
                        </button>

                        <span className="pv-dock-divider" aria-hidden="true" />

                        <button
                            type="button"
                            className={`pv-tool-btn ${isCurrentBookmarked ? 'is-active' : ''}`}
                            onClick={() => toggleBookmark(currentPage)}
                            aria-label={isCurrentBookmarked ? 'Remove bookmark' : 'Bookmark page'}
                            title={isCurrentBookmarked ? 'Bookmarked (B)' : 'Bookmark page (B)'}
                        >
                            <Bookmark size={14} fill={isCurrentBookmarked ? 'currentColor' : 'none'} />
                        </button>
                        <button
                            type="button"
                            className="pv-tool-btn"
                            onClick={openTextView}
                            aria-label="Read clean extracted text"
                            title="Readable Text & Copy"
                        >
                            <AlignLeft size={14} />
                        </button>
                        <button
                            type="button"
                            className="pv-tool-btn"
                            onClick={() => setRotation((r) => (r + 90) % 360)}
                            aria-label="Rotate clockwise 90 degrees"
                            title="Rotate (R)"
                        >
                            <RotateCw size={14} />
                        </button>
                        <button
                            type="button"
                            className="pv-tool-btn pv-hide-sm"
                            onClick={toggleFullscreen}
                            aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                            title="Fullscreen (F)"
                        >
                            {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                        </button>
                    </nav>
                )}

                {resumePromptPage && pdfDoc && !needsPassword && (
                    <div className="pv-resume-pill" role="status">
                        <span>Last viewed Page {resumePromptPage}</span>
                        <button type="button" className="pv-resume-go" onClick={() => jumpToPage(resumePromptPage)}>
                            Resume
                        </button>
                        <button type="button" className="pv-resume-dismiss" onClick={() => setResumePromptPage(null)} aria-label="Dismiss resume prompt">
                            <X size={14} />
                        </button>
                    </div>
                )}
            </div>
            </div>

            {showTextModal && (
                <div className="pv-text-overlay" onClick={() => setShowTextModal(false)}>
                    <div
                        className="pv-text-modal"
                        role="dialog"
                        aria-modal="true"
                        aria-label={`Readable text for page ${currentPage}`}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="pv-text-modal-head">
                            <span style={{ fontWeight: 700, fontSize: '0.86rem' }}>
                                Page {currentPage} · Readable Text
                            </span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                                <button
                                    type="button"
                                    className="pv-tool-btn"
                                    onClick={() => setTextFontSize((s) => Math.max(12, s - 1))}
                                    aria-label="Decrease text size"
                                >
                                    <ZoomOut size={14} />
                                </button>
                                <button
                                    type="button"
                                    className="pv-tool-btn"
                                    onClick={() => setTextFontSize((s) => Math.min(24, s + 1))}
                                    aria-label="Increase text size"
                                >
                                    <ZoomIn size={14} />
                                </button>
                                <button
                                    type="button"
                                    className="pv-icon-btn"
                                    onClick={handleCopyPageText}
                                >
                                    {copiedText ? <Check size={13} color="#10b981" /> : <Copy size={13} />}
                                    <span>{copiedText ? 'Copied' : 'Copy'}</span>
                                </button>
                                <button
                                    type="button"
                                    className="pv-tool-btn"
                                    onClick={() => setShowTextModal(false)}
                                    aria-label="Close readable text view"
                                >
                                    <X size={16} />
                                </button>
                            </div>
                        </div>

                        <div className="pv-text-modal-body" style={{ fontSize: `${textFontSize}px` }}>
                            {activeSearchQuery ? (
                                extractedPageText.split(new RegExp(`(${activeSearchQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi')).map((part, idx) => (
                                    part.toLowerCase() === activeSearchQuery.toLowerCase()
                                        ? <mark key={idx} className="pv-text-mark">{part}</mark>
                                        : <React.Fragment key={idx}>{part}</React.Fragment>
                                ))
                            ) : extractedPageText}
                        </div>
                    </div>
                </div>
            )}

            {showCustomizeMenu && (
                <>
                    <div
                        className="pv-customize-backdrop"
                        onClick={() => setShowCustomizeMenu(false)}
                        aria-hidden="true"
                    />
                    <div ref={customPopoverRef} className="pv-customize-popover" role="dialog" aria-label="Reader customization">
                        <div className="pv-pop-header">
                            <span>Customize Reader</span>
                            <button
                                type="button"
                                className="pv-tool-btn"
                                onClick={() => setShowCustomizeMenu(false)}
                                aria-label="Close customization menu"
                            >
                                <X size={15} />
                            </button>
                        </div>

                        {file && (
                            <div className="pv-mobile-actions-grid">
                                <button
                                    type="button"
                                    className="pv-icon-btn"
                                    style={{ justifyContent: 'center' }}
                                    onClick={() => {
                                        setShowCustomizeMenu(false);
                                        fileInputRef.current?.click();
                                    }}
                                >
                                    <Upload size={13} />
                                    <span>Open</span>
                                </button>
                                <button
                                    type="button"
                                    className="pv-icon-btn"
                                    style={{ justifyContent: 'center' }}
                                    onClick={() => {
                                        setShowCustomizeMenu(false);
                                        handlePrint();
                                    }}
                                >
                                    <Printer size={13} />
                                    <span>Print</span>
                                </button>
                                <button
                                    type="button"
                                    className="pv-icon-btn"
                                    style={{ justifyContent: 'center' }}
                                    onClick={() => {
                                        setShowCustomizeMenu(false);
                                        setShowChainMenu(true);
                                    }}
                                >
                                    <Send size={13} />
                                    <span>Send To</span>
                                </button>
                            </div>
                        )}

                        <div className="pv-pref-section">
                            <span className="pv-pref-label">Reading Theme</span>
                            <div className="pv-segmented">
                                <button
                                    type="button"
                                    className={`pv-seg-btn ${theme === 'light' ? 'is-active' : ''}`}
                                    onClick={() => setTheme('light')}
                                >
                                    <Sun size={12} />
                                    <span>Light</span>
                                </button>
                                <button
                                    type="button"
                                    className={`pv-seg-btn ${theme === 'sepia' ? 'is-active' : ''}`}
                                    onClick={() => setTheme('sepia')}
                                >
                                    <BookOpen size={12} />
                                    <span>Sepia</span>
                                </button>
                                <button
                                    type="button"
                                    className={`pv-seg-btn ${theme === 'contrast' ? 'is-active' : ''}`}
                                    onClick={() => setTheme('contrast')}
                                    title="Sharpen faded scans"
                                >
                                    <Contrast size={12} />
                                    <span>Crisp</span>
                                </button>
                                <button
                                    type="button"
                                    className={`pv-seg-btn ${theme === 'night' ? 'is-active' : ''}`}
                                    onClick={() => setTheme('night')}
                                >
                                    <Moon size={12} />
                                    <span>Night</span>
                                </button>
                            </div>
                        </div>

                        <div className="pv-pref-section">
                            <span className="pv-pref-label">Page Layout</span>
                            <div className="pv-segmented three">
                                <button
                                    type="button"
                                    className={`pv-seg-btn ${viewMode === 'scroll' ? 'is-active' : ''}`}
                                    onClick={() => setViewMode('scroll')}
                                >
                                    <ScrollText size={12} />
                                    <span>Scroll</span>
                                </button>
                                <button
                                    type="button"
                                    className={`pv-seg-btn ${viewMode === 'single' ? 'is-active' : ''}`}
                                    onClick={() => setViewMode('single')}
                                >
                                    <BookOpen size={12} />
                                    <span>Single</span>
                                </button>
                                <button
                                    type="button"
                                    className={`pv-seg-btn ${viewMode === 'double' ? 'is-active' : ''}`}
                                    onClick={() => setViewMode('double')}
                                    title="2-page spread on wide screens"
                                >
                                    <Columns size={12} />
                                    <span>2-Page</span>
                                </button>
                            </div>
                        </div>

                        <div className="pv-pref-section">
                            <span className="pv-pref-label">Fit Mode</span>
                            <div className="pv-segmented two">
                                <button
                                    type="button"
                                    className={`pv-seg-btn ${fitMode === 'width' ? 'is-active' : ''}`}
                                    onClick={() => { setFitMode('width'); setZoom(1); }}
                                >
                                    <span>Fit Width</span>
                                </button>
                                <button
                                    type="button"
                                    className={`pv-seg-btn ${fitMode === 'page' ? 'is-active' : ''}`}
                                    onClick={() => { setFitMode('page'); setZoom(1); }}
                                >
                                    <span>Fit Page</span>
                                </button>
                            </div>
                        </div>

                        <div className="pv-pref-section">
                            <div className="pv-pref-row">
                                <span className="pv-pref-label">Zoom Level</span>
                                <span>{Math.round(zoom * 100)}%</span>
                            </div>
                            <input
                                type="range"
                                min="0.5"
                                max="3"
                                step="0.05"
                                className="pv-range"
                                value={zoom}
                                onChange={(e) => setZoom(parseFloat(e.target.value))}
                                aria-label="Zoom percentage"
                            />
                        </div>

                        <div className="pv-pref-section">
                            <div className="pv-pref-row">
                                <span className="pv-pref-label">Page Brightness</span>
                                <span>{brightness}%</span>
                            </div>
                            <input
                                type="range"
                                min="65"
                                max="115"
                                step="1"
                                className="pv-range"
                                value={brightness}
                                onChange={(e) => setBrightness(parseInt(e.target.value, 10))}
                                aria-label="Page brightness"
                            />
                        </div>

                        <div className="pv-pref-row">
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                                <Eye size={13} />
                                Reading Ruler Guide
                            </span>
                            <button
                                type="button"
                                role="switch"
                                aria-checked={readingGuide}
                                className={`pv-toggle-btn ${readingGuide ? 'on' : ''}`}
                                onClick={() => setReadingGuide((v) => !v)}
                                aria-label="Toggle reading ruler guide"
                            >
                                <span className="pv-toggle-knob" />
                            </button>
                        </div>

                        <div className="pv-shortcuts-hint">
                            Pinch or <strong>double-tap</strong> to zoom · <strong>B</strong> bookmark · <strong>Ctrl+F</strong> highlight search
                        </div>
                    </div>
                </>
            )}

            {showChainMenu && file && (
                <>
                    <div
                        className="pv-customize-backdrop"
                        onClick={() => setShowChainMenu(false)}
                        aria-hidden="true"
                    />
                    <div ref={chainPopoverRef} className="pv-customize-popover" role="dialog" aria-label="Send to tool">
                        <div className="pv-pop-header">
                            <span>Send {totalAnnotations > 0 ? 'Annotated ' : ''}PDF To</span>
                            <button
                                type="button"
                                className="pv-tool-btn"
                                onClick={() => setShowChainMenu(false)}
                                aria-label="Close send menu"
                            >
                                <X size={15} />
                            </button>
                        </div>
                        <ToolChainActions
                            currentToolId="pdf-viewer"
                            fileCount={1}
                            title="Next workflow step"
                            onPrepareFiles={async () => {
                                const f = await buildAnnotatedExportFile();
                                return f ? [f] : [];
                            }}
                        />
                    </div>
                </>
            )}
        </div>
    );
};

export default PdfViewer;
