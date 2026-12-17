import SEO from '../../components/SEO';
import { buildToolStructuredData } from '../../utils/seoSchemas';
import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { 
    FileText, Download, ArrowRight,
    X, RotateCw, Pencil,
    ChevronLeft, ChevronRight, AlertCircle,
    Plus, Scissors, Check, Copy, Split,
    Crop, ZoomIn, ZoomOut, FlipHorizontal, FlipVertical,
    Eye, Minimize2, Droplets, Lock, Unlock
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PDFDocument } from 'pdf-lib';
import { loadEditablePdfDoc } from '../../utils/pdfLoadSafe';
import { applyPageTransformsToExportDoc } from '../../utils/pdfTransformHelpers';
import * as pdfjsLib from 'pdfjs-dist';
import { configurePdfWorker } from '../../utils/pdfWorker';
import JSZip from 'jszip';
import { useDebouncedCallback } from '../../hooks/useDebouncedCallback';
import {
    isPdfFile,
    computeThumbnailScale,
    formatBytesCompact,
    canvasToThumbnailUrl
} from '../../utils/pdfMergeHelpers';
import {
    parsePageRange,
    hasReversedPageRange,
    formatPageRangeString,
    buildSplitOutputFilename,
    sanitizeOutputFilename
} from '../../utils/pdfSplitHelpers';
import {
    getChainTargets,
    setHandoffFiles,
    consumeHandoffFiles
} from '../../services/toolHandoffStore';
import {
    DndContext,
    closestCenter,
    KeyboardSensor,
    MouseSensor,
    TouchSensor,
    useSensors,
    useSensor,
    DragOverlay
} from '@dnd-kit/core';
import {
    arrayMove,
    SortableContext,
    sortableKeyboardCoordinates,
    horizontalListSortingStrategy,
    useSortable
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { restrictToHorizontalAxis } from '@dnd-kit/modifiers';

// Set up bundled local PDF.js worker
configurePdfWorker(pdfjsLib);

const SortableSplitPageItem = ({
    page,
    index,
    totalPages,
    isSelected,
    onToggle,
    onPreview,
    onSwap
}) => {
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging
    } = useSortable({ id: page.id });

    const style = {
        transform: CSS.Translate.toString(transform),
        transition,
        opacity: isDragging ? 0.3 : 1,
        zIndex: isDragging ? 100 : 1,
        cursor: isDragging ? 'grabbing' : 'grab',
        willChange: 'transform'
    };

    const preventDrag = (e) => {
        e.stopPropagation();
    };

    const hasCustomEdits = Boolean(
        page.rotation ||
        page.flipH ||
        page.flipV ||
        (page.crop && (page.crop.x > 0 || page.crop.y > 0 || page.crop.w < 100 || page.crop.h < 100))
    );

    return (
        <div
            ref={setNodeRef}
            style={style}
            className={`ps-page-card ${isSelected ? 'is-selected' : 'is-excluded'}`}
            {...attributes}
            {...listeners}
        >
            <button
                type="button"
                disabled={index === 0}
                onClick={(e) => {
                    e.stopPropagation();
                    onSwap(index, index - 1);
                }}
                onPointerDown={preventDrag}
                onMouseDown={preventDrag}
                onTouchStart={preventDrag}
                className="ps-shift-btn left"
                title="Move Page Back"
            >
                <ChevronLeft size={13} />
            </button>

            <button
                type="button"
                disabled={index === totalPages - 1}
                onClick={(e) => {
                    e.stopPropagation();
                    onSwap(index, index + 1);
                }}
                onPointerDown={preventDrag}
                onMouseDown={preventDrag}
                onTouchStart={preventDrag}
                className="ps-shift-btn right"
                title="Move Page Forward"
            >
                <ChevronRight size={13} />
            </button>

            <div
                className="ps-thumb-box"
                onClick={(e) => {
                    e.stopPropagation();
                    onToggle(page.pageNumber);
                }}
            >
                <button
                    type="button"
                    className={`ps-page-check ${isSelected ? 'checked' : ''}`}
                    onClick={(e) => {
                        e.stopPropagation();
                        onToggle(page.pageNumber);
                    }}
                    onPointerDown={preventDrag}
                    onMouseDown={preventDrag}
                    onTouchStart={preventDrag}
                    aria-label={isSelected ? `Deselect page ${page.pageNumber}` : `Select page ${page.pageNumber}`}
                    title={isSelected ? 'Included in Split' : 'Excluded'}
                >
                    {isSelected && <Check size={10} strokeWidth={3.5} />}
                </button>
                <img
                    src={page.thumbnail}
                    alt={`Page ${page.pageNumber}`}
                    draggable={false}
                    style={{
                        transform: `rotate(${page.rotation || 0}deg) scaleX(${page.flipH ? -1 : 1}) scaleY(${page.flipV ? -1 : 1})`,
                        clipPath: page.crop ? `inset(${page.crop.y}% ${100 - (page.crop.x + page.crop.w)}% ${100 - (page.crop.y + page.crop.h)}% ${page.crop.x}%)` : 'none'
                    }}
                />
                {!isSelected && <div className="ps-glass-blur" aria-hidden="true" />}
                {hasCustomEdits && <span className="ps-edited-dot" title="Edited" />}
            </div>

            <div className="ps-card-footer">
                <span className="ps-page-num">P{page.pageNumber}</span>
                <button
                    type="button"
                    className="ps-edit-icon-btn"
                    onClick={(e) => {
                        e.stopPropagation();
                        onPreview(page);
                    }}
                    onPointerDown={preventDrag}
                    onMouseDown={preventDrag}
                    onTouchStart={preventDrag}
                    aria-label={`Edit page ${page.pageNumber}`}
                    title="Edit page"
                >
                    <Pencil size={12} strokeWidth={2.2} />
                </button>
            </div>
        </div>
    );
};

const PdfSplit = () => {
    const navigate = useNavigate();
    const [file, setFile] = useState(null);
    const [pages, setPages] = useState([]);
    const [totalPages, setTotalPages] = useState(0);
    const [selectedPages, setSelectedPages] = useState(new Set());
    const [rangeInput, setRangeInput] = useState('');
    const [outputName, setOutputName] = useState('');
    const [exportMode, setExportMode] = useState('pdf');
    const [loading, setLoading] = useState(false);
    const [loadProgress, setLoadProgress] = useState(0);
    const [pendingPageCount, setPendingPageCount] = useState(0);
    const [loadingMeta, setLoadingMeta] = useState({ phase: 'idle', title: '', fileName: '' });
    const [processing, setProcessing] = useState(false);
    const [error, setError] = useState(null);
    const [success, setSuccess] = useState(null);
    const [activePageId, setActivePageId] = useState(null);
    const [isDraggingOver, setIsDraggingOver] = useState(false);
    const [splitResult, setSplitResult] = useState(null);
    const [handoffBusyId, setHandoffBusyId] = useState(null);
    const [editorHiResUrl, setEditorHiResUrl] = useState(null);

    const fileInputRef = useRef(null);
    const loadSessionRef = useRef(0);
    const objectUrlsRef = useRef([]);
    const resultUrlRef = useRef(null);
    const pdfDocRef = useRef(null);

    const sensors = useSensors(
        useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
        useSensor(TouchSensor, { activationConstraint: { delay: 140, tolerance: 8 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
    );

    const revokeTrackedUrls = () => {
        if (typeof URL?.revokeObjectURL === 'function') {
            for (const u of objectUrlsRef.current) {
                URL.revokeObjectURL(u);
            }
        }
        objectUrlsRef.current = [];
    };

    const revokeResultUrl = () => {
        if (resultUrlRef.current && typeof URL?.revokeObjectURL === 'function') {
            URL.revokeObjectURL(resultUrlRef.current);
            resultUrlRef.current = null;
        }
    };

    useEffect(() => {
        return () => {
            loadSessionRef.current += 1;
            revokeTrackedUrls();
            revokeResultUrl();
            pdfDocRef.current?.destroy?.();
            pdfDocRef.current = null;
        };
    }, []);

    // Editor State
    const [previewPage, setPreviewPage] = useState(null);
    const [editConfig, setEditConfig] = useState({
        zoom: 1,
        rotation: 0,
        flipH: false,
        flipV: false,
        crop: { x: 0, y: 0, w: 100, h: 100 }
    });
    const [isCropping, setIsCropping] = useState(false);
    const [activeHandle, setActiveHandle] = useState(null);
    const editorImgRef = useRef(null);
    const containerRef = useRef(null);
    const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });

    useEffect(() => {
        if (!containerRef.current) return;
        const observer = new ResizeObserver((entries) => {
            for (let entry of entries) {
                const { width, height } = entry.contentRect;
                setContainerSize({ width, height });
            }
        });
        observer.observe(containerRef.current);
        return () => observer.disconnect();
    }, [previewPage]);

    const getCropViewportSize = () => {
        if (!containerSize.width || !containerSize.height || !previewPage) {
            return { displayW: 0, displayH: 0 };
        }

        const imgW = previewPage.width || 600;
        const imgH = previewPage.height || 800;

        const isRotated = (editConfig.rotation % 180 !== 0);
        const pageW = isRotated ? imgH : imgW;
        const pageH = isRotated ? imgW : imgH;

        const pageRatio = pageW / pageH;
        const containerRatio = containerSize.width / containerSize.height;

        let displayW, displayH;
        if (containerRatio > pageRatio) {
            // Height-bounded
            displayH = containerSize.height;
            displayW = displayH * pageRatio;
        } else {
            // Width-bounded
            displayW = containerSize.width;
            displayH = displayW / pageRatio;
        }

        return { displayW, displayH };
    };

    const viewportSize = getCropViewportSize();

    useEffect(() => {
        if (previewPage) {
            document.body.style.overflow = 'hidden';
            document.body.classList.add('body-editor-active');
        } else {
            document.body.style.overflow = '';
            document.body.classList.remove('body-editor-active');
        }
        return () => {
            document.body.style.overflow = '';
            document.body.classList.remove('body-editor-active');
        };
    }, [previewPage]);

    const openEditor = (page) => {
        setPreviewPage(page);
        setIsCropping(false);
        setEditConfig({
            zoom: 1,
            rotation: page.rotation || 0,
            flipH: page.flipH || false,
            flipV: page.flipV || false,
            crop: page.crop || { x: 0, y: 0, w: 100, h: 100 }
        });
    };

    const saveEdit = () => {
        setPages(prev => prev.map(p =>
            p.id === previewPage.id ? { ...p, ...editConfig, rotation: (editConfig.rotation % 360 + 360) % 360 } : p
        ));
        setPreviewPage(null);
    };

    const applyToAllPages = () => {
        setPages(prev => prev.map(p => ({
            ...p,
            rotation: (editConfig.rotation % 360 + 360) % 360,
            flipH: editConfig.flipH,
            flipV: editConfig.flipV,
            crop: { ...editConfig.crop }
        })));
        setSuccess("Applied current customizations to all pages!");
        setTimeout(() => setSuccess(null), 3000);
    };

    const handleCropPointerDown = (e, handle) => {
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        setActiveHandle(handle);
    };

    const handleEditorPointerMove = (e) => {
        if (!activeHandle || !editorImgRef.current) return;

        const rect = editorImgRef.current.getBoundingClientRect();
        let px = ((e.clientX - rect.left) / rect.width) * 100;
        let py = ((e.clientY - rect.top) / rect.height) * 100;
        px = Math.max(0, Math.min(px, 100));
        py = Math.max(0, Math.min(py, 100));

        setEditConfig(prev => {
            let { x: cx, y: cy, w: cw, h: ch } = prev.crop;
            if (activeHandle === 'tl') {
                const newCw = (cx + cw) - px;
                const newCh = (cy + ch) - py;
                if (newCw >= 5) {
                    cx = px;
                    cw = newCw;
                }
                if (newCh >= 5) {
                    cy = py;
                    ch = newCh;
                }
            } else if (activeHandle === 'tr') {
                const newCw = px - cx;
                const newCh = (cy + ch) - py;
                if (newCw >= 5) cw = newCw;
                if (newCh >= 5) {
                    cy = py;
                    ch = newCh;
                }
            } else if (activeHandle === 'bl') {
                const newCw = (cx + cw) - px;
                const newCh = py - cy;
                if (newCw >= 5) {
                    cx = px;
                    cw = newCw;
                }
                if (newCh >= 5) ch = newCh;
            } else if (activeHandle === 'br') {
                const newCw = px - cx;
                const newCh = py - cy;
                if (newCw >= 5) cw = newCw;
                if (newCh >= 5) ch = newCh;
            } else if (activeHandle === 't') {
                const newCh = (cy + ch) - py;
                if (newCh >= 5) {
                    cy = py;
                    ch = newCh;
                }
            } else if (activeHandle === 'b') {
                const newCh = py - cy;
                if (newCh >= 5) ch = newCh;
            } else if (activeHandle === 'l') {
                const newCw = (cx + cw) - px;
                if (newCw >= 5) {
                    cx = px;
                    cw = newCw;
                }
            } else if (activeHandle === 'r') {
                const newCw = px - cx;
                if (newCw >= 5) cw = newCw;
            }

            // Limit bounds to [0, 100]
            cx = Math.max(0, Math.min(cx, 100));
            cy = Math.max(0, Math.min(cy, 100));
            cw = Math.max(5, Math.min(cw, 100 - cx));
            ch = Math.max(5, Math.min(ch, 100 - cy));

            return { ...prev, crop: { x: cx, y: cy, w: cw, h: ch } };
        });
    };

    const handleEditorPointerUp = (e) => {
        if (activeHandle) setActiveHandle(null);
    };

    useEffect(() => {
        if (!previewPage || !pdfDocRef.current) {
            setEditorHiResUrl(null);
            return undefined;
        }
        let cancelled = false;
        let activeUrl = null;

        const renderHiRes = async () => {
            try {
                const page = await pdfDocRef.current.getPage(previewPage.pageNumber);
                const vp1 = page.getViewport({ scale: 1 });
                const hiScale = Math.min(2.2, Math.max(1.2, 1100 / Math.max(1, vp1.width)));
                const viewport = page.getViewport({ scale: hiScale });
                const canvas = document.createElement('canvas');
                canvas.width = Math.max(1, Math.round(viewport.width));
                canvas.height = Math.max(1, Math.round(viewport.height));
                const ctx = canvas.getContext('2d', { alpha: false });
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                await page.render({ canvasContext: ctx, viewport }).promise;
                page.cleanup?.();
                const { url, isObjectUrl } = await canvasToThumbnailUrl(canvas);
                if (isObjectUrl) activeUrl = url;
                if (!cancelled) {
                    setEditorHiResUrl(url);
                } else if (activeUrl && typeof URL?.revokeObjectURL === 'function') {
                    URL.revokeObjectURL(activeUrl);
                }
            } catch {
                // Keep quick thumbnail fallback cleanly
            }
        };

        renderHiRes();
        return () => {
            cancelled = true;
            setEditorHiResUrl(null);
            if (activeUrl && typeof URL?.revokeObjectURL === 'function') {
                URL.revokeObjectURL(activeUrl);
            }
        };
    }, [previewPage]);

    // Smooth swap & @dnd-kit reorder
    const swapPages = (index1, index2) => {
        if (index1 < 0 || index1 >= pages.length || index2 < 0 || index2 >= pages.length) return;
        setPages((prev) => {
            const next = [...prev];
            const temp = next[index1];
            next[index1] = next[index2];
            next[index2] = temp;
            return next;
        });
    };

    const handlePageDragStart = (e) => setActivePageId(e.active.id);
    const handlePageDragEnd = (e) => {
        const { active, over } = e;
        if (over && active.id !== over.id) {
            setPages((prev) => {
                const oldIndex = prev.findIndex((p) => p.id === active.id);
                const newIndex = prev.findIndex((p) => p.id === over.id);
                return arrayMove(prev, oldIndex, newIndex);
            });
        }
        setActivePageId(null);
    };

    const handleDragOver = (e) => {
        e.preventDefault();
        if (!isDraggingOver) setIsDraggingOver(true);
    };

    const handleDragLeave = (e) => {
        e.preventDefault();
        setIsDraggingOver(false);
    };

    const handleDropFile = async (e) => {
        e.preventDefault();
        setIsDraggingOver(false);
        const dropped = Array.from(e.dataTransfer?.files || []);
        const valid = dropped.find(isPdfFile);
        if (!valid) {
            if (dropped.length > 0) setError("Please drop a valid PDF file.");
            return;
        }
        await loadPdf(valid);
    };

    const handleFileChange = async (e) => {
        const selectedFile = e.target?.files?.[0];
        if (fileInputRef.current) fileInputRef.current.value = '';
        if (!selectedFile) return;
        if (!isPdfFile(selectedFile)) {
            setError("Please select a valid PDF file.");
            return;
        }
        await loadPdf(selectedFile);
    };

    const loadPdf = async (selectedFile) => {
        const currentSession = ++loadSessionRef.current;
        revokeTrackedUrls();
        revokeResultUrl();
        pdfDocRef.current?.destroy?.();
        pdfDocRef.current = null;

        setSplitResult(null);
        setLoading(true);
        setLoadProgress(6);
        setPendingPageCount(4);
        setLoadingMeta({ phase: 'parsing', title: 'Preparing PDF previews...', fileName: selectedFile.name });
        setError(null);
        setSuccess(null);
        setFile(selectedFile);
        setPages([]);
        setTotalPages(0);
        setSelectedPages(new Set());
        setRangeInput('');
        setOutputName(`${selectedFile.name.replace(/\.pdf$/i, '')}_split`);

        const sharedCanvas = document.createElement('canvas');
        const sharedCtx = sharedCanvas.getContext('2d', { alpha: false });

        try {
            const arrayBuffer = await selectedFile.arrayBuffer();
            const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) }).promise;

            if (loadSessionRef.current !== currentSession) {
                pdf.destroy?.();
                return;
            }

            pdfDocRef.current = pdf;
            setTotalPages(pdf.numPages);
            setPendingPageCount(pdf.numPages);
            const allSet = new Set(Array.from({ length: pdf.numPages }, (_, idx) => idx + 1));
            setSelectedPages(allSet);
            setRangeInput(formatPageRangeString(allSet));

            const sessionPrefix = Math.random().toString(36).substring(2, 8);
            const CHUNK_SIZE = 3;
            let renderedCount = 0;

            for (let start = 1; start <= pdf.numPages; start += CHUNK_SIZE) {
                if (loadSessionRef.current !== currentSession) break;

                const end = Math.min(pdf.numPages, start + CHUNK_SIZE - 1);
                setLoadingMeta({
                    phase: 'rendering',
                    title: `Rendering pages ${start}–${end} of ${pdf.numPages}`,
                    fileName: selectedFile.name
                });

                const chunkPages = [];
                for (let pageNum = start; pageNum <= end; pageNum++) {
                    if (loadSessionRef.current !== currentSession) break;
                    try {
                        const page = await pdf.getPage(pageNum);
                        const baseVp = page.getViewport({ scale: 1 });
                        const thumbScale = computeThumbnailScale(baseVp.width, 280);
                        const viewport = page.getViewport({ scale: thumbScale });

                        sharedCanvas.width = Math.max(1, Math.round(viewport.width));
                        sharedCanvas.height = Math.max(1, Math.round(viewport.height));
                        sharedCtx.fillStyle = '#ffffff';
                        sharedCtx.fillRect(0, 0, sharedCanvas.width, sharedCanvas.height);

                        await page.render({ canvasContext: sharedCtx, viewport }).promise;
                        page.cleanup?.();

                        const { url, isObjectUrl } = await canvasToThumbnailUrl(sharedCanvas);
                        if (isObjectUrl) objectUrlsRef.current.push(url);

                        chunkPages.push({
                            id: `page-${sessionPrefix}-${pageNum}`,
                            pageNumber: pageNum,
                            thumbnail: url,
                            width: sharedCanvas.width,
                            height: sharedCanvas.height,
                            rotation: 0,
                            flipH: false,
                            flipV: false,
                            crop: { x: 0, y: 0, w: 100, h: 100 }
                        });
                    } catch (pageErr) {
                        console.error(`Error rendering page ${pageNum}:`, pageErr);
                    }
                    renderedCount++;
                }

                if (loadSessionRef.current === currentSession && chunkPages.length > 0) {
                    setPages((prev) => [...prev, ...chunkPages]);
                    setPendingPageCount((prev) => Math.max(0, prev - chunkPages.length));
                    setLoadProgress(Math.round((renderedCount / pdf.numPages) * 100));
                }

                await new Promise((resolve) => setTimeout(resolve, 0));
            }
        } catch (err) {
            console.error("PDF.js Load Error:", err);
            if (loadSessionRef.current === currentSession) {
                setError(`Failed to load PDF: ${err.message || "Unknown error"}`);
            }
        } finally {
            if (loadSessionRef.current === currentSession) {
                setLoading(false);
                setPendingPageCount(0);
                setLoadProgress(0);
                setLoadingMeta({ phase: 'idle', title: '', fileName: '' });
            }
        }
    };

    // Consume tool handoff file when chained from Merge/Viewer/etc.
    useEffect(() => {
        const handoff = consumeHandoffFiles();
        if (handoff?.files?.length) {
            const firstPdf = handoff.files.find(isPdfFile);
            if (firstPdf) {
                loadPdf(firstPdf);
            }
        }
        // Run once on mount to check incoming chained file
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const togglePageSelection = (pageNum) => {
        setSelectedPages((prev) => {
            const next = new Set(prev);
            if (next.has(pageNum)) {
                next.delete(pageNum);
            } else {
                next.add(pageNum);
            }
            setRangeInput(formatPageRangeString(next));
            return next;
        });
    };

    const debouncedParseRange = useDebouncedCallback((val, total) => {
        setSelectedPages(parsePageRange(val, total));
    }, 180);

    const handleRangeInputChange = (e) => {
        const val = e.target.value;
        setRangeInput(val);
        debouncedParseRange(val, totalPages || pages.length);
    };

    const selectAll = () => {
        const next = new Set(pages.map((p) => p.pageNumber));
        setSelectedPages(next);
        setRangeInput(formatPageRangeString(next));
    };

    const deselectAll = () => {
        setSelectedPages(new Set());
        setRangeInput('');
    };

    const invertSelection = () => {
        const next = new Set();
        for (const p of pages) {
            if (!selectedPages.has(p.pageNumber)) {
                next.add(p.pageNumber);
            }
        }
        setSelectedPages(next);
        setRangeInput(formatPageRangeString(next));
    };

    const triggerBlobDownload = (blob, fileName, pageCount, mode, previewThumb = null) => {
        revokeResultUrl();
        const url = URL.createObjectURL(blob);
        resultUrlRef.current = url;

        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

        setSplitResult({
            fileName,
            blob,
            downloadUrl: url,
            sizeBytes: blob.size,
            pageCount,
            mode,
            previewThumb
        });
    };

    const handleExtractSelected = async () => {
        if (!file || selectedPages.size === 0) return;

        setProcessing(true);
        setError(null);
        setSuccess(null);

        try {
            const arrayBuffer = await file.arrayBuffer();
            const srcDoc = await loadEditablePdfDoc(arrayBuffer, file.name);
            const newPdf = await PDFDocument.create();

            // Preserve visual page strip order for selected pages with full flip/rotation/crop transforms
            const orderedSelected = pages.filter((p) => selectedPages.has(p.pageNumber));
            for (const pageState of orderedSelected) {
                await applyPageTransformsToExportDoc(newPdf, srcDoc, pageState.pageNumber - 1, pageState);
            }

            const pdfBytes = await newPdf.save();
            const outName = buildSplitOutputFilename(outputName, 'pdf', 'split_document');
            const blob = new Blob([pdfBytes], { type: 'application/pdf' });
            triggerBlobDownload(blob, outName, orderedSelected.length, 'pdf', orderedSelected[0]?.thumbnail || null);

            setSuccess(`Extracted ${orderedSelected.length} ${orderedSelected.length === 1 ? 'page' : 'pages'} cleanly!`);
            setTimeout(() => setSuccess(null), 3000);
        } catch (err) {
            console.error("Extraction Error:", err);
            setError("Failed to extract pages. Ensure the PDF is not password protected.");
        } finally {
            setProcessing(false);
        }
    };

    const handleSplitAllToZip = async (onlySelected = false) => {
        if (!file || pages.length === 0) return;

        const orderedTargetPages = onlySelected
            ? pages.filter((p) => selectedPages.has(p.pageNumber))
            : pages;

        if (orderedTargetPages.length === 0) {
            setError("Select at least one page to split into ZIP.");
            return;
        }

        setProcessing(true);
        setError(null);
        setSuccess(null);

        try {
            const arrayBuffer = await file.arrayBuffer();
            const srcDoc = await loadEditablePdfDoc(arrayBuffer, file.name);
            const zip = new JSZip();
            const fileBase = sanitizeOutputFilename(
                (outputName || '').trim().replace(/\.(pdf|zip)$/i, ''),
                'split_page'
            );

            for (const pageState of orderedTargetPages) {
                const singlePdf = await PDFDocument.create();
                await applyPageTransformsToExportDoc(singlePdf, srcDoc, pageState.pageNumber - 1, pageState);

                const pdfBytes = await singlePdf.save();
                zip.file(`${fileBase}_page_${String(pageState.pageNumber).padStart(3, '0')}.pdf`, pdfBytes);
            }

            const zipBlob = await zip.generateAsync({ type: 'blob' });
            const outZipName = buildSplitOutputFilename(outputName, 'zip', 'split_document');
            triggerBlobDownload(zipBlob, outZipName, orderedTargetPages.length, 'zip', orderedTargetPages[0]?.thumbnail || null);

            setSuccess(`Bundled ${orderedTargetPages.length} pages into ZIP!`);
            setTimeout(() => setSuccess(null), 3000);
        } catch (err) {
            console.error("ZIP Splitting Error:", err);
            setError("Failed to bundle split PDFs. Ensure the PDF is not password protected.");
        } finally {
            setProcessing(false);
        }
    };

    const handleDownloadAgain = () => {
        if (!splitResult?.downloadUrl) return;
        const link = document.createElement('a');
        link.href = splitResult.downloadUrl;
        link.download = splitResult.fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const handleSendToTool = async (tool) => {
        if (handoffBusyId) return;
        setHandoffBusyId(tool.id);
        try {
            if (splitResult?.mode === 'pdf' && splitResult.blob) {
                const outFile = new File([splitResult.blob], splitResult.fileName, {
                    type: 'application/pdf',
                    lastModified: Date.now()
                });
                setHandoffFiles([outFile], 'pdf-split');
                navigate(`${tool.route}?handoff=1`);
            } else {
                navigate(tool.route);
            }
        } catch {
            setError('Failed to open tool with extracted PDF.');
        } finally {
            setHandoffBusyId(null);
        }
    };

    const reset = () => {
        loadSessionRef.current += 1;
        revokeTrackedUrls();
        revokeResultUrl();
        pdfDocRef.current?.destroy?.();
        pdfDocRef.current = null;
        setSplitResult(null);
        setLoading(false);
        setPendingPageCount(0);
        setLoadProgress(0);
        setLoadingMeta({ phase: 'idle', title: '', fileName: '' });
        setFile(null);
        setPages([]);
        setTotalPages(0);
        setSelectedPages(new Set());
        setRangeInput('');
        setOutputName('');
        setError(null);
        setSuccess(null);
    };

    const chainTools = getChainTargets('pdf-split', 1);
    const TOOL_CARD_META = {
        'pdf-viewer': { icon: Eye, desc: 'Read & annotate' },
        'pdf-compressor': { icon: Minimize2, desc: 'Reduce file size' },
        'pdf-watermark': { icon: Droplets, desc: 'Add text or stamp' },
        'pdf-protect': { icon: Lock, desc: 'Set password lock' },
        'pdf-unlock': { icon: Unlock, desc: 'Remove security' }
    };

    return (
        <main className="container pop-in pdf-split-container">
            <SEO
                title="Split PDF - Extract Pages from PDF Online Free"
                description="Extract pages or split your PDF into separate files online. Custom ranges, instant download, and 100% free on Noteground."
                canonicalPath="/workspace/pdf-split"
                structuredData={buildToolStructuredData({
                    name: 'Split PDF - Extract Pages from PDF Online Free',
                    description: 'Extract pages or split your PDF into separate files online. Custom ranges, instant download, and 100% free on Noteground.',
                    path: '/workspace/pdf-split'
                })}
            />

            <header className="ps-header">
                <div className="ps-header-left">
                    <button
                        type="button"
                        onClick={() => (splitResult ? setSplitResult(null) : navigate('/workspace'))}
                        className="ps-bare-back-btn"
                        aria-label={splitResult ? 'Back to Editor' : 'Back to Workspace'}
                        title="Back"
                    >
                        <ChevronLeft size={20} strokeWidth={2.1} />
                    </button>
                    <div className="ps-header-brand">
                        <Scissors size={17} strokeWidth={2} className="ps-brand-icon" />
                        <h1 className="ps-title">Split PDF</h1>
                    </div>
                </div>

                {file && (
                    <button
                        type="button"
                        onClick={reset}
                        className="ps-bare-clear-btn"
                        title="Clear All"
                    >
                        <X size={14} strokeWidth={2.1} />
                        <span>{splitResult ? 'New Split' : 'Clear'}</span>
                    </button>
                )}
            </header>

            <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                accept="application/pdf"
                style={{ display: 'none' }}
            />

            {splitResult ? (
                <section className="ps-complete-wrap" aria-label="Split PDF Complete">
                    <div className="ps-complete-card">
                        <div className="ps-complete-top">
                            <span className="ps-complete-badge">
                                <Check size={13} strokeWidth={2.5} />
                                <span>Download Complete</span>
                            </span>
                            <h2 className="ps-complete-heading">
                                {splitResult.mode === 'zip' ? 'Your ZIP archive is ready' : 'Your extracted PDF is ready'}
                            </h2>
                        </div>

                        <div className="ps-final-file-well">
                            <div className="ps-final-file-row">
                                <div className="ps-final-thumb">
                                    {splitResult.previewThumb && splitResult.mode === 'pdf' ? (
                                        <img src={splitResult.previewThumb} alt={`${splitResult.fileName} cover`} />
                                    ) : (
                                        <Split size={20} color="#f97316" />
                                    )}
                                </div>
                                <div className="ps-final-meta-col">
                                    <p className="ps-final-filename">{splitResult.fileName}</p>
                                    <p className="ps-final-specs">
                                        {splitResult.mode === 'zip' ? 'ZIP bundle' : 'Extracted PDF'} · {splitResult.pageCount} {splitResult.pageCount === 1 ? 'page' : 'pages'} · {formatBytesCompact(splitResult.sizeBytes)}
                                    </p>
                                </div>
                            </div>
                        </div>

                        <div className="ps-complete-actions">
                            <button
                                type="button"
                                onClick={handleDownloadAgain}
                                className="ps-extract-btn ps-download-again-btn"
                            >
                                <Download size={15} />
                                <span>Download Again</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setSplitResult(null)}
                                className="ps-secondary-pill-btn"
                            >
                                <ChevronLeft size={14} />
                                <span>Edit Selection</span>
                            </button>
                        </div>
                    </div>

                    <div className="ps-other-tools-section">
                        <div className="ps-other-tools-header">
                            <h3>Other Tools</h3>
                            <button
                                type="button"
                                onClick={() => navigate('/workspace')}
                                className="ps-all-tools-link"
                            >
                                <span>All Tools</span>
                                <ArrowRight size={13} />
                            </button>
                        </div>

                        <div className="ps-other-tools-grid">
                            {chainTools.map((tool) => {
                                const meta = TOOL_CARD_META[tool.id] || { icon: FileText, desc: 'Continue editing' };
                                const ToolIcon = meta.icon;
                                const isBusy = handoffBusyId === tool.id;
                                return (
                                    <button
                                        key={tool.id}
                                        type="button"
                                        onClick={() => handleSendToTool(tool)}
                                        disabled={Boolean(handoffBusyId)}
                                        className="ps-other-tool-card"
                                    >
                                        <span className="ps-other-tool-icon">
                                            {isBusy ? <RotateCw size={16} className="spin" /> : <ToolIcon size={16} strokeWidth={2} />}
                                        </span>
                                        <span className="ps-other-tool-text">
                                            <strong>{tool.label}</strong>
                                            <span>{meta.desc}</span>
                                        </span>
                                        <ArrowRight size={13} className="ps-other-tool-arrow" />
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </section>
            ) : !file ? (
                <section className="ps-empty-wrap">
                    <div
                        onClick={() => fileInputRef.current?.click()}
                        onDragOver={handleDragOver}
                        onDragLeave={handleDragLeave}
                        onDrop={handleDropFile}
                        className={`ps-dropzone ${isDraggingOver ? 'is-dragging' : ''}`}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                fileInputRef.current?.click();
                            }
                        }}
                    >
                        <div className="ps-hero-emblem" aria-hidden="true">
                            <div className="ps-paper-card ps-paper-back">
                                <span className="ps-mini-num">1</span>
                                <span className="ps-mini-line" />
                                <span className="ps-mini-line short" />
                            </div>
                            <div className="ps-paper-card ps-paper-front">
                                <span className="ps-mini-num">2</span>
                                <span className="ps-mini-line" />
                                <span className="ps-mini-line short" />
                            </div>
                            <div className="ps-dropzone-icon">
                                <Scissors size={20} strokeWidth={2} />
                            </div>
                        </div>

                        <h2 className="ps-dropzone-title">
                            Drop PDF here or <span>browse</span>
                        </h2>
                        <p className="ps-dropzone-sub">
                            Extract custom ranges, split pages into ZIP, or edit locally
                        </p>
                    </div>

                    <div className="ps-capabilities">
                        <div className="ps-cap-item">
                            <Check size={14} strokeWidth={2.2} className="ps-cap-bare-icon is-green" />
                            <div className="ps-cap-text">
                                <h3>Local Privacy</h3>
                            </div>
                        </div>
                        <div className="ps-cap-item">
                            <Scissors size={14} className="ps-cap-bare-icon is-orange" />
                            <div className="ps-cap-text">
                                <h3>Custom Ranges</h3>
                            </div>
                        </div>
                        <div className="ps-cap-item">
                            <Crop size={14} className="ps-cap-bare-icon is-amber" />
                            <div className="ps-cap-text">
                                <h3>Crop &amp; Rotate</h3>
                            </div>
                        </div>
                    </div>
                </section>
            ) : (
                <div className={`split-layout-grid has-files ${isDraggingOver ? 'is-dragging-drop' : ''}`}
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDropFile}
                >
                    <div className="split-main">
                        <section className="ps-file-section">
                            <div className="ps-section-bar">
                                <div className="ps-section-title-group">
                                    <h2 className="ps-section-title">File</h2>
                                    <span className="ps-count-badge">{totalPages || pages.length} pages</span>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => fileInputRef.current?.click()}
                                    className="ps-add-pill-btn"
                                >
                                    <Plus size={14} strokeWidth={2.2} />
                                    <span>Change PDF</span>
                                </button>
                            </div>

                            <div className="ps-files-well">
                                <div className="ps-file-card">
                                    <div className="ps-file-icon"><FileText size={16} /></div>
                                    <div className="ps-file-details">
                                        <p className="ps-file-name" title={file.name}>{file.name}</p>
                                        <p className="ps-file-meta">
                                            {formatBytesCompact(file.size)} · {totalPages || pages.length} {totalPages === 1 ? 'page' : 'pages'}
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={reset}
                                        className="ps-file-remove-btn"
                                        title="Remove file"
                                        aria-label="Remove PDF file"
                                    >
                                        <X size={13} />
                                    </button>
                                </div>
                            </div>
                        </section>

                        <section className="ps-preview-section">
                            {loading && (
                                <div className="ps-inline-progress" role="status" aria-live="polite">
                                    <div className="ps-inline-progress-top">
                                        <div className="ps-loader-head">
                                            <span className="ps-loader-emblem" aria-hidden="true">
                                                <FileText size={14} strokeWidth={2.2} />
                                                <span className="ps-loader-scan" />
                                            </span>
                                            <div className="ps-loader-copy">
                                                <span className="ps-loader-title">
                                                    {loadingMeta.title || 'Rendering previews...'}
                                                </span>
                                                {loadingMeta.fileName && (
                                                    <span className="ps-loader-file">{loadingMeta.fileName}</span>
                                                )}
                                            </div>
                                        </div>
                                        <span className="ps-inline-progress-pct">{loadProgress}%</span>
                                    </div>
                                    <div className="ps-inline-track">
                                        <div className="ps-inline-fill" style={{ width: `${Math.max(8, loadProgress)}%` }} />
                                    </div>
                                </div>
                            )}

                            <div className="ps-section-bar">
                                <div className="ps-section-title-group">
                                    <h2 className="ps-section-title">Pages</h2>
                                    <span className="ps-count-badge">{selectedPages.size}/{pages.length}</span>
                                </div>
                                <div className="ps-toggle-group">
                                    <button type="button" className={`ps-toggle-btn ${pages.length > 0 && selectedPages.size === pages.length ? 'active' : ''}`} onClick={selectAll}>All</button>
                                    <button type="button" className={`ps-toggle-btn ${pages.length > 0 && selectedPages.size === 0 ? 'active' : ''}`} onClick={deselectAll}>None</button>
                                    <button type="button" className="ps-toggle-btn" onClick={invertSelection}>Invert</button>
                                </div>
                            </div>

                            <div className={`ps-preview-well ${activePageId ? 'is-sorting' : ''}`}>
                                {pages.length === 0 && loading ? (
                                    <div className="ps-pages-track" aria-label="Loading PDF page previews">
                                        {Array.from({ length: Math.min(6, Math.max(3, pendingPageCount || 3)) }).map((_, idx) => (
                                            <div key={`init-skel-${idx}`} className="ps-page-card ps-page-skeleton">
                                                <div className="ps-thumb-box ps-skel-body">
                                                    <span className="ps-skel-box ps-skel-overlay-box" />
                                                    <div className="ps-skel-lines">
                                                        <span />
                                                        <span />
                                                        <span className="short" />
                                                    </div>
                                                </div>
                                                <div className="ps-card-footer">
                                                    <span className="ps-skel-label" />
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <DndContext
                                        sensors={sensors}
                                        collisionDetection={closestCenter}
                                        onDragStart={handlePageDragStart}
                                        onDragEnd={handlePageDragEnd}
                                        modifiers={[restrictToHorizontalAxis]}
                                    >
                                        <SortableContext items={pages.map(p => p.id)} strategy={horizontalListSortingStrategy}>
                                            <div className={`ps-pages-track ${activePageId ? 'dragging-active' : ''}`}>
                                                {pages.map((page, index) => (
                                                    <SortableSplitPageItem
                                                        key={page.id}
                                                        page={page}
                                                        index={index}
                                                        totalPages={pages.length}
                                                        isSelected={selectedPages.has(page.pageNumber)}
                                                        onToggle={togglePageSelection}
                                                        onPreview={openEditor}
                                                        onSwap={swapPages}
                                                    />
                                                ))}

                                                {loading && Array.from({ length: Math.min(3, Math.max(1, pendingPageCount)) }).map((_, idx) => (
                                                    <div key={`tail-skel-${idx}`} className="ps-page-card ps-page-skeleton">
                                                        <div className="ps-thumb-box ps-skel-body">
                                                            <span className="ps-skel-box ps-skel-overlay-box" />
                                                            <div className="ps-skel-lines">
                                                                <span />
                                                                <span />
                                                                <span className="short" />
                                                            </div>
                                                        </div>
                                                        <div className="ps-card-footer">
                                                            <span className="ps-skel-label" />
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </SortableContext>
                                        <DragOverlay adjustScale={false} dropAnimation={{ duration: 180, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }}>
                                            {activePageId ? (() => {
                                                const dragged = pages.find(p => p.id === activePageId);
                                                if (!dragged) return null;
                                                return (
                                                    <div style={{ pointerEvents: 'none' }}>
                                                        <div className="ps-page-card dragging" style={{ width: '132px', opacity: 0.92 }}>
                                                            <div className="ps-thumb-box">
                                                                <img
                                                                    src={dragged.thumbnail}
                                                                    alt=""
                                                                    style={{ transform: `rotate(${dragged.rotation || 0}deg)` }}
                                                                />
                                                            </div>
                                                            <div className="ps-card-footer">
                                                                <span className="ps-page-num">P{dragged.pageNumber}</span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            })() : null}
                                        </DragOverlay>
                                    </DndContext>
                                )}
                            </div>
                        </section>
                    </div>

                    <aside className="split-sidebar">
                        <div className="ps-summary-card">
                            <div className="ps-summary-head">
                                <h3 className="ps-summary-title">Export</h3>
                                <span className="ps-summary-count">{selectedPages.size} of {pages.length} pages</span>
                            </div>

                            <div className="ps-mode-tabs" role="tablist" aria-label="Split export format">
                                <button
                                    type="button"
                                    role="tab"
                                    aria-selected={exportMode === 'pdf'}
                                    className={`ps-mode-tab ${exportMode === 'pdf' ? 'active' : ''}`}
                                    onClick={() => setExportMode('pdf')}
                                >
                                    <FileText size={13} />
                                    <span>Single PDF</span>
                                </button>
                                <button
                                    type="button"
                                    role="tab"
                                    aria-selected={exportMode === 'zip'}
                                    className={`ps-mode-tab ${exportMode === 'zip' ? 'active' : ''}`}
                                    onClick={() => setExportMode('zip')}
                                >
                                    <Split size={13} />
                                    <span>Separate ZIP</span>
                                </button>
                            </div>

                            <p className="ps-mode-hint">
                                {exportMode === 'pdf'
                                    ? 'Combines selected pages into 1 PDF file.'
                                    : 'Saves each selected page as its own PDF inside a ZIP.'}
                            </p>

                            <div className="ps-field-group">
                                <div className="ps-field-label-row">
                                    <label className="ps-field-label" htmlFor="ps-range-input">Pages to split</label>
                                    {pages.length > 0 && selectedPages.size < pages.length && (
                                        <button type="button" onClick={selectAll} className="ps-field-quick-link">
                                            Select all ({pages.length})
                                        </button>
                                    )}
                                </div>
                                <input
                                    id="ps-range-input"
                                    type="text"
                                    value={rangeInput}
                                    onChange={handleRangeInputChange}
                                    placeholder="e.g. 1-3, 5, 8-10"
                                    className="ps-text-input"
                                />
                                {hasReversedPageRange(rangeInput) && (
                                    <p className="ps-range-warning" style={{ color: '#b45309', fontSize: '0.78rem', marginTop: '0.35rem' }}>
                                        Invalid reversed range: start page must be less than or equal to end page (e.g. 1-5).
                                    </p>
                                )}
                            </div>

                            <div className="ps-field-group">
                                <label className="ps-field-label" htmlFor="ps-output-name">File name</label>
                                <div className="ps-filename-row">
                                    <input
                                        id="ps-output-name"
                                        type="text"
                                        value={outputName}
                                        onChange={(e) => setOutputName(e.target.value)}
                                        placeholder="split_document"
                                        className="ps-filename-input"
                                    />
                                    <span className="ps-ext-badge">{exportMode === 'zip' ? '.zip' : '.pdf'}</span>
                                </div>
                            </div>

                            <div className="ps-export-actions">
                                <button
                                    type="button"
                                    className={`ps-extract-btn ${processing ? 'is-processing' : ''}`}
                                    onClick={() => (exportMode === 'pdf' ? handleExtractSelected() : handleSplitAllToZip(true))}
                                    disabled={processing || loading || selectedPages.size === 0}
                                >
                                    {processing ? (
                                        <>
                                            <RotateCw className="spin" size={15} />
                                            <span>{exportMode === 'zip' ? 'Creating ZIP...' : 'Creating PDF...'}</span>
                                        </>
                                    ) : (
                                        <>
                                            <Download size={15} />
                                            <span>
                                                {exportMode === 'zip'
                                                    ? `Download ZIP (${selectedPages.size})`
                                                    : `Download PDF (${selectedPages.size})`}
                                            </span>
                                        </>
                                    )}
                                </button>

                                {exportMode === 'zip' && pages.length > 0 && selectedPages.size < pages.length && (
                                    <button
                                        type="button"
                                        className="ps-zip-all-btn"
                                        onClick={() => handleSplitAllToZip(false)}
                                        disabled={processing || loading}
                                    >
                                        Split all {pages.length} pages into ZIP
                                    </button>
                                )}

                                {selectedPages.size === 0 && (
                                    <p className="ps-select-hint">Select at least 1 page to export</p>
                                )}
                            </div>
                        </div>
                    </aside>
                </div>
            )}

            {error && createPortal(
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="error-toast">
                    <AlertCircle color="#ef4444" size={20} />
                    <span>{error}</span>
                    <button onClick={() => setError(null)} className="toast-close-btn"><X size={18} /></button>
                </motion.div>,
                document.body
            )}

            {success && createPortal(
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="success-toast">
                    <Check color="white" size={20} />
                    <span>{success}</span>
                </motion.div>,
                document.body
            )}

            {createPortal(
                <AnimatePresence>
                    {previewPage && (
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="editor-overlay"
                            onPointerMove={handleEditorPointerMove}
                            onPointerUp={handleEditorPointerUp}
                        >
                            <motion.div
                                initial={{ scale: 0.95, y: 20 }}
                                animate={{ scale: 1, y: 0 }}
                                exit={{ scale: 0.95, y: 20 }}
                                className="editor-modal"
                            >
                                <div className="editor-layout-container">
                                    {/* Left Side: Preview Area */}
                                    <div className="editor-preview-area">
                                        <div className="preview-header">
                                            <button type="button" onClick={() => setPreviewPage(null)} className="btn-back-main">
                                                <ChevronLeft size={18} />
                                                <span>Back</span>
                                            </button>
                                            <div className="pe-title-group">
                                                <span className="page-title">Page {previewPage.pageNumber}</span>
                                                <span className="pe-page-sub">of {pages.length}</span>
                                            </div>
                                            <div className="header-actions">
                                                <button
                                                    type="button"
                                                    onClick={applyToAllPages}
                                                    className="btn-apply-all-header"
                                                    title="Apply Current Settings to All Pages"
                                                >
                                                    Apply to All
                                                </button>
                                                <button type="button" onClick={saveEdit} className="btn-save-top">
                                                    Apply
                                                </button>
                                            </div>
                                        </div>

                                        <div 
                                            ref={containerRef}
                                            className="preview-canvas-container"
                                            style={{
                                                overflow: editConfig.zoom > 1 ? 'auto' : 'hidden'
                                            }}
                                        >
                                            <div
                                                ref={editorImgRef}
                                                className="crop-viewport"
                                                style={{
                                                    position: 'relative',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    overflow: 'hidden',
                                                    aspectRatio: (editConfig.rotation % 180 === 0)
                                                        ? `${previewPage.width} / ${previewPage.height}`
                                                        : `${previewPage.height} / ${previewPage.width}`,
                                                    width: viewportSize.displayW ? `${viewportSize.displayW}px` : '100%',
                                                    height: viewportSize.displayH ? `${viewportSize.displayH}px` : '100%',
                                                    maxWidth: '100%',
                                                    maxHeight: '100%'
                                                }}
                                            >
                                                <div className="image-wrapper" style={{
                                                    width: (editConfig.rotation % 180 === 0) ? '100%' : `${viewportSize.displayH}px`,
                                                    height: (editConfig.rotation % 180 === 0) ? '100%' : `${viewportSize.displayW}px`,
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    transform: `scale(${editConfig.zoom}) rotate(${editConfig.rotation}deg) scaleX(${editConfig.flipH ? -1 : 1}) scaleY(${editConfig.flipV ? -1 : 1})`,
                                                    transition: activeHandle ? 'none' : 'transform 0.3s ease',
                                                    position: 'relative'
                                                }}>
                                                    <img
                                                        src={editorHiResUrl || previewPage.thumbnail}
                                                        alt="Editor"
                                                        draggable="false"
                                                        style={{
                                                            width: '100%',
                                                            height: '100%',
                                                            objectFit: 'cover',
                                                            clipPath: isCropping ? 'none' : `inset(${editConfig.crop.y}% ${100 - (editConfig.crop.x + editConfig.crop.w)}% ${100 - (editConfig.crop.y + editConfig.crop.h)}% ${editConfig.crop.x}%)`,
                                                            transition: activeHandle ? 'none' : 'clip-path 0.3s ease'
                                                        }}
                                                    />
                                                </div>

                                                {isCropping && (
                                                    <div className="crop-mask-overlay">
                                                        <div
                                                            className="crop-selector"
                                                            style={{
                                                                top: `${editConfig.crop.y}%`,
                                                                left: `${editConfig.crop.x}%`,
                                                                width: `${editConfig.crop.w}%`,
                                                                height: `${editConfig.crop.h}%`
                                                            }}
                                                        >
                                                            <div className="crop-grid-line-h h1" />
                                                            <div className="crop-grid-line-h h2" />
                                                            <div className="crop-grid-line-v v1" />
                                                            <div className="crop-grid-line-v v2" />

                                                            <div className="crop-handles">
                                                                <div className="handle tl" onPointerDown={(e) => handleCropPointerDown(e, 'tl')} />
                                                                <div className="handle tr" onPointerDown={(e) => handleCropPointerDown(e, 'tr')} />
                                                                <div className="handle bl" onPointerDown={(e) => handleCropPointerDown(e, 'bl')} />
                                                                <div className="handle br" onPointerDown={(e) => handleCropPointerDown(e, 'br')} />
                                                                <div className="handle t" onPointerDown={(e) => handleCropPointerDown(e, 't')} />
                                                                <div className="handle b" onPointerDown={(e) => handleCropPointerDown(e, 'b')} />
                                                                <div className="handle l" onPointerDown={(e) => handleCropPointerDown(e, 'l')} />
                                                                <div className="handle r" onPointerDown={(e) => handleCropPointerDown(e, 'r')} />
                                                            </div>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Right Side: Light Clean Sidebar Controls */}
                                    <aside className="editor-sidebar">
                                        <div className="sidebar-header">
                                            <h3>Edit Page</h3>
                                            <p>Rotate, flip, or crop Page {previewPage.pageNumber}</p>
                                        </div>

                                        <div className="sidebar-content">
                                            <div className="control-group">
                                                <label>Transform</label>
                                                <div className="tool-grid">
                                                    <button
                                                        type="button"
                                                        onClick={() => setEditConfig(c => ({ ...c, rotation: c.rotation + 90 }))}
                                                        className={`sidebar-tool ${editConfig.rotation % 360 !== 0 ? 'is-active' : ''}`}
                                                        title="Rotate 90°"
                                                    >
                                                        <RotateCw size={16} />
                                                        <span>Rotate</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setEditConfig(c => ({ ...c, flipH: !c.flipH }))}
                                                        className={`sidebar-tool ${editConfig.flipH ? 'is-active' : ''}`}
                                                        title="Flip Horizontal"
                                                    >
                                                        <FlipHorizontal size={16} />
                                                        <span>Flip H</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setEditConfig(c => ({ ...c, flipV: !c.flipV }))}
                                                        className={`sidebar-tool ${editConfig.flipV ? 'is-active' : ''}`}
                                                        title="Flip Vertical"
                                                    >
                                                        <FlipVertical size={16} />
                                                        <span>Flip V</span>
                                                    </button>
                                                </div>
                                            </div>

                                            <div className="control-group">
                                                <div className="pe-label-row">
                                                    <label>Zoom</label>
                                                    {editConfig.zoom !== 1 && (
                                                        <button type="button" onClick={() => setEditConfig(c => ({ ...c, zoom: 1 }))} className="btn-reset-view">Reset</button>
                                                    )}
                                                </div>
                                                <div className="zoom-controls">
                                                    <button type="button" onClick={() => setEditConfig(c => ({ ...c, zoom: Math.max(c.zoom - 0.2, 0.5) }))} className="zoom-btn" title="Zoom Out"><ZoomOut size={14} /></button>
                                                    <div className="zoom-value">{Math.round(editConfig.zoom * 100)}%</div>
                                                    <button type="button" onClick={() => setEditConfig(c => ({ ...c, zoom: Math.min(c.zoom + 0.2, 3) }))} className="zoom-btn" title="Zoom In"><ZoomIn size={14} /></button>
                                                </div>
                                            </div>

                                            <div className="control-group">
                                                <label>Crop</label>
                                                <div className="crop-row">
                                                    <button
                                                        type="button"
                                                        onClick={() => setIsCropping(!isCropping)}
                                                        className={`btn-sidebar-action ${isCropping ? 'active' : ''}`}
                                                    >
                                                        <Crop size={15} />
                                                        <span>{isCropping ? 'Done Cropping' : 'Crop Area'}</span>
                                                    </button>
                                                    {isCropping && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setEditConfig(c => ({ ...c, crop: { x: 0, y: 0, w: 100, h: 100 } }))}
                                                            className="btn-reset-crop"
                                                        >
                                                            Reset Crop
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        <div className="sidebar-footer">
                                            <button
                                                type="button"
                                                onClick={applyToAllPages}
                                                className="btn-sidebar-cancel"
                                                title="Apply current rotation, flips, and crop to all pages"
                                            >
                                                <Copy size={14} />
                                                <span>All Pages</span>
                                            </button>
                                            <button type="button" onClick={saveEdit} className="btn-sidebar-save">
                                                Apply Changes
                                            </button>
                                        </div>
                                    </aside>
                                </div>
                            </motion.div>
                        </motion.div>
                    )}
                </AnimatePresence>,
                document.body
            )}

            <style>{`
                /* Editor Overlay & Modal */
                body.body-editor-active .nav-header,
                body.body-editor-active .bottom-nav,
                body.body-editor-active .floating-help-btn {
                    display: none !important;
                }

                .editor-overlay {
                    position: fixed;
                    inset: 0;
                    background: rgba(15, 23, 42, 0.42);
                    backdrop-filter: blur(10px);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    z-index: 10000;
                    padding: 0;
                    overflow: hidden;
                }

                .editor-modal {
                    width: 100%;
                    height: 100%;
                    background: #f8fafc;
                    display: flex;
                    flex-direction: column;
                    animation: modalScaleUp 0.22s cubic-bezier(0.16, 1, 0.3, 1);
                }

                @keyframes modalScaleUp {
                    from { transform: scale(0.99); opacity: 0; }
                    to { transform: scale(1); opacity: 1; }
                }

                .editor-layout-container {
                    display: flex;
                    flex: 1;
                    min-height: 0;
                    width: 100%;
                }

                .editor-preview-area {
                    flex: 1;
                    display: flex;
                    flex-direction: column;
                    background: linear-gradient(135deg, #f8fafc 0%, rgb(255, 247, 240) 100%);
                    position: relative;
                    overflow: hidden;
                    min-height: 0;
                }

                .preview-header {
                    display: flex;
                    padding: 0.65rem 1.2rem;
                    background: rgba(255, 255, 255, 0.94);
                    backdrop-filter: blur(12px);
                    border-bottom: 1px solid rgba(15, 23, 42, 0.08);
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.75rem;
                    z-index: 100;
                }

                .btn-back-main {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.25rem;
                    background: transparent;
                    border: none;
                    border-radius: 999px;
                    padding: 0.35rem 0.5rem 0.35rem 0.2rem;
                    color: #334155;
                    font-weight: 550;
                    cursor: pointer;
                    font-size: 0.82rem;
                    transition: color 0.16s ease, transform 0.16s ease;
                }
                .btn-back-main:hover {
                    color: #f97316;
                    transform: translateX(-1px);
                }

                .pe-title-group {
                    display: inline-flex;
                    align-items: baseline;
                    gap: 0.35rem;
                }
                .page-title {
                    font-weight: 600;
                    color: #0f172a;
                    font-size: 0.9rem;
                }
                .pe-page-sub {
                    font-size: 0.76rem;
                    font-weight: 450;
                    color: #64748b;
                }

                .header-actions {
                    display: flex;
                    gap: 0.45rem;
                    align-items: center;
                }

                .btn-apply-all-header {
                    background: rgba(255, 247, 237, 0.95);
                    color: #f97316;
                    border: 1px solid rgba(249, 115, 22, 0.24);
                    padding: 0.38rem 0.8rem;
                    border-radius: 999px;
                    font-weight: 550;
                    cursor: pointer;
                    font-size: 0.75rem;
                    transition: transform 0.15s ease, box-shadow 0.15s ease;
                }
                .btn-apply-all-header:hover {
                    transform: translateY(-1px);
                    box-shadow: 0 4px 10px -4px rgba(249, 115, 22, 0.2);
                }
                .btn-save-top {
                    background: linear-gradient(135deg, #fb923c 0%, #f97316 100%);
                    color: #ffffff;
                    border: none;
                    padding: 0.4rem 0.95rem;
                    border-radius: 999px;
                    font-weight: 550;
                    cursor: pointer;
                    font-size: 0.76rem;
                    box-shadow: 0 6px 14px -6px rgba(249, 115, 22, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.32);
                    transition: transform 0.15s ease, box-shadow 0.15s ease;
                }
                .btn-save-top:hover {
                    transform: translateY(-1px);
                    box-shadow: 0 8px 18px -6px rgba(249, 115, 22, 0.5);
                }

                .preview-canvas-container {
                    flex: 1;
                    padding: 1.75rem;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    overflow: hidden;
                    background: linear-gradient(135deg, #f8fafc 0%, rgb(255, 247, 240) 100%);
                    background-image: radial-gradient(rgba(148, 163, 184, 0.24) 1px, transparent 1px);
                    background-size: 20px 20px;
                    min-height: 0;
                }

                .crop-viewport {
                    max-width: 100%;
                    max-height: 100%;
                    background: transparent;
                    box-shadow: 0 22px 46px -14px rgba(15, 23, 42, 0.22);
                    border: 1px solid rgba(15, 23, 42, 0.08);
                }

                .crop-viewport img {
                    background: #ffffff;
                    border-radius: 0;
                }

                /* Right Side: Clean Light Sidebar */
                .editor-sidebar {
                    width: 296px;
                    background: #ffffff;
                    border-left: 1px solid rgba(15, 23, 42, 0.08);
                    display: flex;
                    flex-direction: column;
                    z-index: 10;
                    box-shadow: -8px 0 24px -16px rgba(15, 23, 42, 0.12);
                }

                .sidebar-header {
                    padding: 1rem 1.2rem;
                    border-bottom: 1px solid rgba(15, 23, 42, 0.06);
                }
                .sidebar-header h3 {
                    margin: 0;
                    font-size: 0.92rem;
                    font-weight: 600;
                    color: #0f172a;
                }
                .sidebar-header p {
                    margin: 0.2rem 0 0;
                    font-size: 0.72rem;
                    color: #64748b;
                    font-weight: 450;
                }

                .sidebar-content {
                    flex: 1;
                    padding: 1.15rem 1.2rem;
                    overflow-y: auto;
                    display: flex;
                    flex-direction: column;
                    gap: 1.25rem;
                }

                .control-group {
                    display: flex;
                    flex-direction: column;
                    gap: 0.5rem;
                }
                .control-group label {
                    font-size: 0.7rem;
                    font-weight: 550;
                    color: #475569;
                }
                .pe-label-row {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                }

                .tool-grid {
                    display: grid;
                    grid-template-columns: repeat(3, 1fr);
                    gap: 0.48rem;
                }

                .sidebar-tool {
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    gap: 0.35rem;
                    padding: 0.7rem 0.35rem;
                    background: #f8fafc;
                    border: 1px solid rgba(15, 23, 42, 0.08);
                    border-radius: 13px;
                    color: #334155;
                    cursor: pointer;
                    transition: all 0.18s ease;
                }
                .sidebar-tool:hover,
                .sidebar-tool.is-active {
                    background: rgba(255, 247, 237, 0.98);
                    border-color: rgba(249, 115, 22, 0.35);
                    color: #f97316;
                }
                .sidebar-tool span {
                    font-size: 0.68rem;
                    font-weight: 550;
                    color: inherit;
                }

                .crop-row { display: flex; flex-direction: column; gap: 0.45rem; }

                .zoom-controls {
                    display: flex;
                    align-items: center;
                    background: #f8fafc;
                    border: 1px solid rgba(15, 23, 42, 0.08);
                    border-radius: 13px;
                    padding: 0.25rem;
                }
                .zoom-btn {
                    width: 32px;
                    height: 32px;
                    border: none;
                    background: #ffffff;
                    border-radius: 10px;
                    color: #334155;
                    cursor: pointer;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    box-shadow: 0 2px 6px -2px rgba(15, 23, 42, 0.1);
                    transition: all 0.16s ease;
                }
                .zoom-btn:hover {
                    background: linear-gradient(135deg, #fb923c 0%, #f97316 100%);
                    color: #ffffff;
                }
                .zoom-value {
                    flex: 1;
                    text-align: center;
                    font-size: 0.8rem;
                    font-weight: 600;
                    font-variant-numeric: tabular-nums;
                    color: #0f172a;
                }
                .btn-reset-view {
                    background: transparent;
                    border: none;
                    font-size: 0.68rem;
                    color: #f97316;
                    font-weight: 550;
                    cursor: pointer;
                    padding: 0;
                }

                .btn-sidebar-action {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 0.45rem;
                    padding: 0.62rem 0.75rem;
                    background: #f8fafc;
                    border: 1px solid rgba(15, 23, 42, 0.08);
                    border-radius: 13px;
                    font-weight: 550;
                    color: #334155;
                    cursor: pointer;
                    font-size: 0.76rem;
                    transition: all 0.18s ease;
                }
                .btn-sidebar-action:hover {
                    border-color: rgba(249, 115, 22, 0.35);
                    color: #f97316;
                    background: rgba(255, 247, 237, 0.95);
                }
                .btn-sidebar-action.active {
                    background: linear-gradient(135deg, #fb923c 0%, #f97316 100%);
                    border-color: transparent;
                    color: #ffffff;
                    box-shadow: 0 6px 14px -6px rgba(249, 115, 22, 0.42);
                }
                .btn-reset-crop {
                    background: #ffffff;
                    border: 1px solid rgba(15, 23, 42, 0.1);
                    padding: 0.48rem 0.75rem;
                    border-radius: 11px;
                    font-size: 0.72rem;
                    color: #475569;
                    font-weight: 550;
                    cursor: pointer;
                    width: 100%;
                    transition: all 0.16s ease;
                }
                .btn-reset-crop:hover {
                    border-color: rgba(249, 115, 22, 0.32);
                    color: #f97316;
                }

                .sidebar-footer {
                    padding: 0.9rem 1.2rem;
                    border-top: 1px solid rgba(15, 23, 42, 0.06);
                    display: flex;
                    gap: 0.55rem;
                    background: #ffffff;
                }
                .btn-sidebar-cancel {
                    flex: 1;
                    background: rgba(255, 247, 237, 0.95);
                    color: #f97316;
                    border: 1px solid rgba(249, 115, 22, 0.24);
                    padding: 0.65rem 0.75rem;
                    border-radius: 999px;
                    font-weight: 550;
                    cursor: pointer;
                    font-size: 0.76rem;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    gap: 0.32rem;
                    transition: transform 0.15s ease;
                }
                .btn-sidebar-cancel:hover { transform: translateY(-1px); }
                .btn-sidebar-save {
                    flex: 1.25;
                    background: linear-gradient(135deg, #fb923c 0%, #f97316 100%);
                    color: #ffffff;
                    border: none;
                    padding: 0.65rem 0.85rem;
                    border-radius: 999px;
                    font-weight: 550;
                    cursor: pointer;
                    font-size: 0.76rem;
                    box-shadow: 0 6px 14px -6px rgba(249, 115, 22, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.32);
                    transition: transform 0.15s ease;
                }
                .btn-sidebar-save:hover { transform: translateY(-1px); }

                /* Cropping Overlay (Workspace Orange) */
                .crop-mask-overlay { position: absolute; inset: 0; background: rgba(15, 23, 42, 0.48); pointer-events: none; z-index: 10; }
                .crop-selector { position: absolute; border: 1.5px solid #f97316; box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.6), inset 0 0 10px rgba(0, 0, 0, 0.18); background: transparent; pointer-events: auto; }
                .crop-grid-line-h { position: absolute; left: 0; right: 0; height: 1px; border-top: 1px dashed rgba(255, 255, 255, 0.55); pointer-events: none; }
                .crop-grid-line-h.h1 { top: 33.33%; }
                .crop-grid-line-h.h2 { top: 66.66%; }
                .crop-grid-line-v { position: absolute; top: 0; bottom: 0; width: 1px; border-left: 1px dashed rgba(255, 255, 255, 0.55); pointer-events: none; }
                .crop-grid-line-v.v1 { left: 33.33%; }
                .crop-grid-line-v.v2 { left: 66.66%; }

                .handle { position: absolute; z-index: 20; touch-action: none; transition: transform 0.1s; }
                .handle.tl { top: -3px; left: -3px; width: 18px; height: 18px; border-top: 3px solid #f97316; border-left: 3px solid #f97316; cursor: nwse-resize; }
                .handle.tr { top: -3px; right: -3px; width: 18px; height: 18px; border-top: 3px solid #f97316; border-right: 3px solid #f97316; cursor: nesw-resize; }
                .handle.bl { bottom: -3px; left: -3px; width: 18px; height: 18px; border-bottom: 3px solid #f97316; border-left: 3px solid #f97316; cursor: nesw-resize; }
                .handle.br { bottom: -3px; right: -3px; width: 18px; height: 18px; border-bottom: 3px solid #f97316; border-right: 3px solid #f97316; cursor: nwse-resize; }
                .handle.t { top: -4px; left: 50%; transform: translateX(-50%); width: 24px; height: 8px; background: #f97316; border: 1.5px solid white; border-radius: 4px; cursor: ns-resize; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25); }
                .handle.b { bottom: -4px; left: 50%; transform: translateX(-50%); width: 24px; height: 8px; background: #f97316; border: 1.5px solid white; border-radius: 4px; cursor: ns-resize; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25); }
                .handle.l { left: -4px; top: 50%; transform: translateY(-50%); width: 8px; height: 24px; background: #f97316; border: 1.5px solid white; border-radius: 4px; cursor: ew-resize; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25); }
                .handle.r { right: -4px; top: 50%; transform: translateY(-50%); width: 8px; height: 24px; background: #f97316; border: 1.5px solid white; border-radius: 4px; cursor: ew-resize; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25); }
                .handle.tl:active, .handle.tr:active, .handle.bl:active, .handle.br:active { transform: scale(1.22); }
                .handle.t:active, .handle.b:active { transform: translateX(-50%) scale(1.22); }
                .handle.l:active, .handle.r:active { transform: translateY(-50%) scale(1.22); }

                @media (max-width: 1024px) {
                    .editor-sidebar { width: 272px; }
                }

                @media (max-width: 900px) {
                    .editor-layout-container {
                        flex-direction: column;
                        height: 100%;
                    }
                    .editor-preview-area {
                        flex: 1;
                        min-height: 0;
                    }
                    .preview-header {
                        padding: 0.6rem 0.9rem;
                    }
                    .header-actions {
                        display: none;
                    }
                    .preview-canvas-container {
                        padding: 0.75rem;
                    }
                    .editor-sidebar {
                        width: 100%;
                        height: auto;
                        border-left: none;
                        border-top: 1px solid rgba(15, 23, 42, 0.08);
                        border-radius: 20px 20px 0 0;
                        box-shadow: 0 -8px 28px -12px rgba(15, 23, 42, 0.14);
                        padding: 0.85rem 0.95rem calc(env(safe-area-inset-bottom, 0px) + 0.85rem);
                    }
                    .sidebar-header {
                        display: none;
                    }
                    .sidebar-content {
                        display: grid;
                        grid-template-columns: repeat(2, minmax(0, 1fr));
                        gap: 0.75rem;
                        padding: 0;
                        overflow: visible;
                    }
                    .sidebar-content .control-group:nth-child(2) {
                        grid-column: span 2;
                    }
                    .tool-grid {
                        display: flex;
                        gap: 0.35rem;
                    }
                    .sidebar-tool {
                        flex: 1;
                        padding: 0.45rem 0.35rem;
                        flex-direction: row;
                        justify-content: center;
                        gap: 0;
                    }
                    .sidebar-tool span { display: none; }
                    .sidebar-footer {
                        margin-top: 0.75rem;
                        padding: 0.65rem 0 0;
                    }
                }

                /* Split PDF Studio - Workspace Orange Depth UI Palette */
                .pdf-split-container {
                    min-height: 100vh;
                    min-height: 100svh;
                    display: flex;
                    flex-direction: column;
                    padding-top: 0.75rem;
                    padding-bottom: 3.5rem;
                    --ps-depth-card: 0 10px 26px -14px rgba(15, 23, 42, 0.14), 0 4px 12px -6px rgba(249, 115, 22, 0.12), inset 0 1px 0 #ffffff;
                    --ps-depth-inset-lg: inset 0 4px 10px rgba(249, 115, 22, 0.1), inset 0 -1px 0 rgba(255, 255, 255, 0.88);
                    --ps-depth-inset-sm: inset 0 2px 5px rgba(249, 115, 22, 0.08);
                }

                /* Clean Containerless Sticky Header */
                .ps-header {
                    position: sticky;
                    top: 0;
                    z-index: 40;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.75rem;
                    padding: 0.45rem 0 0.75rem;
                    margin-bottom: 0.85rem;
                    background: linear-gradient(180deg, rgba(248, 250, 252, 0.96) 72%, rgba(248, 250, 252, 0) 100%);
                    backdrop-filter: blur(14px);
                    -webkit-backdrop-filter: blur(14px);
                }
                .ps-header-left {
                    display: flex;
                    align-items: center;
                    gap: 0.5rem;
                    min-width: 0;
                }
                .ps-bare-back-btn {
                    width: 30px;
                    height: 30px;
                    padding: 0;
                    border: none;
                    border-radius: 999px;
                    background: transparent;
                    color: #334155;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    flex-shrink: 0;
                    transition: transform 0.16s ease, color 0.16s ease;
                }
                .ps-bare-back-btn:hover {
                    color: #f97316;
                    transform: translateX(-1px);
                }
                .ps-header-brand {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.45rem;
                    min-width: 0;
                }
                .ps-brand-icon {
                    color: #f97316;
                    flex-shrink: 0;
                }
                .ps-title {
                    font-size: 1.05rem;
                    font-weight: 550;
                    color: #0f172a;
                    margin: 0;
                    line-height: 1.2;
                    letter-spacing: -0.015em;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }
                .ps-bare-clear-btn {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.28rem;
                    padding: 0.25rem 0.2rem;
                    border: none;
                    background: transparent;
                    color: #f97316;
                    font-size: 0.78rem;
                    font-weight: 500;
                    cursor: pointer;
                    flex-shrink: 0;
                    transition: opacity 0.16s ease, transform 0.16s ease;
                }
                .ps-bare-clear-btn:hover {
                    opacity: 0.8;
                    transform: translateY(-1px);
                }

                /* Empty State Dropzone */
                .ps-empty-wrap {
                    width: 100%;
                    max-width: 660px;
                    margin: auto;
                    display: flex;
                    flex-direction: column;
                    gap: 1rem;
                }
                .ps-dropzone {
                    position: relative;
                    height: 164px;
                    border: 1.5px dashed rgba(249, 115, 22, 0.3);
                    border-radius: 22px;
                    background: linear-gradient(135deg, rgb(255, 245, 236) 0%, rgb(254, 234, 217) 52%, rgb(255, 241, 229) 100%);
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    text-align: center;
                    padding: 1.15rem 1.25rem;
                    cursor: pointer;
                    box-shadow: var(--ps-depth-inset-lg), 0 12px 26px -16px rgba(249, 115, 22, 0.28);
                    transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.2s ease, box-shadow 0.2s ease;
                    overflow: hidden;
                }
                .ps-dropzone::before {
                    content: '';
                    position: absolute;
                    inset: 8px;
                    border-radius: 16px;
                    border: 1px dashed rgba(249, 115, 22, 0.14);
                    pointer-events: none;
                }
                .ps-dropzone:hover,
                .ps-dropzone.is-dragging {
                    transform: translateY(-2px);
                    border-color: #f97316;
                    box-shadow: var(--ps-depth-inset-lg), 0 18px 34px -14px rgba(249, 115, 22, 0.32);
                }
                .ps-hero-emblem {
                    position: relative;
                    width: 82px;
                    height: 50px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    margin-bottom: 0.65rem;
                }
                .ps-paper-card {
                    position: absolute;
                    width: 30px;
                    height: 38px;
                    border-radius: 6px;
                    background: #ffffff;
                    border: 1px solid rgba(249, 115, 22, 0.18);
                    box-shadow: 0 6px 14px -6px rgba(15, 23, 42, 0.16);
                    padding: 4px;
                    display: flex;
                    flex-direction: column;
                    gap: 3px;
                    transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
                }
                .ps-paper-back { transform: translate(-18px, 3px) rotate(-13deg); opacity: 0.9; }
                .ps-paper-front { transform: translate(18px, 3px) rotate(13deg); opacity: 0.94; }
                .ps-mini-num { font-size: 0.52rem; font-weight: 550; color: #f97316; line-height: 1; }
                .ps-mini-line { display: block; height: 3px; width: 100%; border-radius: 2px; background: #e2e8f0; }
                .ps-mini-line.short { width: 65%; }
                .ps-dropzone:hover .ps-paper-back,
                .ps-dropzone.is-dragging .ps-paper-back { transform: translate(-22px, 0) rotate(-17deg); }
                .ps-dropzone:hover .ps-paper-front,
                .ps-dropzone.is-dragging .ps-paper-front { transform: translate(22px, 0) rotate(17deg); }
                .ps-dropzone-icon {
                    position: relative;
                    z-index: 2;
                    width: 44px;
                    height: 44px;
                    border-radius: 13px;
                    background: linear-gradient(135deg, #fb923c 0%, #f97316 100%);
                    color: #ffffff;
                    border: 1px solid rgba(255, 255, 255, 0.35);
                    box-shadow: 0 8px 18px -6px rgba(249, 115, 22, 0.38), inset 0 1px 0 rgba(255, 255, 255, 0.32);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    transition: transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1);
                }
                .ps-dropzone:hover .ps-dropzone-icon,
                .ps-dropzone.is-dragging .ps-dropzone-icon { transform: translateY(-3px) scale(1.05); }
                .ps-dropzone-title {
                    font-size: 1rem;
                    font-weight: 550;
                    color: #0f172a;
                    margin: 0 0 0.2rem 0;
                    line-height: 1.3;
                    position: relative;
                    z-index: 2;
                }
                .ps-dropzone-title span { color: #f97316; }
                .ps-dropzone-sub {
                    font-size: 0.78rem;
                    font-weight: 450;
                    color: #475569;
                    margin: 0;
                    line-height: 1.4;
                    position: relative;
                    z-index: 2;
                }

                .ps-capabilities {
                    display: grid;
                    grid-template-columns: repeat(3, minmax(0, 1fr));
                    gap: 0.5rem;
                    width: 100%;
                }
                .ps-cap-item {
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    gap: 0.38rem;
                    padding: 0.42rem 0.55rem;
                    background: linear-gradient(180deg, #ffffff 0%, rgb(255, 249, 244) 100%);
                    border: 1px solid rgba(249, 115, 22, 0.14);
                    border-radius: 999px;
                    box-shadow: 0 4px 10px -6px rgba(249, 115, 22, 0.14), inset 0 1px 0 #ffffff;
                    min-width: 0;
                }
                .ps-cap-bare-icon { flex-shrink: 0; }
                .ps-cap-bare-icon.is-green { color: #10b981; }
                .ps-cap-bare-icon.is-orange { color: #f97316; }
                .ps-cap-bare-icon.is-amber { color: #f59e0b; }
                .ps-cap-text { min-width: 0; }
                .ps-cap-text h3 {
                    font-size: 0.72rem;
                    font-weight: 500;
                    color: #334155;
                    margin: 0;
                    line-height: 1.2;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }

                /* Section Bars & Action Pills */
                .ps-section-bar {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.65rem;
                    margin-bottom: 0.6rem;
                }
                .ps-section-title-group {
                    display: flex;
                    align-items: center;
                    gap: 0.45rem;
                    min-width: 0;
                }
                .ps-section-title {
                    margin: 0;
                    font-size: 0.86rem;
                    font-weight: 550;
                    color: #0f172a;
                }
                .ps-count-badge {
                    font-size: 0.68rem;
                    font-weight: 550;
                    color: #f97316;
                    background: rgba(249, 115, 22, 0.1);
                    padding: 0.15rem 0.52rem;
                    border-radius: 999px;
                }
                .ps-add-pill-btn {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.3rem;
                    padding: 0.35rem 0.78rem;
                    border-radius: 999px;
                    border: 1px solid rgba(249, 115, 22, 0.22);
                    background: linear-gradient(135deg, rgba(249, 115, 22, 0.1) 0%, rgba(249, 115, 22, 0.18) 100%);
                    color: #f97316;
                    font-size: 0.72rem;
                    font-weight: 550;
                    cursor: pointer;
                    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.72), 0 2px 6px rgba(249, 115, 22, 0.08);
                    transition: transform 0.15s ease, box-shadow 0.15s ease;
                }
                .ps-add-pill-btn:hover {
                    transform: translateY(-1px);
                    box-shadow: 0 4px 10px rgba(249, 115, 22, 0.16);
                }
                .ps-toggle-group {
                    display: flex;
                    gap: 0.32rem;
                    flex-shrink: 0;
                }
                .ps-toggle-btn {
                    background: #ffffff;
                    border: 1px solid rgba(15, 23, 42, 0.1);
                    padding: 0.28rem 0.65rem;
                    font-size: 0.7rem;
                    font-weight: 500;
                    color: #475569;
                    cursor: pointer;
                    border-radius: 999px;
                    transition: all 0.16s ease;
                }
                .ps-toggle-btn:hover {
                    border-color: rgba(249, 115, 22, 0.32);
                    color: #f97316;
                }
                .ps-toggle-btn.active {
                    background: linear-gradient(135deg, #fb923c 0%, #f97316 100%);
                    color: #ffffff;
                    border-color: transparent;
                    font-weight: 550;
                }

                .ps-file-section { margin-top: 0.15rem; }
                .ps-preview-section { margin-top: 1.2rem; }

                /* Source File Card Well (Sharp Border Radius: 0 card inside soft depth well) */
                .ps-files-well {
                    background: linear-gradient(135deg, rgb(255, 245, 236) 0%, rgb(254, 234, 217) 52%, rgb(255, 241, 229) 100%);
                    border: 1.5px solid rgba(249, 115, 22, 0.16);
                    border-radius: 18px;
                    padding: 0.62rem;
                    box-shadow: var(--ps-depth-inset-lg);
                }
                .ps-file-card {
                    display: flex;
                    align-items: center;
                    gap: 0.65rem;
                    padding: 0.56rem 0.72rem;
                    background: #ffffff;
                    border: 1px solid rgba(15, 23, 42, 0.08);
                    border-left: 3px solid #f97316;
                    border-radius: 0;
                    box-shadow: 0 6px 14px -8px rgba(15, 23, 42, 0.12), inset 0 1px 0 #ffffff;
                }
                .ps-file-icon {
                    color: #f97316;
                    display: flex;
                    align-items: center;
                    flex-shrink: 0;
                }
                .ps-file-details {
                    flex: 1;
                    min-width: 0;
                }
                .ps-file-name {
                    font-size: 0.78rem;
                    font-weight: 550;
                    color: #0f172a;
                    margin: 0;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }
                .ps-file-meta {
                    font-size: 0.66rem;
                    font-weight: 450;
                    color: #64748b;
                    margin: 0.08rem 0 0;
                }
                .ps-file-remove-btn {
                    width: 24px;
                    height: 24px;
                    border-radius: 999px;
                    border: none;
                    background: transparent;
                    color: #94a3b8;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    flex-shrink: 0;
                    transition: color 0.15s ease, background 0.15s ease;
                }
                .ps-file-remove-btn:hover {
                    color: #f97316;
                    background: rgba(249, 115, 22, 0.1);
                }

                /* Scanning Document Loading Animation */
                .ps-inline-progress {
                    background: linear-gradient(135deg, #ffffff 0%, rgb(255, 247, 240) 55%, rgb(254, 239, 226) 100%);
                    border: 1px solid rgba(249, 115, 22, 0.18);
                    border-radius: 16px;
                    padding: 0.72rem 0.92rem;
                    margin-bottom: 0.85rem;
                    box-shadow: 0 10px 22px -12px rgba(249, 115, 22, 0.2), inset 0 1px 0 #ffffff;
                    animation: psPageEnter 0.24s cubic-bezier(0.22, 1, 0.36, 1);
                }
                .ps-inline-progress-top {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.75rem;
                    margin-bottom: 0.55rem;
                }
                .ps-loader-head {
                    display: flex;
                    align-items: center;
                    gap: 0.62rem;
                    min-width: 0;
                    flex: 1;
                }
                .ps-loader-emblem {
                    position: relative;
                    width: 30px;
                    height: 30px;
                    border-radius: 9px;
                    background: rgba(249, 115, 22, 0.1);
                    border: 1px solid rgba(249, 115, 22, 0.18);
                    color: #f97316;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    flex-shrink: 0;
                    overflow: hidden;
                    animation: psPulseRing 1.9s ease-in-out infinite;
                }
                .ps-loader-scan {
                    position: absolute;
                    left: 2px;
                    right: 2px;
                    height: 2px;
                    border-radius: 999px;
                    background: linear-gradient(90deg, transparent 0%, #f97316 50%, transparent 100%);
                    box-shadow: 0 0 6px rgba(249, 115, 22, 0.6);
                    animation: psScanBeam 1.25s ease-in-out infinite;
                }
                .ps-loader-copy {
                    display: flex;
                    flex-direction: column;
                    min-width: 0;
                    gap: 0.06rem;
                }
                .ps-loader-title {
                    font-size: 0.76rem;
                    font-weight: 550;
                    color: #0f172a;
                    line-height: 1.25;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }
                .ps-loader-file {
                    font-size: 0.67rem;
                    font-weight: 450;
                    color: #64748b;
                    line-height: 1.2;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }
                .ps-inline-progress-pct {
                    font-size: 0.72rem;
                    font-weight: 600;
                    font-variant-numeric: tabular-nums;
                    color: #f97316;
                    background: rgba(255, 255, 255, 0.9);
                    border: 1px solid rgba(249, 115, 22, 0.16);
                    padding: 0.18rem 0.52rem;
                    border-radius: 999px;
                    box-shadow: inset 0 1px 0 #ffffff;
                    flex-shrink: 0;
                }
                .ps-inline-track {
                    width: 100%;
                    height: 7px;
                    border-radius: 999px;
                    background: rgba(249, 115, 22, 0.12);
                    box-shadow: inset 0 1px 2px rgba(249, 115, 22, 0.12);
                    overflow: hidden;
                    position: relative;
                }
                .ps-inline-fill {
                    height: 100%;
                    border-radius: 999px;
                    background: linear-gradient(90deg, #fdba74 0%, #fb923c 45%, #f97316 100%);
                    transition: width 0.24s cubic-bezier(0.22, 1, 0.36, 1);
                    position: relative;
                    overflow: hidden;
                }
                .ps-inline-fill::after {
                    content: '';
                    position: absolute;
                    inset: 0;
                    background: linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.65) 50%, transparent 100%);
                    transform: translateX(-100%);
                    animation: psProgressFlow 1.2s ease-in-out infinite;
                }

                @keyframes psScanBeam {
                    0%, 100% { top: 4px; opacity: 0.35; }
                    50% { top: calc(100% - 6px); opacity: 1; }
                }
                @keyframes psPulseRing {
                    0%, 100% { box-shadow: 0 0 0 0 rgba(249, 115, 22, 0.22); }
                    50% { box-shadow: 0 0 0 5px rgba(249, 115, 22, 0); }
                }
                @keyframes psProgressFlow {
                    0% { transform: translateX(-100%); }
                    100% { transform: translateX(180%); }
                }
                @keyframes psPageEnter {
                    0% { opacity: 0; transform: translateY(10px) scale(0.96); }
                    100% { opacity: 1; transform: translateY(0) scale(1); }
                }
                @keyframes psShimmerSlide {
                    0% { background-position: -200% 0; }
                    100% { background-position: 200% 0; }
                }

                /* Horizontal Single-Row Swipeable Pages Well */
                .ps-preview-well {
                    background: linear-gradient(135deg, rgb(255, 245, 236) 0%, rgb(254, 234, 217) 52%, rgb(255, 241, 229) 100%);
                    border: 1.5px solid rgba(249, 115, 22, 0.16);
                    border-radius: 18px;
                    padding: 0.78rem;
                    box-shadow: var(--ps-depth-inset-lg);
                    overflow-x: auto;
                    overflow-y: hidden;
                    -webkit-overflow-scrolling: touch;
                    scroll-snap-type: x proximity;
                    scrollbar-width: thin;
                    scrollbar-color: rgba(249, 115, 22, 0.25) transparent;
                }
                .ps-preview-well.is-sorting { scroll-snap-type: none; }
                .ps-preview-well::-webkit-scrollbar { height: 6px; }
                .ps-preview-well::-webkit-scrollbar-track { background: rgba(255, 255, 255, 0.55); border-radius: 999px; }
                .ps-preview-well::-webkit-scrollbar-thumb { background: rgba(249, 115, 22, 0.25); border-radius: 999px; }
                .ps-preview-well::-webkit-scrollbar-thumb:hover { background: #f97316; }

                .ps-pages-track {
                    display: flex;
                    flex-direction: row;
                    flex-wrap: nowrap;
                    gap: 0.75rem;
                    width: max-content;
                    min-width: 100%;
                    align-items: stretch;
                    touch-action: pan-x;
                }

                .ps-page-card {
                    flex: 0 0 132px;
                    width: 132px;
                    scroll-snap-align: start;
                    background: #ffffff;
                    border: 1px solid rgba(15, 23, 42, 0.09);
                    border-radius: 0;
                    display: flex;
                    flex-direction: column;
                    position: relative;
                    transition: box-shadow 0.2s ease, border-color 0.2s ease;
                    box-shadow: 0 6px 16px -8px rgba(15, 23, 42, 0.12), inset 0 1px 0 #ffffff;
                    overflow: hidden;
                    cursor: grab;
                    animation: psPageEnter 0.26s cubic-bezier(0.22, 1, 0.36, 1);
                }
                .ps-page-card.is-selected {
                    border-color: rgba(249, 115, 22, 0.45);
                    box-shadow: 0 8px 18px -8px rgba(249, 115, 22, 0.22), inset 0 1px 0 #ffffff;
                }
                .ps-page-card.dragging {
                    box-shadow: 0 16px 32px -8px rgba(249, 115, 22, 0.26);
                    border-color: #fb923c;
                    opacity: 0.96;
                    cursor: grabbing;
                }

                .ps-page-skeleton {
                    cursor: default;
                    pointer-events: none;
                }
                .ps-skel-overlay-box {
                    position: absolute;
                    top: 6px;
                    right: 6px;
                }
                .ps-skel-box {
                    width: 15px;
                    height: 15px;
                    border-radius: 5px;
                    background: #e2e8f0;
                }
                .ps-skel-body {
                    background: linear-gradient(90deg, #f8fafc 25%, #fff7ed 50%, #f8fafc 75%);
                    background-size: 200% 100%;
                    animation: psShimmerSlide 1.35s infinite linear;
                }
                .ps-skel-lines {
                    width: 68%;
                    display: flex;
                    flex-direction: column;
                    gap: 6px;
                }
                .ps-skel-lines span {
                    display: block;
                    height: 5px;
                    border-radius: 999px;
                    background: rgba(148, 163, 184, 0.25);
                }
                .ps-skel-lines span.short { width: 58%; }
                .ps-skel-label {
                    width: 42px;
                    height: 9px;
                    border-radius: 999px;
                    background: #e2e8f0;
                }

                .ps-shift-btn {
                    position: absolute;
                    top: 50%;
                    transform: translateY(-50%);
                    width: 24px;
                    height: 24px;
                    background: rgba(255, 255, 255, 0.94);
                    color: #475569;
                    border: 1px solid rgba(15, 23, 42, 0.1);
                    border-radius: 999px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    box-shadow: 0 3px 8px rgba(15, 23, 42, 0.12);
                    cursor: pointer;
                    z-index: 20;
                    transition: all 0.18s ease;
                }
                .ps-shift-btn.left { left: 4px; }
                .ps-shift-btn.right { right: 4px; }
                .ps-shift-btn:hover:not(:disabled) {
                    background: linear-gradient(135deg, #fb923c 0%, #f97316 100%);
                    color: #ffffff;
                    border-color: transparent;
                    transform: translateY(-50%) scale(1.06);
                }
                .ps-shift-btn:disabled { display: none; }

                .ps-page-check {
                    position: absolute;
                    top: 6px;
                    right: 6px;
                    z-index: 20;
                    width: 19px;
                    height: 19px;
                    border-radius: 6px;
                    border: 1.5px solid #cbd5e1;
                    background: rgba(255, 255, 255, 0.96);
                    box-shadow: 0 2px 6px rgba(15, 23, 42, 0.16);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    color: #ffffff;
                    cursor: pointer;
                    padding: 0;
                    transition: all 0.16s ease;
                }
                .ps-page-check.checked {
                    background: linear-gradient(135deg, #fb923c 0%, #f97316 100%);
                    border-color: transparent;
                    box-shadow: 0 3px 8px rgba(249, 115, 22, 0.38);
                }

                .ps-thumb-box {
                    flex: 1;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    background: #f8fafc;
                    padding: 0.2rem;
                    aspect-ratio: 1 / 1.16;
                    position: relative;
                    overflow: hidden;
                    cursor: pointer;
                }
                .ps-thumb-box img {
                    max-width: 100%;
                    max-height: 100%;
                    box-shadow: 0 3px 10px rgba(15, 23, 42, 0.08);
                    display: block;
                    transition: transform 0.2s ease, opacity 0.2s ease;
                }
                .ps-glass-blur {
                    position: absolute;
                    inset: 0;
                    z-index: 8;
                    pointer-events: none;
                    background: rgba(255, 255, 255, 0.48);
                    backdrop-filter: blur(4px) saturate(115%);
                    -webkit-backdrop-filter: blur(4px) saturate(115%);
                    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.55);
                    transition: opacity 0.18s ease;
                }
                .ps-edited-dot {
                    position: absolute;
                    right: 6px;
                    bottom: 6px;
                    z-index: 12;
                    width: 7px;
                    height: 7px;
                    border-radius: 999px;
                    background: #f97316;
                    box-shadow: 0 0 0 2px #ffffff;
                }

                .ps-card-footer {
                    padding: 0.3rem 0.42rem;
                    background: #ffffff;
                    border-top: 1px solid rgba(15, 23, 42, 0.06);
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.25rem;
                }
                .ps-page-num {
                    color: #475569;
                    font-weight: 600;
                    font-size: 0.66rem;
                    white-space: nowrap;
                }
                .ps-edit-icon-btn {
                    width: 24px;
                    height: 24px;
                    padding: 0;
                    border-radius: 7px;
                    border: 1px solid rgba(249, 115, 22, 0.18);
                    background: rgba(255, 247, 237, 0.94);
                    color: #f97316;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    transition: all 0.16s ease;
                }
                .ps-edit-icon-btn:hover {
                    background: linear-gradient(135deg, #fb923c 0%, #f97316 100%);
                    color: #ffffff;
                    border-color: transparent;
                }

                /* Export Sidebar Panel */
                .split-layout-grid {
                    display: grid;
                    grid-template-columns: 1fr;
                    gap: 1.2rem;
                    align-items: start;
                    max-width: 100%;
                    overflow: hidden;
                }
                .split-main {
                    max-width: 100%;
                    overflow: hidden;
                    min-width: 0;
                }
                .split-sidebar {
                    min-width: 0;
                    width: 100%;
                }
                @media (min-width: 960px) {
                    .split-layout-grid.has-files {
                        grid-template-columns: minmax(0, 1fr) 300px;
                    }
                }

                .ps-summary-card {
                    background: linear-gradient(180deg, #ffffff 0%, rgb(255, 250, 245) 100%);
                    border: 1px solid rgba(249, 115, 22, 0.16);
                    border-radius: 20px;
                    padding: 1.1rem;
                    box-shadow: var(--ps-depth-card);
                    position: sticky;
                    top: 3.4rem;
                    width: 100%;
                    box-sizing: border-box;
                }
                .ps-summary-head {
                    display: flex;
                    align-items: baseline;
                    justify-content: space-between;
                    gap: 0.5rem;
                    margin-bottom: 0.72rem;
                }
                .ps-summary-title {
                    font-size: 0.92rem;
                    font-weight: 550;
                    margin: 0;
                    color: #0f172a;
                }
                .ps-summary-count {
                    font-size: 0.7rem;
                    font-weight: 500;
                    color: #64748b;
                }
                .ps-mode-tabs {
                    display: grid;
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                    gap: 0.35rem;
                    padding: 0.3rem;
                    border-radius: 14px;
                    background: linear-gradient(135deg, rgb(255, 245, 236) 0%, rgb(254, 234, 217) 100%);
                    box-shadow: var(--ps-depth-inset-sm);
                    margin-bottom: 0.55rem;
                }
                .ps-mode-tab {
                    border: none;
                    border-radius: 10px;
                    padding: 0.48rem 0.5rem;
                    background: transparent;
                    color: #475569;
                    font-size: 0.72rem;
                    font-weight: 550;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    gap: 0.32rem;
                    cursor: pointer;
                    transition: all 0.18s ease;
                    white-space: nowrap;
                }
                .ps-mode-tab.active {
                    background: #ffffff;
                    color: #f97316;
                    box-shadow: 0 4px 10px -4px rgba(249, 115, 22, 0.25), inset 0 1px 0 #ffffff;
                }
                .ps-mode-hint {
                    margin: 0 0 0.85rem;
                    font-size: 0.7rem;
                    font-weight: 450;
                    color: #64748b;
                    line-height: 1.38;
                }
                .ps-field-label-row {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.4rem;
                    margin-bottom: 0.35rem;
                }
                .ps-field-label-row .ps-field-label {
                    margin-bottom: 0;
                }
                .ps-field-quick-link {
                    border: none;
                    background: transparent;
                    padding: 0;
                    color: #f97316;
                    font-size: 0.68rem;
                    font-weight: 550;
                    cursor: pointer;
                }
                .ps-select-hint {
                    margin: 0.2rem 0 0;
                    font-size: 0.69rem;
                    font-weight: 500;
                    color: #f97316;
                    text-align: center;
                }

                .ps-field-group { margin-bottom: 0.85rem; }
                .ps-field-label {
                    display: block;
                    font-size: 0.7rem;
                    font-weight: 500;
                    color: #475569;
                    margin-bottom: 0.35rem;
                }
                .ps-text-input {
                    width: 100%;
                    padding: 0.5rem 0.68rem;
                    font-size: 0.78rem;
                    font-weight: 500;
                    border: 1px solid rgba(15, 23, 42, 0.12);
                    border-radius: 11px;
                    outline: none;
                    color: #0f172a;
                    background: #ffffff;
                    box-sizing: border-box;
                    transition: border-color 0.16s ease, box-shadow 0.16s ease;
                }
                .ps-text-input:focus {
                    border-color: #f97316;
                    box-shadow: 0 0 0 3px rgba(249, 115, 22, 0.12);
                }
                .ps-filename-row {
                    display: flex;
                    align-items: center;
                    gap: 0.4rem;
                }
                .ps-filename-input {
                    flex: 1;
                    min-width: 0;
                    padding: 0.5rem 0.68rem;
                    font-size: 0.78rem;
                    font-weight: 500;
                    border: 1px solid rgba(15, 23, 42, 0.12);
                    border-radius: 11px;
                    outline: none;
                    color: #0f172a;
                    background: #ffffff;
                    box-sizing: border-box;
                    transition: border-color 0.16s ease, box-shadow 0.16s ease;
                }
                .ps-filename-input:focus {
                    border-color: #f97316;
                    box-shadow: 0 0 0 3px rgba(249, 115, 22, 0.12);
                }
                .ps-ext-badge {
                    font-size: 0.68rem;
                    font-weight: 550;
                    color: #f97316;
                    background: rgba(249, 115, 22, 0.1);
                    padding: 0.4rem 0.52rem;
                    border-radius: 10px;
                    flex-shrink: 0;
                }

                .ps-export-actions {
                    display: flex;
                    flex-direction: column;
                    gap: 0.48rem;
                    margin-top: 0.9rem;
                }
                .ps-extract-btn {
                    width: 100%;
                    border: none;
                    padding: 0.74rem 1rem;
                    font-weight: 550;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 7px;
                    cursor: pointer;
                    transition: all 0.2s ease;
                    font-size: 0.82rem;
                    border-radius: 999px;
                    color: #ffffff;
                    background: linear-gradient(135deg, #fb923c 0%, #f97316 100%);
                    box-shadow: 0 8px 18px -6px rgba(249, 115, 22, 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.32);
                }
                .ps-extract-btn:hover:not(:disabled) {
                    transform: translateY(-1px);
                    box-shadow: 0 10px 22px -6px rgba(249, 115, 22, 0.44), inset 0 1px 0 rgba(255, 255, 255, 0.32);
                }
                .ps-extract-btn:disabled {
                    opacity: 0.45;
                    cursor: not-allowed;
                    background: #cbd5e1 !important;
                    box-shadow: none !important;
                    color: #64748b !important;
                }
                .ps-extract-btn.is-processing {
                    opacity: 0.96 !important;
                    background: linear-gradient(135deg, #fb923c 0%, #f97316 100%) !important;
                    color: #ffffff !important;
                    position: relative;
                    overflow: hidden;
                    cursor: wait;
                }
                .ps-extract-btn.is-processing::after {
                    content: '';
                    position: absolute;
                    inset: 0;
                    background: linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.36) 50%, transparent 100%);
                    transform: translateX(-100%);
                    animation: psProgressFlow 1.1s ease-in-out infinite;
                }

                .ps-zip-btn, .ps-zip-all-btn {
                    width: 100%;
                    padding: 0.62rem 0.9rem;
                    font-size: 0.76rem;
                    font-weight: 550;
                    border-radius: 999px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 6px;
                    cursor: pointer;
                    transition: transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease;
                }
                .ps-zip-btn {
                    border: 1px solid rgba(249, 115, 22, 0.24);
                    background: rgba(255, 247, 237, 0.96);
                    color: #f97316;
                }
                .ps-zip-btn:hover:not(:disabled) {
                    transform: translateY(-1px);
                    box-shadow: 0 4px 10px -4px rgba(249, 115, 22, 0.2);
                }
                .ps-zip-all-btn {
                    border: 1px solid rgba(15, 23, 42, 0.1);
                    background: #ffffff;
                    color: #475569;
                }
                .ps-zip-all-btn:hover:not(:disabled) {
                    border-color: rgba(249, 115, 22, 0.28);
                    color: #0f172a;
                }
                .ps-zip-btn:disabled, .ps-zip-all-btn:disabled {
                    opacity: 0.45;
                    cursor: not-allowed;
                }

                /* Post-Download Completion Showcase & Other Tools */
                .ps-complete-wrap {
                    width: 100%;
                    max-width: 720px;
                    margin: 0.75rem auto 0;
                    display: flex;
                    flex-direction: column;
                    gap: 1.5rem;
                    animation: psPageEnter 0.28s cubic-bezier(0.22, 1, 0.36, 1);
                }
                .ps-complete-card {
                    background: linear-gradient(180deg, #ffffff 0%, rgb(255, 249, 244) 100%);
                    border: 1px solid rgba(249, 115, 22, 0.16);
                    border-radius: 22px;
                    padding: 1.35rem;
                    box-shadow: var(--ps-depth-card);
                    display: flex;
                    flex-direction: column;
                    gap: 1rem;
                }
                .ps-complete-top {
                    display: flex;
                    flex-direction: column;
                    align-items: flex-start;
                    gap: 0.45rem;
                }
                .ps-complete-badge {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.35rem;
                    padding: 0.28rem 0.72rem;
                    border-radius: 999px;
                    background: #ecfdf5;
                    border: 1px solid rgba(16, 185, 129, 0.22);
                    color: #059669;
                    font-size: 0.72rem;
                    font-weight: 550;
                }
                .ps-complete-heading {
                    margin: 0;
                    font-size: 1.12rem;
                    font-weight: 600;
                    color: #0f172a;
                    letter-spacing: -0.015em;
                }
                .ps-final-file-well {
                    background: linear-gradient(135deg, rgb(255, 245, 236) 0%, rgb(254, 234, 217) 52%, rgb(255, 241, 229) 100%);
                    border: 1px solid rgba(249, 115, 22, 0.16);
                    border-radius: 16px;
                    padding: 0.85rem;
                    box-shadow: var(--ps-depth-inset-lg);
                }
                .ps-final-file-row {
                    background: #ffffff;
                    border: 1px solid rgba(15, 23, 42, 0.08);
                    border-radius: 0;
                    padding: 0.7rem 0.85rem;
                    display: flex;
                    align-items: center;
                    gap: 0.85rem;
                    box-shadow: 0 6px 14px -8px rgba(15, 23, 42, 0.12);
                }
                .ps-final-thumb {
                    width: 44px;
                    height: 58px;
                    border: 1px solid rgba(15, 23, 42, 0.1);
                    border-radius: 0;
                    background: #f8fafc;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    overflow: hidden;
                    flex-shrink: 0;
                }
                .ps-final-thumb img {
                    width: 100%;
                    height: 100%;
                    object-fit: cover;
                    display: block;
                }
                .ps-final-meta-col { min-width: 0; flex: 1; }
                .ps-final-filename {
                    margin: 0 0 0.22rem;
                    font-size: 0.92rem;
                    font-weight: 600;
                    color: #0f172a;
                    word-break: break-word;
                }
                .ps-final-specs {
                    margin: 0;
                    font-size: 0.74rem;
                    font-weight: 450;
                    color: #64748b;
                }
                .ps-complete-actions {
                    display: flex;
                    align-items: center;
                    gap: 0.6rem;
                    flex-wrap: wrap;
                }
                .ps-download-again-btn {
                    flex: 1;
                    min-width: 170px;
                }
                .ps-secondary-pill-btn {
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    gap: 0.32rem;
                    padding: 0.72rem 1.05rem;
                    border-radius: 999px;
                    border: 1px solid rgba(15, 23, 42, 0.12);
                    background: #ffffff;
                    color: #334155;
                    font-size: 0.8rem;
                    font-weight: 550;
                    cursor: pointer;
                    transition: all 0.18s ease;
                }
                .ps-secondary-pill-btn:hover {
                    border-color: rgba(249, 115, 22, 0.35);
                    color: #f97316;
                }

                .ps-other-tools-section {
                    display: flex;
                    flex-direction: column;
                    gap: 0.72rem;
                }
                .ps-other-tools-header {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.5rem;
                }
                .ps-other-tools-header h3 {
                    margin: 0;
                    font-size: 0.9rem;
                    font-weight: 550;
                    color: #0f172a;
                }
                .ps-all-tools-link {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.28rem;
                    border: none;
                    background: transparent;
                    color: #f97316;
                    font-size: 0.76rem;
                    font-weight: 550;
                    cursor: pointer;
                    padding: 0.2rem 0.1rem;
                }
                .ps-other-tools-grid {
                    display: grid;
                    grid-template-columns: repeat(auto-fill, minmax(195px, 1fr));
                    gap: 0.65rem;
                }
                .ps-other-tool-card {
                    display: flex;
                    align-items: center;
                    gap: 0.65rem;
                    padding: 0.72rem 0.85rem;
                    background: #ffffff;
                    border: 1px solid rgba(15, 23, 42, 0.08);
                    border-radius: 16px;
                    box-shadow: 0 6px 16px -10px rgba(15, 23, 42, 0.12), inset 0 1px 0 #ffffff;
                    cursor: pointer;
                    text-align: left;
                    transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
                }
                .ps-other-tool-card:hover:not(:disabled) {
                    transform: translateY(-2px);
                    border-color: rgba(249, 115, 22, 0.3);
                    box-shadow: 0 10px 22px -10px rgba(249, 115, 22, 0.2);
                }
                .ps-other-tool-card:disabled { opacity: 0.6; cursor: wait; }
                .ps-other-tool-icon {
                    width: 34px;
                    height: 34px;
                    border-radius: 10px;
                    background: rgba(249, 115, 22, 0.1);
                    color: #f97316;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    flex-shrink: 0;
                }
                .ps-other-tool-text {
                    display: flex;
                    flex-direction: column;
                    min-width: 0;
                    flex: 1;
                }
                .ps-other-tool-text strong {
                    font-size: 0.78rem;
                    font-weight: 550;
                    color: #0f172a;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }
                .ps-other-tool-text span {
                    font-size: 0.67rem;
                    font-weight: 450;
                    color: #64748b;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }
                .ps-other-tool-arrow { color: #94a3b8; flex-shrink: 0; }

                /* Toasts & Spin */
                .error-toast {
                    position: fixed;
                    bottom: 2rem;
                    left: 50%;
                    transform: translateX(-50%);
                    background: #ffffff;
                    padding: 0.85rem 1.35rem;
                    border-radius: 14px;
                    box-shadow: 0 20px 40px rgba(15, 23, 42, 0.14);
                    display: flex;
                    align-items: center;
                    gap: 10px;
                    z-index: 10000;
                    border: 1px solid #fee2e2;
                    font-size: 0.82rem;
                }
                .success-toast {
                    position: fixed;
                    bottom: 2rem;
                    left: 50%;
                    transform: translateX(-50%);
                    color: #ffffff;
                    padding: 0.78rem 1.35rem;
                    border-radius: 999px;
                    display: flex;
                    align-items: center;
                    gap: 10px;
                    z-index: 10000;
                    font-size: 0.82rem;
                    font-weight: 550;
                    box-shadow: 0 20px 40px rgba(15, 23, 42, 0.2);
                    background: #0f172a;
                }
                .toast-close-btn {
                    background: none;
                    border: none;
                    color: #94a3b8;
                    cursor: pointer;
                }
                .spin { animation: spin 1s linear infinite; }
                @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }

                @media (max-width: 768px) {
                    .pdf-split-container {
                        padding-top: 0 !important;
                        padding-bottom: 5.5rem !important;
                    }
                    .ps-header {
                        margin: 0 -0.75rem 0.85rem;
                        padding: calc(env(safe-area-inset-top, 0px) + 0.65rem) 0.75rem 0.65rem;
                    }
                    .ps-title { font-size: 0.94rem; }
                    .ps-dropzone { height: 148px; }
                    .ps-cap-item { padding: 0.38rem 0.42rem; gap: 0.3rem; }
                    .ps-cap-text h3 { font-size: 0.66rem; }
                    .ps-files-well { padding: 0.55rem; border-radius: 16px; }
                    .ps-preview-section { margin-top: 0.95rem; }
                    .ps-preview-well { padding: 0.65rem; border-radius: 16px; }
                    .ps-page-card { flex: 0 0 120px; width: 120px; border-radius: 0; }
                    .ps-summary-card { position: static; margin-top: 0.25rem; padding: 1rem; }
                    .ps-complete-card { padding: 1rem; border-radius: 18px; }
                    .ps-other-tools-grid { grid-template-columns: 1fr; }
                }
            `}</style>
        </main>
    );
};

export default PdfSplit;
