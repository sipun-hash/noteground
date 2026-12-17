import SEO from '../../components/SEO';
import { buildToolStructuredData } from '../../utils/seoSchemas';
import React, { useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { 
    Upload, FileText, Download, ArrowRight,
    X, RotateCw, RotateCcw, Trash2,
    ChevronLeft, ChevronRight, LayoutGrid, AlertCircle,
    Plus, Combine, GripVertical, Check, Maximize2,
    Eye, Minimize2, Droplets, Lock, Unlock
} from 'lucide-react';
import {
    isPdfFile,
    computeThumbnailScale,
    reorderPagesByFileOrder,
    formatBytesCompact,
    buildMergedOutputFilename,
    canvasToThumbnailUrl,
    restoreDeletedPageEntry,
    restoreAllDeletedEntries,
    computeRotatedStageSize
} from '../../utils/pdfMergeHelpers';
import { getChainTargets, setHandoffFiles } from '../../services/toolHandoffStore';
import { useNavigate } from 'react-router-dom';
import { PDFDocument, degrees } from 'pdf-lib';
import { loadEditablePdfDoc } from '../../utils/pdfLoadSafe';
import * as pdfjsLib from 'pdfjs-dist';
import { configurePdfWorker } from '../../utils/pdfWorker';

// Set up bundled local PDF.js worker
configurePdfWorker(pdfjsLib);

// DND Kit Imports
import {
    DndContext, 
    closestCenter,
    KeyboardSensor,
    MouseSensor,
    TouchSensor,
    useSensors,
    useSensor,
    DragOverlay,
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

const SortableFileItem = ({ file, index, onRemove }) => {
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging
    } = useSortable({ id: file.id });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.3 : 1,
        zIndex: isDragging ? 100 : 1,
        willChange: 'transform'
    };

    return (
        <div
            ref={setNodeRef}
            style={style}
            className="pm-file-card"
            {...attributes}
            {...listeners}
            onContextMenu={(e) => e.preventDefault()}
        >
            <span
                className="pm-file-drag-handle"
                title="Press and hold to reorder file"
                aria-hidden="true"
            >
                <GripVertical size={13} />
            </span>
            <span className="pm-file-index" aria-hidden="true">#{index + 1}</span>
            <div className="pm-file-icon">
                <FileText size={16} />
            </div>
            <div className="pm-file-details">
                <p className="pm-file-name" title={file.name}>{file.name}</p>
                <p className="pm-file-meta">{formatBytesCompact(file.size)}</p>
            </div>
            <button
                type="button"
                onClick={(e) => {
                    e.stopPropagation();
                    onRemove(file.id);
                }}
                onPointerDown={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
                className="pm-remove-btn"
                aria-label={`Remove ${file.name}`}
            >
                <X size={15} />
            </button>
        </div>
    );
};

const SortablePageItem = ({
    page,
    idx,
    files,
    deletePage,
    swapPages,
    rotatePage,
    openFullscreen,
    pagesLength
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
        willChange: 'transform'
    };

    const preventDrag = (e) => {
        e.stopPropagation();
    };

    const isRotatedSideways = page.rotation % 180 !== 0;

    return (
        <div
            ref={setNodeRef}
            style={style}
            className="pm-page-card"
            {...attributes}
            {...listeners}
            onContextMenu={(e) => e.preventDefault()}
        >
            {/* Top bar */}
            <div className="pm-card-header">
                <span
                    className="pm-page-drag-handle"
                    title="Press and hold to reorder page"
                >
                    <GripVertical size={12} style={{ flexShrink: 0, color: '#94a3b8' }} />
                    <span className="pm-source-badge" title={page.fileName}>
                        File {files.findIndex(f => f.id === page.fileId) + 1}
                    </span>
                </span>
                <button
                    type="button"
                    className="pm-page-delete-btn"
                    onClick={(e) => {
                        e.stopPropagation();
                        deletePage(page.id);
                    }}
                    onPointerDown={preventDrag}
                    onMouseDown={preventDrag}
                    onTouchStart={preventDrag}
                    title="Delete Page"
                    aria-label={`Delete page ${idx + 1}`}
                >
                    <Trash2 size={11} strokeWidth={2.2} />
                </button>
            </div>

            {/* Thumbnail (100% unobstructed page content) */}
            <div
                className="pm-thumb-box"
                onClick={(e) => {
                    e.stopPropagation();
                    openFullscreen(page);
                }}
            >
                <img
                    src={page.thumbnail}
                    alt={`Page ${page.pageNumber}`}
                    draggable={false}
                    style={{
                        transform: `rotate(${page.rotation}deg)`,
                        maxWidth: isRotatedSideways ? '80%' : '100%',
                        maxHeight: isRotatedSideways ? '80%' : '100%'
                    }}
                />
            </div>

            {/* Footer with compact page label + inline reorder/fullscreen/rotate actions */}
            <div className="pm-card-footer">
                <span className="pm-page-num" title={`Page ${idx + 1}`}>P{idx + 1}</span>
                <div className="pm-footer-actions">
                    <button
                        type="button"
                        disabled={idx === 0}
                        onClick={(e) => {
                            e.stopPropagation();
                            swapPages(idx, idx - 1);
                        }}
                        onPointerDown={preventDrag}
                        onMouseDown={preventDrag}
                        onTouchStart={preventDrag}
                        className="pm-mini-action pm-shift-inline"
                        title="Move Page Back"
                        aria-label={`Move page ${idx + 1} back`}
                    >
                        <ChevronLeft size={12} />
                    </button>
                    <button
                        type="button"
                        disabled={idx === pagesLength - 1}
                        onClick={(e) => {
                            e.stopPropagation();
                            swapPages(idx, idx + 1);
                        }}
                        onPointerDown={preventDrag}
                        onMouseDown={preventDrag}
                        onTouchStart={preventDrag}
                        className="pm-mini-action pm-shift-inline"
                        title="Move Page Forward"
                        aria-label={`Move page ${idx + 1} forward`}
                    >
                        <ChevronRight size={12} />
                    </button>
                    <button
                        type="button"
                        className="pm-mini-action"
                        onClick={(e) => {
                            e.stopPropagation();
                            openFullscreen(page);
                        }}
                        onPointerDown={preventDrag}
                        onMouseDown={preventDrag}
                        onTouchStart={preventDrag}
                        title="View Fullscreen"
                        aria-label={`View page ${idx + 1} fullscreen`}
                    >
                        <Maximize2 size={11} />
                    </button>
                    <button
                        type="button"
                        className="pm-mini-action"
                        onClick={(e) => {
                            e.stopPropagation();
                            rotatePage(page.id);
                        }}
                        onPointerDown={preventDrag}
                        onMouseDown={preventDrag}
                        onTouchStart={preventDrag}
                        title="Rotate 90°"
                        aria-label={`Rotate page ${idx + 1} 90 degrees`}
                    >
                        <RotateCw size={11} />
                    </button>
                </div>
            </div>
        </div>
    );
};

const PdfMerge = () => {
    const navigate = useNavigate();
    const [files, setFiles] = useState([]);
    const [pages, setPages] = useState([]);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [loadingMeta, setLoadingMeta] = useState({ phase: 'idle', title: '', fileName: '' });
    const [loadingPages, setLoadingPages] = useState(false);
    const [pendingPageCount, setPendingPageCount] = useState(0);
    const [processing, setProcessing] = useState(false);
    const [error, setError] = useState(null);
    const [activeId, setActiveId] = useState(null);
    const [activePageId, setActivePageId] = useState(null);
    const [outputName, setOutputName] = useState('');
    const fileInputRef = useRef(null);
    const [fullscreenPage, setFullscreenPage] = useState(null);
    const [fullscreenDir, setFullscreenDir] = useState(0);
    const [fullscreenHiRes, setFullscreenHiRes] = useState({ pageId: null, url: null });
    const [fullscreenImgLoaded, setFullscreenImgLoaded] = useState(false);
    const [fullscreenFallbackOnly, setFullscreenFallbackOnly] = useState(false);
    const [fullscreenNaturalSize, setFullscreenNaturalSize] = useState({ pageId: null, width: 0, height: 0 });
    const [fullscreenStageBox, setFullscreenStageBox] = useState(() => ({
        width: typeof window !== 'undefined' ? Math.max(240, window.innerWidth - 28) : 340,
        height: typeof window !== 'undefined' ? Math.max(260, window.innerHeight - 150) : 520
    }));
    const fullscreenTouchStartX = useRef(null);
    const fullscreenBodyRef = useRef(null);
    const hiResCacheRef = useRef(new Map());
    const filesRef = useRef(files);
    filesRef.current = files;

    const openFullscreen = (targetPage) => {
        setFullscreenDir(0);
        setFullscreenImgLoaded(false);
        setFullscreenFallbackOnly(false);
        setFullscreenPage(targetPage);
    };

    const stepFullscreen = (delta) => {
        if (!fullscreenPage) return;
        const idx = pages.findIndex((p) => p.id === fullscreenPage.id);
        const nextIdx = idx + delta;
        if (idx === -1 || nextIdx < 0 || nextIdx >= pages.length) return;
        setFullscreenDir(delta >= 0 ? 1 : -1);
        setFullscreenImgLoaded(false);
        setFullscreenFallbackOnly(false);
        setFullscreenPage(pages[nextIdx]);
    };

    React.useEffect(() => {
        if (!fullscreenPage) return undefined;
        const updateStage = () => {
            const bodyEl = fullscreenBodyRef.current;
            if (bodyEl) {
                const cs = window.getComputedStyle(bodyEl);
                const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
                const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
                setFullscreenStageBox({
                    width: Math.max(200, Math.floor(bodyEl.clientWidth - padX)),
                    height: Math.max(220, Math.floor(bodyEl.clientHeight - padY))
                });
            } else {
                setFullscreenStageBox({
                    width: Math.max(240, window.innerWidth - 28),
                    height: Math.max(260, window.innerHeight - 150)
                });
            }
        };
        const raf = window.requestAnimationFrame(updateStage);
        window.addEventListener('resize', updateStage);
        let ro;
        if (typeof ResizeObserver === 'function' && fullscreenBodyRef.current) {
            ro = new ResizeObserver(updateStage);
            ro.observe(fullscreenBodyRef.current);
        }
        return () => {
            window.cancelAnimationFrame(raf);
            window.removeEventListener('resize', updateStage);
            ro?.disconnect();
        };
    }, [fullscreenPage]);
    const [mergedResult, setMergedResult] = useState(null);
    const [handoffBusyId, setHandoffBusyId] = useState(null);
    const [isDraggingOver, setIsDraggingOver] = useState(false);
    const [deletedHistory, setDeletedHistory] = useState([]);
    const uploadSessionRef = useRef(0);
    const removedFileIdsRef = useRef(new Set());
    const objectUrlsRef = useRef(new Map());
    const mergedUrlRef = useRef(null);
    const undoTimerRef = useRef(null);
    const pagesRef = useRef(pages);
    pagesRef.current = pages;

    const MAX_UNDO_HISTORY = 15;

    const clearUndoTimer = () => {
        if (undoTimerRef.current) {
            clearTimeout(undoTimerRef.current);
            undoTimerRef.current = null;
        }
    };

    const revokeOrphanEntries = (entries, livePages) => {
        if (typeof URL?.revokeObjectURL !== 'function' || !Array.isArray(entries)) return;
        for (const entry of entries) {
            const thumb = entry?.page?.thumbnail;
            if (!thumb?.startsWith('blob:')) continue;
            if (!livePages.some((p) => p.thumbnail === thumb)) {
                URL.revokeObjectURL(thumb);
                const tracked = objectUrlsRef.current.get(entry.page.fileId);
                if (tracked) {
                    objectUrlsRef.current.set(
                        entry.page.fileId,
                        tracked.filter((u) => u !== thumb)
                    );
                }
            }
        }
    };

    const revokeUrlsForIds = (fileIds) => {
        for (const id of fileIds) {
            const urls = objectUrlsRef.current.get(id);
            if (urls) {
                for (const u of urls) {
                    if (typeof URL?.revokeObjectURL === 'function') URL.revokeObjectURL(u);
                }
                objectUrlsRef.current.delete(id);
            }
        }
    };

    React.useEffect(() => {
        const urlsMap = objectUrlsRef.current;
        const hiResMap = hiResCacheRef.current;
        return () => {
            clearUndoTimer();
            for (const urls of urlsMap.values()) {
                for (const u of urls) {
                    if (typeof URL?.revokeObjectURL === 'function') URL.revokeObjectURL(u);
                }
            }
            urlsMap.clear();
            for (const cachedUrl of hiResMap.values()) {
                if (typeof URL?.revokeObjectURL === 'function' && cachedUrl?.startsWith('blob:')) {
                    URL.revokeObjectURL(cachedUrl);
                }
            }
            hiResMap.clear();
            if (mergedUrlRef.current && typeof URL?.revokeObjectURL === 'function') {
                URL.revokeObjectURL(mergedUrlRef.current);
                mergedUrlRef.current = null;
            }
        };
    }, []);

    // Render crisp high-resolution preview on demand & cache safely so transitions never revoke live URLs
    React.useEffect(() => {
        if (!fullscreenPage) return undefined;
        const targetId = fullscreenPage.id;
        const cachedHiRes = hiResCacheRef.current.get(targetId);
        if (cachedHiRes) {
            setFullscreenHiRes({ pageId: targetId, url: cachedHiRes });
            return undefined;
        }

        let cancelled = false;
        const sourceEntry = filesRef.current.find((f) => f.id === fullscreenPage.fileId);
        if (!sourceEntry) return undefined;

        (async () => {
            try {
                const buffer = await sourceEntry.file.arrayBuffer();
                if (cancelled) return;
                const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buffer) }).promise;
                const page = await pdf.getPage(fullscreenPage.originalIndex + 1);
                const hdScale = Math.max(2.1, Math.min(2.8, Math.round((window.devicePixelRatio || 1.5) * 1.35 * 100) / 100));
                const viewport = page.getViewport({ scale: hdScale });
                const canvas = document.createElement('canvas');
                canvas.width = viewport.width;
                canvas.height = viewport.height;
                const ctx = canvas.getContext('2d', { alpha: false });
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                await page.render({ canvasContext: ctx, viewport }).promise;
                page.cleanup?.();
                pdf.destroy?.();

                if (cancelled) return;
                const { url, isObjectUrl } = await canvasToThumbnailUrl(canvas);
                if (cancelled) {
                    if (isObjectUrl && typeof URL?.revokeObjectURL === 'function') URL.revokeObjectURL(url);
                    return;
                }
                if (isObjectUrl) {
                    const list = objectUrlsRef.current.get(fullscreenPage.fileId);
                    if (list) list.push(url);
                    else objectUrlsRef.current.set(fullscreenPage.fileId, [url]);
                }
                hiResCacheRef.current.set(targetId, url);
                setFullscreenHiRes({ pageId: targetId, url });
            } catch {
                // Keep lightweight thumbnail fallback if hi-res render fails
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [fullscreenPage?.id, fullscreenPage?.fileId, fullscreenPage?.originalIndex]);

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
        if (e.dataTransfer?.files?.length) {
            handleFileSelect({ target: { files: e.dataTransfer.files } });
        }
    };

    // Keyboard navigation helper for Fullscreen preview mode
    React.useEffect(() => {
        const handleKeyDown = (e) => {
            if (!fullscreenPage) return;
            const idx = pages.findIndex(p => p.id === fullscreenPage.id);
            if (idx === -1) return;

            if (e.key === 'Escape') {
                setFullscreenPage(null);
            } else if (e.key === 'ArrowLeft' && idx > 0) {
                setFullscreenDir(-1);
                setFullscreenPage(pages[idx - 1]);
            } else if (e.key === 'ArrowRight' && idx < pages.length - 1) {
                setFullscreenDir(1);
                setFullscreenPage(pages[idx + 1]);
            } else if (e.key === 'r' || e.key === 'R') {
                rotatePage(fullscreenPage.id);
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [fullscreenPage, pages]);

    // Body scroll locking side effect when full screen modal is open or dragging is active
    React.useEffect(() => {
        if (fullscreenPage || activeId || activePageId) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = '';
        }
        return () => {
            document.body.style.overflow = '';
        };
    }, [fullscreenPage, activeId, activePageId]);

    const sensors = useSensors(
        useSensor(MouseSensor, {
            activationConstraint: {
                distance: 6,
            },
        }),
        useSensor(TouchSensor, {
            activationConstraint: {
                delay: 260,
                tolerance: 8,
            },
        }),
        useSensor(KeyboardSensor, {
            coordinateGetter: sortableKeyboardCoordinates,
        })
    );

    const handleFileSelect = async (e) => {
        const selectedFiles = Array.from(e.target?.files || []);
        const validFiles = selectedFiles.filter(isPdfFile);

        if (validFiles.length < selectedFiles.length) {
            setError("Some files were skipped. Only PDF files are supported.");
        }

        const newFiles = validFiles.map((file) => ({
            id: `${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 9)}`,
            name: file.name,
            size: file.size,
            file
        }));

        if (newFiles.length === 0) return;

        const currentSession = ++uploadSessionRef.current;
        setFiles((prev) => [...prev, ...newFiles]);
        if (fileInputRef.current) fileInputRef.current.value = '';

        setLoadingPages(true);
        setUploadProgress(5);
        setPendingPageCount(newFiles.length * 2);
        setLoadingMeta({
            phase: 'parsing',
            title: 'Preparing PDF previews...',
            fileName: newFiles.length === 1 ? newFiles[0].name : `${newFiles.length} PDF files`
        });

        const sharedCanvas = document.createElement('canvas');
        const sharedCtx = sharedCanvas.getContext('2d', { alpha: false });
        const loadedDocs = [];

        try {
            // Load all PDF headers in parallel instead of sequentially
            const parsedResults = await Promise.all(
                newFiles.map(async (fileObj) => {
                    const buffer = await fileObj.file.arrayBuffer();
                    const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buffer) }).promise;
                    return { fileObj, pdf };
                })
            );

            if (uploadSessionRef.current !== currentSession) {
                parsedResults.forEach(({ pdf }) => pdf.destroy?.());
                return;
            }

            let totalPages = 0;
            for (const entry of parsedResults) {
                if (!removedFileIdsRef.current.has(entry.fileObj.id)) {
                    totalPages += entry.pdf.numPages;
                    loadedDocs.push(entry);
                } else {
                    entry.pdf.destroy?.();
                }
            }

            if (totalPages === 0) {
                setPendingPageCount(0);
                setUploadProgress(100);
                return;
            }

            setPendingPageCount(totalPages);
            let renderedCount = 0;
            const CHUNK_SIZE = 3;

            for (const { fileObj, pdf } of loadedDocs) {
                if (uploadSessionRef.current !== currentSession || removedFileIdsRef.current.has(fileObj.id)) {
                    continue;
                }

                const sessionPrefix = Math.random().toString(36).substring(2, 8);
                if (!objectUrlsRef.current.has(fileObj.id)) {
                    objectUrlsRef.current.set(fileObj.id, []);
                }

                for (let start = 1; start <= pdf.numPages; start += CHUNK_SIZE) {
                    if (uploadSessionRef.current !== currentSession || removedFileIdsRef.current.has(fileObj.id)) {
                        break;
                    }

                    const end = Math.min(pdf.numPages, start + CHUNK_SIZE - 1);
                    setLoadingMeta({
                        phase: 'rendering',
                        title: `Rendering pages ${start}–${end} of ${pdf.numPages}`,
                        fileName: fileObj.name
                    });

                    const chunkPages = [];
                    for (let pageNum = start; pageNum <= end; pageNum++) {
                        const page = await pdf.getPage(pageNum);
                        const baseVp = page.getViewport({ scale: 1 });
                        const thumbScale = computeThumbnailScale(baseVp.width, 400);
                        const viewport = page.getViewport({ scale: thumbScale });

                        sharedCanvas.width = Math.max(1, Math.round(viewport.width));
                        sharedCanvas.height = Math.max(1, Math.round(viewport.height));
                        sharedCtx.fillStyle = '#ffffff';
                        sharedCtx.fillRect(0, 0, sharedCanvas.width, sharedCanvas.height);

                        await page.render({ canvasContext: sharedCtx, viewport }).promise;
                        page.cleanup?.();

                        const { url, isObjectUrl } = await canvasToThumbnailUrl(sharedCanvas);
                        if (isObjectUrl) {
                            const urlList = objectUrlsRef.current.get(fileObj.id);
                            if (urlList) urlList.push(url);
                        }

                        chunkPages.push({
                            id: `page-${sessionPrefix}-${pageNum}`,
                            fileId: fileObj.id,
                            fileName: fileObj.name,
                            pageNumber: pageNum,
                            originalIndex: pageNum - 1,
                            thumbnail: url,
                            width: sharedCanvas.width,
                            height: sharedCanvas.height,
                            rotation: 0
                        });

                        renderedCount++;
                    }

                    if (uploadSessionRef.current === currentSession && !removedFileIdsRef.current.has(fileObj.id)) {
                        setPages((prev) => [...prev, ...chunkPages]);
                        setPendingPageCount((prev) => Math.max(0, prev - chunkPages.length));
                        setUploadProgress(Math.round((renderedCount / totalPages) * 100));
                    }

                    // Yield frame between small batches to keep scrolling & touch responsive
                    await new Promise((resolve) => setTimeout(resolve, 0));
                }
            }
        } catch (err) {
            console.error("Error during fast PDF preview extraction:", err);
            setError(`Failed to extract previews: ${err.message}`);
        } finally {
            for (const { pdf } of loadedDocs) {
                pdf.destroy?.();
            }
            if (uploadSessionRef.current === currentSession) {
                setLoadingPages(false);
                setPendingPageCount(0);
                setUploadProgress(0);
                setLoadingMeta({ phase: 'idle', title: '', fileName: '' });
            }
        }
    };

    const removeFile = (id) => {
        removedFileIdsRef.current.add(id);
        for (const p of pages) {
            if (p.fileId === id) hiResCacheRef.current.delete(p.id);
        }
        revokeUrlsForIds([id]);
        setFiles(prev => prev.filter(f => f.id !== id));
        setPages(prev => prev.filter(p => p.fileId !== id));
        setDeletedHistory(prev => prev.filter(entry => entry.page.fileId !== id));
    };

    const handleClearAll = () => {
        uploadSessionRef.current += 1;
        clearUndoTimer();
        files.forEach((f) => removedFileIdsRef.current.add(f.id));
        hiResCacheRef.current.clear();
        setFullscreenHiRes({ pageId: null, url: null });
        revokeUrlsForIds(Array.from(objectUrlsRef.current.keys()));
        if (mergedUrlRef.current && typeof URL?.revokeObjectURL === 'function') {
            URL.revokeObjectURL(mergedUrlRef.current);
            mergedUrlRef.current = null;
        }
        setDeletedHistory([]);
        setMergedResult(null);
        setLoadingPages(false);
        setPendingPageCount(0);
        setUploadProgress(0);
        setLoadingMeta({ phase: 'idle', title: '', fileName: '' });
        setFiles([]);
        setPages([]);
    };

    const handleDragStart = (e) => setActiveId(e.active.id);
    const handleDragEnd = (e) => {
        const { active, over } = e;
        if (over && active.id !== over.id) {
            const oldIndex = files.findIndex((f) => f.id === active.id);
            const newIndex = files.findIndex((f) => f.id === over.id);
            if (oldIndex !== -1 && newIndex !== -1) {
                const reorderedFiles = arrayMove(files, oldIndex, newIndex);
                setFiles(reorderedFiles);
                setPages((currentPages) => reorderPagesByFileOrder(currentPages, reorderedFiles));
            }
        }
        setActiveId(null);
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

    const swapPages = (index1, index2) => {
        if (index1 < 0 || index1 >= pages.length || index2 < 0 || index2 >= pages.length) return;
        setPages(prev => {
            const next = [...prev];
            const temp = next[index1];
            next[index1] = next[index2];
            next[index2] = temp;
            return next;
        });
    };

    const rotatePage = (pageId) => {
        setPages(prev => prev.map(p => 
            p.id === pageId ? { ...p, rotation: (p.rotation + 90) % 360 } : p
        ));
    };

    const dismissUndoHistory = React.useCallback(() => {
        clearUndoTimer();
        setDeletedHistory((prev) => {
            if (prev.length > 0) {
                revokeOrphanEntries(prev, pagesRef.current);
            }
            return [];
        });
    }, []);

    const scheduleUndoAutoDismiss = React.useCallback(() => {
        clearUndoTimer();
        undoTimerRef.current = setTimeout(() => {
            setDeletedHistory((prev) => {
                if (prev.length > 0) {
                    revokeOrphanEntries(prev, pagesRef.current);
                }
                return [];
            });
            undoTimerRef.current = null;
        }, 9000);
    }, []);

    const deletePage = (pageId) => {
        const pageIndex = pages.findIndex((p) => p.id === pageId);
        if (pageIndex === -1) return;

        const targetPage = pages[pageIndex];
        const nextPages = pages.filter((p) => p.id !== pageId);
        const hasRemainingForFile = nextPages.some((p) => p.fileId === targetPage.fileId);
        const shouldPruneFile = !loadingPages && !hasRemainingForFile;
        const fileIndex = files.findIndex((f) => f.id === targetPage.fileId);
        const fileObj = shouldPruneFile && fileIndex !== -1 ? files[fileIndex] : null;

        setPages(nextPages);

        if (fullscreenPage?.id === pageId) {
            const nextActive = nextPages[Math.min(pageIndex, nextPages.length - 1)] || null;
            setFullscreenDir(0);
            setFullscreenPage(nextActive);
        }

        if (shouldPruneFile) {
            setFiles((prev) => prev.filter((f) => f.id !== targetPage.fileId));
        }

        const historyEntry = {
            page: targetPage,
            pageIndex,
            fileObj,
            fileIndex
        };

        setDeletedHistory((prev) => {
            const nextHistory = [...prev, historyEntry];
            if (nextHistory.length > MAX_UNDO_HISTORY) {
                const evicted = nextHistory.slice(0, nextHistory.length - MAX_UNDO_HISTORY);
                revokeOrphanEntries(evicted, nextPages);
                return nextHistory.slice(nextHistory.length - MAX_UNDO_HISTORY);
            }
            return nextHistory;
        });

        scheduleUndoAutoDismiss();
    };

    const handleUndoDelete = React.useCallback(() => {
        if (deletedHistory.length === 0) return;

        const lastEntry = deletedHistory[deletedHistory.length - 1];
        const remainingHistory = deletedHistory.slice(0, -1);

        if (lastEntry.fileObj) {
            removedFileIdsRef.current.delete(lastEntry.fileObj.id);
        }

        const { pages: nextPages, files: nextFiles } = restoreDeletedPageEntry({
            pages,
            files,
            entry: lastEntry
        });

        setPages(nextPages);
        setFiles(nextFiles);
        setDeletedHistory(remainingHistory);

        if (remainingHistory.length > 0) {
            scheduleUndoAutoDismiss();
        } else {
            clearUndoTimer();
        }
    }, [deletedHistory, files, pages, scheduleUndoAutoDismiss]);

    const handleRestoreAllDeleted = React.useCallback(() => {
        if (deletedHistory.length === 0) return;

        for (const entry of deletedHistory) {
            if (entry.fileObj) {
                removedFileIdsRef.current.delete(entry.fileObj.id);
            }
        }

        const { pages: nextPages, files: nextFiles } = restoreAllDeletedEntries({
            pages,
            files,
            history: deletedHistory
        });

        setPages(nextPages);
        setFiles(nextFiles);
        clearUndoTimer();
        setDeletedHistory([]);
    }, [deletedHistory, files, pages]);

    React.useEffect(() => {
        const handleUndoShortcut = (e) => {
            if (mergedResult || deletedHistory.length === 0) return;
            const targetTag = e.target?.tagName?.toLowerCase();
            if (targetTag === 'input' || targetTag === 'textarea' || e.target?.isContentEditable) {
                return;
            }
            if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
                e.preventDefault();
                handleUndoDelete();
            }
        };
        window.addEventListener('keydown', handleUndoShortcut);
        return () => window.removeEventListener('keydown', handleUndoShortcut);
    }, [deletedHistory.length, handleUndoDelete, mergedResult]);

    const handleMerge = async () => {
        if (pages.length === 0) {
            setError("No pages remaining to merge. Please upload at least one PDF.");
            return;
        }

        setProcessing(true);
        setError(null);

        try {
            const mergedPdf = await PDFDocument.create();
            const neededFileIds = new Set(pages.map((p) => p.fileId));

            // Map fileIds to pre-loaded pdf-lib documents to avoid reading files multiple times
            const loadedPdfs = {};
            for (const f of files) {
                if (!neededFileIds.has(f.id)) continue;
                const arrayBuffer = await f.file.arrayBuffer();
                loadedPdfs[f.id] = await loadEditablePdfDoc(arrayBuffer, f.name);
            }

            for (const pageItem of pages) {
                const srcPdf = loadedPdfs[pageItem.fileId];
                if (!srcPdf) continue;

                const [copiedPage] = await mergedPdf.copyPages(srcPdf, [pageItem.originalIndex]);

                // Apply rotation transforms natively
                if (pageItem.rotation) {
                    const currentRotation = copiedPage.getRotation().angle;
                    copiedPage.setRotation(degrees((currentRotation + pageItem.rotation) % 360));
                }

                mergedPdf.addPage(copiedPage);
            }

            const pdfBytes = await mergedPdf.save();
            const finalFileName = buildMergedOutputFilename(outputName, 'merged_document');
            const blob = new Blob([pdfBytes], { type: 'application/pdf' });
            const url = URL.createObjectURL(blob);

            if (mergedUrlRef.current && typeof URL?.revokeObjectURL === 'function') {
                URL.revokeObjectURL(mergedUrlRef.current);
            }
            mergedUrlRef.current = url;

            const link = document.createElement('a');
            link.href = url;
            link.download = finalFileName;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);

            const usedFileCount = new Set(pages.map((p) => p.fileId)).size;
            setMergedResult({
                fileName: finalFileName,
                blob,
                downloadUrl: url,
                sizeBytes: pdfBytes.byteLength,
                pageCount: pages.length,
                fileCount: usedFileCount,
                previewThumb: pages[0]?.thumbnail || null
            });
        } catch (err) {
            console.error("PDF Merge Studio Failure:", err);
            setError("Failed to compile final PDF document. Ensure no source files are password protected.");
        } finally {
            setProcessing(false);
        }
    };

    const handleDownloadAgain = () => {
        if (!mergedResult?.downloadUrl) return;
        const link = document.createElement('a');
        link.href = mergedResult.downloadUrl;
        link.download = mergedResult.fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const handleSendToTool = async (tool) => {
        if (!mergedResult?.blob || handoffBusyId) return;
        setHandoffBusyId(tool.id);
        try {
            const outFile = new File([mergedResult.blob], mergedResult.fileName, {
                type: 'application/pdf',
                lastModified: Date.now()
            });
            setHandoffFiles([outFile], 'pdf-merge');
            navigate(`${tool.route}?handoff=1`);
        } catch {
            setError('Failed to open tool with merged PDF.');
        } finally {
            setHandoffBusyId(null);
        }
    };

    const chainTools = getChainTargets('pdf-merge', 1);
    const TOOL_CARD_META = {
        'pdf-viewer': { icon: Eye, desc: 'Read & annotate' },
        'pdf-compressor': { icon: Minimize2, desc: 'Reduce file size' },
        'pdf-watermark': { icon: Droplets, desc: 'Add text or stamp' },
        'pdf-protect': { icon: Lock, desc: 'Set password lock' },
        'pdf-unlock': { icon: Unlock, desc: 'Remove security' }
    };

    const activeFile = files.find(f => f.id === activeId);

    return (
        <main className="container pop-in pdf-merge-container">
            <SEO
                title="Merge PDF - Combine PDF Files Online Free"
                description="Combine multiple PDF files into one single document quickly and easily online. No file limits, safe, secure, and 100% free on Noteground."
                canonicalPath="/workspace/pdf-merge"
                structuredData={buildToolStructuredData({
                    name: 'Merge PDF - Combine PDF Files Online Free',
                    description: 'Combine multiple PDF files into one single document quickly and easily online. No file limits, safe, secure, and 100% free on Noteground.',
                    path: '/workspace/pdf-merge'
                })}
            />

            <header className="pm-header">
                <div className="pm-header-left">
                    <button
                        type="button"
                        onClick={() => (mergedResult ? setMergedResult(null) : navigate('/workspace'))}
                        className="pm-bare-back-btn"
                        aria-label={mergedResult ? 'Back to Editor' : 'Back to Workspace'}
                        title="Back"
                    >
                        <ChevronLeft size={20} strokeWidth={2.1} />
                    </button>
                    <div className="pm-header-brand">
                        <Combine size={17} strokeWidth={2} className="pm-brand-icon" />
                        <h1 className="pm-title">Merge PDF</h1>
                    </div>
                </div>

                {files.length > 0 && (
                    <button
                        type="button"
                        onClick={handleClearAll}
                        className="pm-bare-clear-btn"
                        title="Clear All"
                    >
                        <X size={14} strokeWidth={2.1} />
                        <span>{mergedResult ? 'New Merge' : 'Clear'}</span>
                    </button>
                )}
            </header>

            <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileSelect}
                multiple
                accept="application/pdf"
                style={{ display: 'none' }}
            />

            {mergedResult ? (
                <section className="pm-complete-wrap" aria-label="Merged PDF Ready">
                    <div className="pm-complete-card">
                        <div className="pm-complete-top">
                            <span className="pm-complete-badge">
                                <Check size={13} strokeWidth={2.5} />
                                <span>Download Complete</span>
                            </span>
                            <h2 className="pm-complete-heading">Your PDF is ready</h2>
                        </div>

                        <div className="pm-final-file-well">
                            <div className="pm-final-file-row">
                                <div className="pm-final-thumb">
                                    {mergedResult.previewThumb ? (
                                        <img src={mergedResult.previewThumb} alt={`${mergedResult.fileName} cover`} />
                                    ) : (
                                        <FileText size={22} color="#ef4444" />
                                    )}
                                </div>
                                <div className="pm-final-meta-col">
                                    <p className="pm-final-filename">{mergedResult.fileName}</p>
                                    <p className="pm-final-specs">
                                        {mergedResult.fileCount} {mergedResult.fileCount === 1 ? 'file' : 'files'} · {mergedResult.pageCount} {mergedResult.pageCount === 1 ? 'page' : 'pages'} · {formatBytesCompact(mergedResult.sizeBytes)}
                                    </p>
                                </div>
                            </div>
                        </div>

                        <div className="pm-complete-actions">
                            <button
                                type="button"
                                onClick={handleDownloadAgain}
                                className="pm-merge-btn pm-download-again-btn"
                            >
                                <Download size={15} />
                                <span>Download Again</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setMergedResult(null)}
                                className="pm-secondary-pill-btn"
                            >
                                <ChevronLeft size={14} />
                                <span>Edit Pages</span>
                            </button>
                        </div>
                    </div>

                    <div className="pm-other-tools-section">
                        <div className="pm-other-tools-header">
                            <h3>Other Tools</h3>
                            <button
                                type="button"
                                onClick={() => navigate('/workspace')}
                                className="pm-all-tools-link"
                            >
                                <span>All Tools</span>
                                <ArrowRight size={13} />
                            </button>
                        </div>

                        <div className="pm-other-tools-grid">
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
                                        className="pm-other-tool-card"
                                    >
                                        <span className="pm-other-tool-icon">
                                            {isBusy ? <RotateCw size={16} className="spin" /> : <ToolIcon size={16} strokeWidth={2} />}
                                        </span>
                                        <span className="pm-other-tool-text">
                                            <strong>{tool.label}</strong>
                                            <span>{meta.desc}</span>
                                        </span>
                                        <ArrowRight size={13} className="pm-other-tool-arrow" />
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </section>
            ) : files.length === 0 ? (
                <section className="pm-empty-wrap">
                    <div
                        onClick={() => fileInputRef.current?.click()}
                        onDragOver={handleDragOver}
                        onDragLeave={handleDragLeave}
                        onDrop={handleDrop}
                        className={`pm-dropzone ${isDraggingOver ? 'is-dragging' : ''}`}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                fileInputRef.current?.click();
                            }
                        }}
                    >
                        <div className="pm-hero-emblem" aria-hidden="true">
                            <div className="pm-paper-card pm-paper-back">
                                <span className="pm-mini-num">1</span>
                                <span className="pm-mini-line" />
                                <span className="pm-mini-line short" />
                            </div>
                            <div className="pm-paper-card pm-paper-front">
                                <span className="pm-mini-num">2</span>
                                <span className="pm-mini-line" />
                                <span className="pm-mini-line short" />
                            </div>
                            <div className="pm-dropzone-icon">
                                <Combine size={20} strokeWidth={2} />
                            </div>
                        </div>

                        <h2 className="pm-dropzone-title">
                            Drop PDFs here or <span>browse</span>
                        </h2>
                        <p className="pm-dropzone-sub">
                            Combine, reorder, skip, or rotate pages
                        </p>
                    </div>

                    <div className="pm-capabilities">
                        <div className="pm-cap-item">
                            <Check size={14} strokeWidth={2.2} className="pm-cap-bare-icon is-green" />
                            <div className="pm-cap-text">
                                <h3>Local Privacy</h3>
                                <p>Private client-side merge</p>
                            </div>
                        </div>

                        <div className="pm-cap-item">
                            <LayoutGrid size={14} className="pm-cap-bare-icon is-red" />
                            <div className="pm-cap-text">
                                <h3>Page Control</h3>
                                <p>Reorder &amp; rotate pages</p>
                            </div>
                        </div>

                        <div className="pm-cap-item">
                            <Upload size={14} className="pm-cap-bare-icon is-amber" />
                            <div className="pm-cap-text">
                                <h3>No Limits</h3>
                                <p>Combine PDFs freely</p>
                            </div>
                        </div>
                    </div>
                </section>
            ) : (
            <div
                className={`merge-layout-grid has-files ${isDraggingOver ? 'is-dragging-drop' : ''}`}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
            >
                <div className="merge-main">
                    {/* Compact Files Queue */}
                    <section className="queue-section">
                        <div className="pm-section-bar">
                            <div className="pm-section-title-group">
                                <h2 className="pm-section-title">Files</h2>
                                <span className="pm-count-badge">{files.length}</span>
                            </div>
                            <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                className="pm-add-pill-btn"
                            >
                                <Plus size={14} strokeWidth={2.2} />
                                <span>Add PDF</span>
                            </button>
                        </div>

                        <DndContext 
                            sensors={sensors} 
                            collisionDetection={closestCenter} 
                            onDragStart={handleDragStart} 
                            onDragEnd={handleDragEnd}
                            modifiers={[restrictToHorizontalAxis]}
                        >
                            <div className={`pm-files-well ${activeId ? 'is-sorting' : ''}`}>
                                <SortableContext items={files.map(f => f.id)} strategy={horizontalListSortingStrategy}>
                                    <div className="pm-files-track">
                                        {files.map((file, index) => (
                                            <SortableFileItem key={file.id} file={file} index={index} onRemove={removeFile} />
                                        ))}
                                    </div>
                                </SortableContext>
                            </div>
                            <DragOverlay adjustScale={false} dropAnimation={{ duration: 180, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }}>
                                {activeId && activeFile ? (
                                    <div className="pm-file-card dragging">
                                        <span className="pm-file-index">#</span>
                                        <div className="pm-file-icon"><FileText size={16} /></div>
                                        <div className="pm-file-details">
                                            <p className="pm-file-name">{activeFile.name}</p>
                                            <p className="pm-file-meta">{formatBytesCompact(activeFile.size)}</p>
                                        </div>
                                    </div>
                                ) : null}
                            </DragOverlay>
                        </DndContext>
                    </section>

                    {(pages.length > 0 || loadingPages) && (
                        <section className="preview-workspace-section">
                            {loadingPages && (
                                <div className="pm-inline-progress" role="status" aria-live="polite">
                                    <div className="pm-inline-progress-top">
                                        <div className="pm-loader-head">
                                            <span className="pm-loader-emblem" aria-hidden="true">
                                                <FileText size={14} strokeWidth={2.2} />
                                                <span className="pm-loader-scan" />
                                            </span>
                                            <div className="pm-loader-copy">
                                                <span className="pm-loader-title">
                                                    {loadingMeta.title || 'Rendering previews...'}
                                                </span>
                                                {loadingMeta.fileName && (
                                                    <span className="pm-loader-file">{loadingMeta.fileName}</span>
                                                )}
                                            </div>
                                        </div>
                                        <span className="pm-inline-progress-pct">{uploadProgress}%</span>
                                    </div>
                                    <div className="pm-inline-track">
                                        <div className="pm-inline-fill" style={{ width: `${Math.max(8, uploadProgress)}%` }} />
                                    </div>
                                </div>
                            )}

                            <div className="pm-section-bar">
                                <div className="pm-section-title-group">
                                    <h2 className="pm-section-title">Pages</h2>
                                    <span className="pm-count-badge">{pages.length}</span>
                                </div>
                                {deletedHistory.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={handleUndoDelete}
                                        className="pm-undo-inline-btn"
                                        title="Restore deleted page (Ctrl+Z)"
                                    >
                                        <RotateCcw size={12} strokeWidth={2.2} />
                                        <span>Undo</span>
                                    </button>
                                )}
                            </div>

                            <div className={`pm-preview-well ${activePageId ? 'is-sorting' : ''}`}>
                                {pages.length === 0 && loadingPages ? (
                                    <div className="pm-pages-track" aria-label="Loading PDF page previews">
                                        {Array.from({ length: Math.min(6, Math.max(3, pendingPageCount || 3)) }).map((_, idx) => (
                                            <div key={`init-skel-${idx}`} className="pm-page-card pm-page-skeleton">
                                                <div className="pm-card-header">
                                                    <span className="pm-skel-pill" />
                                                    <span className="pm-skel-box" />
                                                </div>
                                                <div className="pm-thumb-box pm-skel-body">
                                                    <div className="pm-skel-lines">
                                                        <span />
                                                        <span />
                                                        <span className="short" />
                                                    </div>
                                                </div>
                                                <div className="pm-card-footer">
                                                    <span className="pm-skel-label" />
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
                                            <div className={`pm-pages-track ${activePageId ? 'dragging-active' : ''}`}>
                                                {pages.map((page, idx) => (
                                                    <SortablePageItem 
                                                        key={page.id} 
                                                        page={page} 
                                                        idx={idx} 
                                                        files={files}
                                                        deletePage={deletePage}
                                                        swapPages={swapPages}
                                                        rotatePage={rotatePage}
                                                        openFullscreen={openFullscreen}
                                                        pagesLength={pages.length}
                                                    />
                                                ))}

                                                {loadingPages && Array.from({ length: Math.min(3, Math.max(1, pendingPageCount)) }).map((_, idx) => (
                                                    <div key={`tail-skel-${idx}`} className="pm-page-card pm-page-skeleton">
                                                        <div className="pm-card-header">
                                                            <span className="pm-skel-pill" />
                                                            <span className="pm-skel-box" />
                                                        </div>
                                                        <div className="pm-thumb-box pm-skel-body">
                                                            <div className="pm-skel-lines">
                                                                <span />
                                                                <span />
                                                                <span className="short" />
                                                            </div>
                                                        </div>
                                                        <div className="pm-card-footer">
                                                            <span className="pm-skel-label" />
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </SortableContext>
                                        <DragOverlay adjustScale={false} dropAnimation={{ duration: 180, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }}>
                                            {activePageId ? (() => {
                                                const draggedPage = pages.find(p => p.id === activePageId);
                                                if (!draggedPage) return null;
                                                return (
                                                    <div style={{ pointerEvents: 'none' }}>
                                                        <div className="pm-page-card dragging" style={{ width: '124px', opacity: 0.92 }}>
                                                            <div className="pm-card-header">
                                                                <div className="pm-page-drag-handle">
                                                                    <GripVertical size={12} style={{ color: '#94a3b8' }} />
                                                                    <span className="pm-source-badge">
                                                                        File {files.findIndex(f => f.id === draggedPage.fileId) + 1}
                                                                    </span>
                                                                </div>
                                                            </div>
                                                            <div className="pm-thumb-box">
                                                                <img 
                                                                    src={draggedPage.thumbnail} 
                                                                    alt="" 
                                                                    style={{ 
                                                                        transform: `rotate(${draggedPage.rotation}deg)`,
                                                                        width: '100%',
                                                                        height: '100%',
                                                                        objectFit: 'contain'
                                                                    }} 
                                                                />
                                                            </div>
                                                            <div className="pm-card-footer">
                                                                <span className="pm-page-num">Page {pages.findIndex(p => p.id === draggedPage.id) + 1}</span>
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
                    )}
                </div>

                {files.length > 0 && (
                    <aside className="merge-sidebar">
                        <div className="pm-summary-card">
                            <h4 className="pm-summary-title">Export</h4>
                            <div className="pm-summary-grid">
                                <div className="pm-summary-stat">
                                    <span>Files</span>
                                    <strong>{files.length}</strong>
                                </div>
                                <div className="pm-summary-stat">
                                    <span>Pages</span>
                                    <strong>{pages.length}</strong>
                                </div>
                                <div className="pm-summary-stat">
                                    <span>Size</span>
                                    <strong>{formatBytesCompact(files.reduce((acc, f) => acc + f.size, 0))}</strong>
                                </div>
                            </div>

                            <div className="pm-filename-group">
                                <label className="pm-field-label" htmlFor="pm-output-name">File name</label>
                                <div className="pm-filename-row">
                                    <input
                                        id="pm-output-name"
                                        type="text"
                                        value={outputName}
                                        onChange={(e) => setOutputName(e.target.value)}
                                        placeholder="merged_document"
                                        className="pm-filename-input"
                                    />
                                    <span className="pm-ext-badge">.pdf</span>
                                </div>
                            </div>

                            <button
                                className={`pm-merge-btn ${processing ? 'is-processing' : ''}`}
                                onClick={handleMerge}
                                disabled={processing || loadingPages || pages.length === 0}
                            >
                                {processing ? (
                                    <>
                                        <RotateCw className="spin" size={15} />
                                        <span>Merging PDF...</span>
                                    </>
                                ) : (
                                    <><Combine size={15} /> Merge PDFs</>
                                )}
                            </button>
                        </div>
                    </aside>
                )}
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

            {!mergedResult && deletedHistory.length > 0 && createPortal(
                <div className="pm-undo-dock" role="status" aria-live="polite">
                    <div className="pm-undo-dock-info">
                        <span className="pm-undo-dock-icon">
                            <RotateCcw size={13} strokeWidth={2.2} />
                        </span>
                        <span className="pm-undo-dock-text">
                            {deletedHistory.length === 1
                                ? `Removed Page ${deletedHistory[0].page.pageNumber}`
                                : `${deletedHistory.length} pages deleted`}
                        </span>
                    </div>
                    <div className="pm-undo-dock-actions">
                        <button
                            type="button"
                            onClick={handleUndoDelete}
                            className="pm-undo-dock-btn primary"
                        >
                            Undo
                        </button>
                        {deletedHistory.length > 1 && (
                            <button
                                type="button"
                                onClick={handleRestoreAllDeleted}
                                className="pm-undo-dock-btn subtle"
                            >
                                Restore all
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={dismissUndoHistory}
                            className="pm-undo-dock-close"
                            aria-label="Dismiss undo notice"
                            title="Dismiss"
                        >
                            <X size={13} />
                        </button>
                    </div>
                </div>,
                document.body
            )}

            {createPortal(
                <AnimatePresence>
                    {fullscreenPage && (() => {
                        const fullscreenIdx = pages.findIndex(p => p.id === fullscreenPage.id);
                        const activePage = pages[fullscreenIdx] || fullscreenPage;
                        const hasPrev = fullscreenIdx > 0;
                        const hasNext = fullscreenIdx >= 0 && fullscreenIdx < pages.length - 1;
                        return (
                            <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                                className="fullscreen-modal-overlay"
                                onClick={() => setFullscreenPage(null)}
                            >
                                {/* Top Floating Glass Toolbar */}
                                <motion.header
                                    initial={{ opacity: 0, y: -12 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -12 }}
                                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                                    className="fullscreen-modal-header"
                                    onClick={(e) => e.stopPropagation()}
                                >
                                    <div className="fullscreen-header-meta">
                                        <span className="modal-page-pill">
                                            Page {Math.max(1, fullscreenIdx + 1)} <span style={{ opacity: 0.65 }}>/ {pages.length}</span>
                                        </span>
                                        <span className="modal-subtitle" title={activePage.fileName}>
                                            {activePage.fileName}
                                        </span>
                                    </div>

                                    <div className="fullscreen-header-actions">
                                        <button
                                            type="button"
                                            className="modal-action-btn"
                                            onClick={() => rotatePage(activePage.id)}
                                            title="Rotate 90° (R)"
                                            aria-label="Rotate page 90 degrees"
                                        >
                                            <RotateCw size={14} />
                                            <span className="modal-action-label">Rotate</span>
                                        </button>
                                        <button
                                            type="button"
                                            className="modal-action-btn is-danger"
                                            onClick={() => deletePage(activePage.id)}
                                            title="Remove Page"
                                            aria-label="Remove page"
                                        >
                                            <Trash2 size={14} />
                                            <span className="modal-action-label">Remove</span>
                                        </button>
                                        <button
                                            type="button"
                                            className="fullscreen-modal-close-btn"
                                            onClick={() => setFullscreenPage(null)}
                                            title="Close Preview (Esc)"
                                            aria-label="Close Preview"
                                        >
                                            <X size={17} strokeWidth={2.4} />
                                        </button>
                                    </div>
                                </motion.header>

                                {/* Center Document Stage (Supports Click Arrows, Keyboard, and Touch Swipe) */}
                                <div
                                    ref={fullscreenBodyRef}
                                    className="fullscreen-modal-body"
                                    onClick={(e) => e.stopPropagation()}
                                    onTouchStart={(e) => {
                                        fullscreenTouchStartX.current = e.touches[0]?.clientX ?? null;
                                    }}
                                    onTouchEnd={(e) => {
                                        if (fullscreenTouchStartX.current === null) return;
                                        const endX = e.changedTouches[0]?.clientX ?? fullscreenTouchStartX.current;
                                        const deltaX = endX - fullscreenTouchStartX.current;
                                        fullscreenTouchStartX.current = null;
                                        if (Math.abs(deltaX) > 48) {
                                            if (deltaX < 0 && hasNext) stepFullscreen(1);
                                            else if (deltaX > 0 && hasPrev) stepFullscreen(-1);
                                        }
                                    }}
                                >
                                    {hasPrev && (
                                        <button
                                            type="button"
                                            className="modal-nav-btn prev"
                                            onClick={() => stepFullscreen(-1)}
                                            aria-label="Previous page"
                                        >
                                            <ChevronLeft size={22} strokeWidth={2.3} />
                                        </button>
                                    )}

                                    <AnimatePresence mode="wait" custom={fullscreenDir}>
                                        {(() => {
                                            const cachedHi = hiResCacheRef.current.get(activePage.id);
                                            const hiUrl = !fullscreenFallbackOnly
                                                ? (cachedHi || (fullscreenHiRes.pageId === activePage.id ? fullscreenHiRes.url : null))
                                                : null;
                                            const displaySrc = hiUrl || activePage.thumbnail;
                                            const natW = fullscreenNaturalSize.pageId === activePage.id && fullscreenNaturalSize.width > 0
                                                ? fullscreenNaturalSize.width
                                                : (activePage.width || 595);
                                            const natH = fullscreenNaturalSize.pageId === activePage.id && fullscreenNaturalSize.height > 0
                                                ? fullscreenNaturalSize.height
                                                : (activePage.height || 842);
                                            const stageSize = computeRotatedStageSize(
                                                natW,
                                                natH,
                                                activePage.rotation,
                                                fullscreenStageBox.width,
                                                fullscreenStageBox.height,
                                                12
                                            );
                                            return (
                                                <motion.div
                                                    key={activePage.id}
                                                    custom={fullscreenDir}
                                                    initial={{ opacity: 0, x: fullscreenDir * 44, scale: 0.965 }}
                                                    animate={{ opacity: 1, x: 0, scale: 1 }}
                                                    exit={{ opacity: 0, x: fullscreenDir * -44, scale: 0.965 }}
                                                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                                                    className="modal-preview-frame"
                                                    style={{
                                                        width: `${stageSize.frameWidth}px`,
                                                        height: `${stageSize.frameHeight}px`
                                                    }}
                                                >
                                                    {(!displaySrc || !fullscreenImgLoaded) && (
                                                        <div className="pm-fullscreen-loader" aria-label="Loading page preview">
                                                            <div className="pm-fullscreen-loader-scan" />
                                                            <div className="pm-fullscreen-loader-bar is-title" />
                                                            <div className="pm-fullscreen-loader-bar" />
                                                            <div className="pm-fullscreen-loader-bar is-mid" />
                                                            <div className="pm-fullscreen-loader-bar" />
                                                            <div className="pm-fullscreen-loader-bar is-short" />
                                                        </div>
                                                    )}
                                                    {displaySrc && (
                                                        <img
                                                            ref={(el) => {
                                                                if (el && el.complete && el.naturalWidth > 0) {
                                                                    if (!fullscreenImgLoaded) setFullscreenImgLoaded(true);
                                                                    if (fullscreenNaturalSize.pageId !== activePage.id || fullscreenNaturalSize.width !== el.naturalWidth) {
                                                                        setFullscreenNaturalSize({ pageId: activePage.id, width: el.naturalWidth, height: el.naturalHeight });
                                                                    }
                                                                }
                                                            }}
                                                            src={displaySrc}
                                                            alt={`Page ${activePage.pageNumber}`}
                                                            onLoad={(e) => {
                                                                const imgEl = e.currentTarget;
                                                                setFullscreenImgLoaded(true);
                                                                if (imgEl.naturalWidth > 0 && imgEl.naturalHeight > 0) {
                                                                    setFullscreenNaturalSize({
                                                                        pageId: activePage.id,
                                                                        width: imgEl.naturalWidth,
                                                                        height: imgEl.naturalHeight
                                                                    });
                                                                }
                                                            }}
                                                            onError={() => {
                                                                if (hiUrl && activePage.thumbnail) {
                                                                    hiResCacheRef.current.delete(activePage.id);
                                                                    setFullscreenFallbackOnly(true);
                                                                } else {
                                                                    setFullscreenImgLoaded(false);
                                                                }
                                                            }}
                                                            style={{
                                                                width: `${stageSize.imgWidth}px`,
                                                                height: `${stageSize.imgHeight}px`,
                                                                maxWidth: 'none',
                                                                maxHeight: 'none',
                                                                flexShrink: 0,
                                                                transform: `rotate(${activePage.rotation}deg)`,
                                                                transition: 'transform 0.26s cubic-bezier(0.22, 1, 0.36, 1), width 0.26s cubic-bezier(0.22, 1, 0.36, 1), height 0.26s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease',
                                                                opacity: fullscreenImgLoaded ? 1 : 0,
                                                                position: fullscreenImgLoaded ? 'relative' : 'absolute'
                                                            }}
                                                        />
                                                    )}
                                                </motion.div>
                                            );
                                        })()}
                                    </AnimatePresence>

                                    {hasNext && (
                                        <button
                                            type="button"
                                            className="modal-nav-btn next"
                                            onClick={() => stepFullscreen(1)}
                                            aria-label="Next page"
                                        >
                                            <ChevronRight size={22} strokeWidth={2.3} />
                                        </button>
                                    )}
                                </div>

                                {/* Bottom Bar: Desktop Key Hints + Mobile Prev/Next Dock */}
                                <motion.footer
                                    initial={{ opacity: 0, y: 12 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: 12 }}
                                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                                    className="fullscreen-modal-footer"
                                    onClick={(e) => e.stopPropagation()}
                                >
                                    <span className="fullscreen-desktop-hint">
                                        Use Left / Right arrows to browse · R to rotate · Esc to close
                                    </span>
                                    <div className="fullscreen-mobile-dock">
                                        <button
                                            type="button"
                                            className="fullscreen-mobile-nav-btn"
                                            disabled={!hasPrev}
                                            onClick={() => stepFullscreen(-1)}
                                            aria-label="Previous page"
                                        >
                                            <ChevronLeft size={16} />
                                            <span>Prev</span>
                                        </button>
                                        <span className="fullscreen-mobile-counter">
                                            {Math.max(1, fullscreenIdx + 1)} / {pages.length}
                                        </span>
                                        <button
                                            type="button"
                                            className="fullscreen-mobile-nav-btn"
                                            disabled={!hasNext}
                                            onClick={() => stepFullscreen(1)}
                                            aria-label="Next page"
                                        >
                                            <span>Next</span>
                                            <ChevronRight size={16} />
                                        </button>
                                    </div>
                                </motion.footer>
                            </motion.div>
                        );
                    })()}
                </AnimatePresence>,
                document.body
            )}

            <style>{`
                /* Fullscreen Preview Modal Styles */
                .fullscreen-modal-overlay {
                    position: fixed;
                    inset: 0;
                    height: 100vh;
                    height: 100dvh;
                    width: 100vw;
                    background: radial-gradient(circle at 50% 42%, rgba(251, 113, 133, 0.1) 0%, rgba(15, 23, 42, 0.96) 52%, #060913 100%);
                    z-index: 100000;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: space-between;
                    backdrop-filter: blur(18px);
                    -webkit-backdrop-filter: blur(18px);
                    padding: 0.85rem 1.25rem;
                    box-sizing: border-box;
                    overflow: hidden;
                }

                .fullscreen-modal-header {
                    width: 100%;
                    max-width: 1100px;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.75rem;
                    padding: 0.5rem 0.75rem;
                    border-radius: 16px;
                    background: rgba(15, 23, 42, 0.72);
                    border: 1px solid rgba(255, 255, 255, 0.12);
                    box-shadow: 0 12px 28px -10px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.08);
                    flex-shrink: 0;
                    z-index: 60;
                }
                .fullscreen-header-meta {
                    display: flex;
                    align-items: center;
                    gap: 0.65rem;
                    min-width: 0;
                    flex: 1;
                }
                .modal-page-pill {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.25rem;
                    padding: 0.26rem 0.65rem;
                    border-radius: 999px;
                    background: linear-gradient(135deg, rgba(248, 113, 113, 0.24) 0%, rgba(239, 68, 68, 0.28) 100%);
                    border: 1px solid rgba(251, 113, 133, 0.35);
                    color: #fecdd3;
                    font-size: 0.74rem;
                    font-weight: 650;
                    white-space: nowrap;
                    font-variant-numeric: tabular-nums;
                }
                .modal-subtitle {
                    font-size: 0.8rem;
                    font-weight: 500;
                    color: #e2e8f0;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    min-width: 0;
                }
                .fullscreen-header-actions {
                    display: flex;
                    align-items: center;
                    gap: 0.45rem;
                    flex-shrink: 0;
                }
                .modal-action-btn {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.35rem;
                    padding: 0.4rem 0.72rem;
                    border-radius: 999px;
                    background: rgba(255, 255, 255, 0.08);
                    border: 1px solid rgba(255, 255, 255, 0.14);
                    color: #f8fafc;
                    font-size: 0.72rem;
                    font-weight: 600;
                    cursor: pointer;
                    touch-action: manipulation;
                    transition: background 0.16s ease, border-color 0.16s ease, transform 0.16s ease;
                }
                .modal-action-btn:hover {
                    background: rgba(255, 255, 255, 0.16);
                    border-color: rgba(255, 255, 255, 0.28);
                    transform: translateY(-1px);
                }
                .modal-action-btn.is-danger:hover {
                    background: rgba(239, 68, 68, 0.28);
                    border-color: rgba(248, 113, 113, 0.5);
                    color: #fecdd3;
                }

                .fullscreen-modal-close-btn {
                    background: rgba(255, 255, 255, 0.1);
                    border: 1px solid rgba(255, 255, 255, 0.16);
                    color: #ffffff;
                    width: 34px;
                    height: 34px;
                    border-radius: 50%;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    touch-action: manipulation;
                    transition: background 0.18s ease, border-color 0.18s ease, transform 0.18s ease;
                }
                .fullscreen-modal-close-btn:hover {
                    background: linear-gradient(135deg, #fb7185 0%, #ef4444 100%);
                    border-color: transparent;
                    transform: scale(1.06);
                }

                .fullscreen-modal-body {
                    flex: 1;
                    width: 100%;
                    max-width: 1100px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    position: relative;
                    padding: 0.75rem 3.5rem;
                    overflow: hidden;
                    box-sizing: border-box;
                }
                .modal-nav-btn {
                    position: absolute;
                    top: 50%;
                    transform: translateY(-50%);
                    width: 44px;
                    height: 44px;
                    background: rgba(15, 23, 42, 0.72);
                    border: 1px solid rgba(255, 255, 255, 0.16);
                    color: #f8fafc;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    touch-action: manipulation;
                    transition: background 0.18s ease, border-color 0.18s ease, transform 0.18s ease, box-shadow 0.18s ease;
                    z-index: 50;
                    border-radius: 50%;
                    box-shadow: 0 8px 22px rgba(0, 0, 0, 0.42);
                }
                .modal-nav-btn:hover {
                    background: linear-gradient(135deg, #fb7185 0%, #ef4444 100%);
                    border-color: transparent;
                    transform: translateY(-50%) scale(1.08);
                    box-shadow: 0 10px 26px -4px rgba(239, 68, 68, 0.5);
                }
                .modal-nav-btn.prev {
                    left: 0.4rem;
                }
                .modal-nav-btn.next {
                    right: 0.4rem;
                }

                .modal-preview-frame {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    position: relative;
                    background: #ffffff;
                    padding: 4px;
                    border: 1px solid rgba(255, 255, 255, 0.16);
                    box-shadow: 0 28px 60px -16px rgba(0, 0, 0, 0.72);
                    box-sizing: content-box;
                    overflow: hidden;
                    flex-shrink: 0;
                    transition: width 0.26s cubic-bezier(0.22, 1, 0.36, 1), height 0.26s cubic-bezier(0.22, 1, 0.36, 1);
                }
                .modal-preview-frame img {
                    object-fit: contain;
                    display: block;
                }
                .pm-fullscreen-loader {
                    width: 100%;
                    height: 100%;
                    background: linear-gradient(180deg, #ffffff 0%, #fff7f8 100%);
                    padding: 1.5rem 1.35rem;
                    display: flex;
                    flex-direction: column;
                    gap: 0.75rem;
                    position: relative;
                    overflow: hidden;
                    box-sizing: border-box;
                }
                .pm-fullscreen-loader-scan {
                    position: absolute;
                    left: 0;
                    right: 0;
                    height: 3px;
                    background: linear-gradient(90deg, transparent 0%, #fb7185 35%, #ef4444 50%, #fb7185 65%, transparent 100%);
                    box-shadow: 0 0 12px rgba(239, 68, 68, 0.45);
                    animation: pmScanBeam 1.5s ease-in-out infinite;
                }
                .pm-fullscreen-loader-bar {
                    height: 10px;
                    width: 100%;
                    border-radius: 999px;
                    background: linear-gradient(90deg, #f1f5f9 25%, #ffe4e6 50%, #f1f5f9 75%);
                    background-size: 200% 100%;
                    animation: pmShimmerSlide 1.3s infinite linear;
                }
                .pm-fullscreen-loader-bar.is-title {
                    height: 16px;
                    width: 58%;
                    margin-bottom: 0.35rem;
                }
                .pm-fullscreen-loader-bar.is-mid {
                    width: 82%;
                }
                .pm-fullscreen-loader-bar.is-short {
                    width: 44%;
                    margin-top: auto;
                }

                .fullscreen-modal-footer {
                    flex-shrink: 0;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    width: 100%;
                    margin-top: 0.25rem;
                }
                .fullscreen-desktop-hint {
                    font-size: 0.68rem;
                    color: #94a3b8;
                    font-weight: 600;
                    letter-spacing: 0.04em;
                    padding: 0.32rem 0.85rem;
                    border-radius: 999px;
                    background: rgba(15, 23, 42, 0.65);
                    border: 1px solid rgba(255, 255, 255, 0.09);
                }
                .fullscreen-mobile-dock {
                    display: none;
                }

                @media (max-width: 768px) {
                    .fullscreen-modal-overlay {
                        padding: calc(0.55rem + env(safe-area-inset-top)) 0.65rem calc(0.65rem + env(safe-area-inset-bottom));
                    }
                    .fullscreen-modal-header {
                        padding: 0.42rem 0.55rem;
                        border-radius: 14px;
                    }
                    .modal-action-label {
                        display: none;
                    }
                    .modal-action-btn {
                        padding: 0.42rem;
                    }
                    .fullscreen-modal-close-btn {
                        width: 32px;
                        height: 32px;
                    }
                    .fullscreen-modal-body {
                        padding: 0.5rem 0;
                    }
                    .modal-nav-btn {
                        display: none;
                    }
                    .modal-preview-frame {
                        padding: 3px;
                    }
                    .fullscreen-desktop-hint {
                        display: none;
                    }
                    .fullscreen-mobile-dock {
                        display: inline-flex;
                        align-items: center;
                        gap: 0.65rem;
                        padding: 0.32rem 0.42rem;
                        border-radius: 999px;
                        background: rgba(15, 23, 42, 0.85);
                        border: 1px solid rgba(255, 255, 255, 0.14);
                        box-shadow: 0 10px 24px rgba(0, 0, 0, 0.45);
                    }
                    .fullscreen-mobile-nav-btn {
                        display: inline-flex;
                        align-items: center;
                        gap: 0.25rem;
                        padding: 0.36rem 0.72rem;
                        border-radius: 999px;
                        border: none;
                        background: rgba(255, 255, 255, 0.12);
                        color: #ffffff;
                        font-size: 0.74rem;
                        font-weight: 600;
                        cursor: pointer;
                    }
                    .fullscreen-mobile-nav-btn:disabled {
                        opacity: 0.35;
                        cursor: default;
                    }
                    .fullscreen-mobile-counter {
                        font-size: 0.75rem;
                        font-weight: 650;
                        color: #f8fafc;
                        min-width: 52px;
                        text-align: center;
                        font-variant-numeric: tabular-nums;
                    }
                }

                /* Thumbnail Hover Preview Button Styles */
                .thumbnail-container {
                    position: relative;
                }


                .pm-mini-action {
                    background: none;
                    border: none;
                    color: #64748b;
                    cursor: pointer;
                    padding: 3px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    transition: transform 0.2s, color 0.2s;
                }
                .pm-mini-action:hover {
                    color: #ef4444;
                    transform: scale(1.1);
                }

                .pm-preview-well {
                    background: linear-gradient(135deg, rgb(254, 245, 245) 0%, rgb(252, 231, 231) 52%, rgb(254, 242, 242) 100%);
                    padding: 0.9rem;
                    border: 1.5px solid rgba(239, 68, 68, 0.16);
                    border-radius: 20px;
                    box-shadow: inset 0 4px 10px rgba(239, 68, 68, 0.08), inset 0 -4px 10px rgba(255, 255, 255, 0.88);
                    overflow-x: auto;
                    overflow-y: hidden;
                    -webkit-overflow-scrolling: touch;
                    scroll-snap-type: x proximity;
                    scrollbar-width: thin;
                    scrollbar-color: rgba(239, 68, 68, 0.25) transparent;
                    box-sizing: border-box;
                }
                .pm-preview-well.is-sorting {
                    scroll-snap-type: none;
                    touch-action: none;
                    overflow-x: hidden;
                }
                .pm-preview-well::-webkit-scrollbar {
                    height: 6px;
                }
                .pm-preview-well::-webkit-scrollbar-track {
                    background: rgba(255, 255, 255, 0.55);
                    border-radius: 999px;
                }
                .pm-preview-well::-webkit-scrollbar-thumb {
                    background: rgba(239, 68, 68, 0.25);
                    border-radius: 999px;
                }
                .pm-preview-well::-webkit-scrollbar-thumb:hover {
                    background: #ef4444;
                }

                .pm-inline-progress {
                    background: linear-gradient(135deg, #ffffff 0%, rgb(254, 245, 245) 55%, rgb(253, 236, 236) 100%);
                    border: 1px solid rgba(239, 68, 68, 0.18);
                    border-radius: 16px;
                    padding: 0.72rem 0.92rem;
                    margin-bottom: 0.85rem;
                    box-shadow: 0 10px 22px -12px rgba(239, 68, 68, 0.22), inset 0 1px 0 #ffffff;
                    animation: pmPageEnter 0.24s cubic-bezier(0.22, 1, 0.36, 1);
                }
                .pm-inline-progress-top {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.75rem;
                    margin-bottom: 0.55rem;
                }
                .pm-loader-head {
                    display: flex;
                    align-items: center;
                    gap: 0.62rem;
                    min-width: 0;
                    flex: 1;
                }
                .pm-loader-emblem {
                    position: relative;
                    width: 30px;
                    height: 30px;
                    border-radius: 9px;
                    background: rgba(239, 68, 68, 0.1);
                    border: 1px solid rgba(239, 68, 68, 0.18);
                    color: #ef4444;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    flex-shrink: 0;
                    overflow: hidden;
                    animation: pmPulseRing 1.9s ease-in-out infinite;
                }
                .pm-loader-scan {
                    position: absolute;
                    left: 2px;
                    right: 2px;
                    height: 2px;
                    border-radius: 999px;
                    background: linear-gradient(90deg, transparent 0%, #ef4444 50%, transparent 100%);
                    box-shadow: 0 0 6px rgba(239, 68, 68, 0.6);
                    animation: pmScanBeam 1.25s ease-in-out infinite;
                }
                .pm-loader-copy {
                    display: flex;
                    flex-direction: column;
                    min-width: 0;
                    gap: 0.06rem;
                }
                .pm-loader-title {
                    font-size: 0.76rem;
                    font-weight: 550;
                    color: #0f172a;
                    line-height: 1.25;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }
                .pm-loader-file {
                    font-size: 0.67rem;
                    font-weight: 450;
                    color: #64748b;
                    line-height: 1.2;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }
                .pm-inline-progress-pct {
                    font-size: 0.72rem;
                    font-weight: 600;
                    font-variant-numeric: tabular-nums;
                    color: #ef4444;
                    background: rgba(255, 255, 255, 0.9);
                    border: 1px solid rgba(239, 68, 68, 0.16);
                    padding: 0.18rem 0.52rem;
                    border-radius: 999px;
                    box-shadow: inset 0 1px 0 #ffffff;
                    flex-shrink: 0;
                }
                .pm-inline-track {
                    width: 100%;
                    height: 7px;
                    border-radius: 999px;
                    background: rgba(239, 68, 68, 0.1);
                    box-shadow: inset 0 1px 2px rgba(239, 68, 68, 0.12);
                    overflow: hidden;
                    position: relative;
                }
                .pm-inline-fill {
                    height: 100%;
                    border-radius: 999px;
                    background: linear-gradient(90deg, #fda4af 0%, #f87171 45%, #ef4444 100%);
                    transition: width 0.24s cubic-bezier(0.22, 1, 0.36, 1);
                    position: relative;
                    overflow: hidden;
                }
                .pm-inline-fill::after {
                    content: '';
                    position: absolute;
                    inset: 0;
                    background: linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.65) 50%, transparent 100%);
                    transform: translateX(-100%);
                    animation: pmProgressFlow 1.2s ease-in-out infinite;
                }
                @keyframes pmScanBeam {
                    0%, 100% { top: 4px; opacity: 0.35; }
                    50% { top: calc(100% - 6px); opacity: 1; }
                }
                @keyframes pmPulseRing {
                    0%, 100% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.22); }
                    50% { box-shadow: 0 0 0 5px rgba(239, 68, 68, 0); }
                }
                @keyframes pmProgressFlow {
                    0% { transform: translateX(-100%); }
                    100% { transform: translateX(180%); }
                }

                /* Single-Row Horizontal Page Strip */
                .pm-pages-track {
                    display: flex;
                    flex-direction: row;
                    flex-wrap: nowrap;
                    gap: 0.75rem;
                    width: max-content;
                    min-width: 100%;
                    align-items: stretch;
                    touch-action: pan-x;
                }

                @keyframes pmPageEnter {
                    0% {
                        opacity: 0;
                        transform: translateY(10px) scale(0.96);
                    }
                    100% {
                        opacity: 1;
                        transform: translateY(0) scale(1);
                    }
                }

                @keyframes pmShimmerSlide {
                    0% { background-position: -200% 0; }
                    100% { background-position: 200% 0; }
                }

                .pm-page-card {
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
                    touch-action: pan-x pan-y;
                    user-select: none;
                    -webkit-user-select: none;
                    -webkit-touch-callout: none;
                    animation: pmPageEnter 0.28s cubic-bezier(0.22, 1, 0.36, 1);
                }
                .pm-page-card:hover {
                    box-shadow: 0 10px 22px -10px rgba(239, 68, 68, 0.18);
                    border-color: rgba(239, 68, 68, 0.3);
                }
                .pm-page-card.dragging {
                    box-shadow: 0 16px 32px -8px rgba(239, 68, 68, 0.24);
                    border-color: #f87171;
                    opacity: 0.96;
                    cursor: grabbing;
                }

                .pm-page-skeleton {
                    cursor: default;
                    pointer-events: none;
                }
                .pm-skel-pill {
                    width: 34px;
                    height: 12px;
                    border-radius: 999px;
                    background: linear-gradient(90deg, rgba(239, 68, 68, 0.08) 25%, rgba(239, 68, 68, 0.16) 50%, rgba(239, 68, 68, 0.08) 75%);
                    background-size: 200% 100%;
                    animation: pmShimmerSlide 1.3s infinite linear;
                }
                .pm-skel-box {
                    width: 14px;
                    height: 14px;
                    border-radius: 5px;
                    background: #e2e8f0;
                }
                .pm-skel-body {
                    background: linear-gradient(90deg, #f8fafc 25%, #fff5f5 50%, #f8fafc 75%);
                    background-size: 200% 100%;
                    animation: pmShimmerSlide 1.35s infinite linear;
                }
                .pm-skel-lines {
                    width: 68%;
                    display: flex;
                    flex-direction: column;
                    gap: 6px;
                }
                .pm-skel-lines span {
                    display: block;
                    height: 5px;
                    border-radius: 999px;
                    background: rgba(148, 163, 184, 0.25);
                }
                .pm-skel-lines span.short { width: 58%; }
                .pm-skel-label {
                    width: 40px;
                    height: 9px;
                    border-radius: 999px;
                    background: #e2e8f0;
                }

                .pm-mini-action:disabled {
                    opacity: 0.28;
                    cursor: default;
                    pointer-events: none;
                }
                .pm-footer-actions {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.22rem;
                }

                .pm-card-header {
                    padding: 0.36rem 0.48rem;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    background: #ffffff;
                    border-bottom: 1px solid rgba(15, 23, 42, 0.06);
                    z-index: 10;
                }
                .pm-page-drag-handle {
                    display: flex;
                    align-items: center;
                    gap: 3px;
                    flex: 1;
                    min-width: 0;
                    border: none;
                    background: transparent;
                    padding: 2px 4px 2px 0;
                    cursor: grab;
                    touch-action: none;
                }
                .pm-page-drag-handle:active {
                    cursor: grabbing;
                }
                .pm-source-badge {
                    background: rgba(239, 68, 68, 0.1);
                    color: #ef4444;
                    font-size: 0.58rem;
                    font-weight: 550;
                    padding: 1.5px 6px;
                    max-width: 65px;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    white-space: nowrap;
                    border-radius: 999px;
                }
                .pm-page-delete-btn {
                    width: 20px;
                    height: 20px;
                    border-radius: 6px;
                    border: 1px solid rgba(239, 68, 68, 0.16);
                    background: rgba(254, 242, 242, 0.92);
                    color: #ef4444;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    padding: 0;
                    cursor: pointer;
                    transition: background 0.16s ease, color 0.16s ease, border-color 0.16s ease, transform 0.16s ease;
                }
                .pm-page-delete-btn:hover {
                    background: linear-gradient(135deg, #f87171 0%, #ef4444 100%);
                    border-color: transparent;
                    color: #ffffff;
                    transform: scale(1.06);
                }
                .pm-thumb-box {
                    flex: 1;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    background: #f8fafc;
                    padding: 0.25rem;
                    aspect-ratio: 1 / 1.25;
                    position: relative;
                    overflow: hidden;
                    cursor: zoom-in;
                    touch-action: pan-x pan-y;
                }
                .pm-thumb-box img {
                    max-width: 100%;
                    max-height: 100%;
                    box-shadow: 0 3px 10px rgba(15, 23, 42, 0.08);
                    display: block;
                    transition: transform 0.2s ease, opacity 0.2s ease;
                }
                .pm-card-footer {
                    padding: 0.36rem 0.48rem;
                    background: #ffffff;
                    border-top: 1px solid rgba(15, 23, 42, 0.06);
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                }
                .pm-page-num {
                    font-size: 0.64rem;
                    font-weight: 500;
                    color: #64748b;
                }

                .pdf-merge-container {
                    --pm-depth-inset-lg: inset 0 4px 10px rgba(239, 68, 68, 0.09), inset 0 -4px 10px rgba(255, 255, 255, 0.85);
                    --pm-depth-raised: 0 6px 16px -6px rgba(239, 68, 68, 0.2), inset 0 1px 0 rgba(255, 255, 255, 0.95);
                    --pm-depth-raised-sm: 0 3px 8px -3px rgba(15, 23, 42, 0.1), inset 0 1px 0 rgba(255, 255, 255, 0.95);
                    min-height: 100vh;
                    min-height: 100svh;
                    display: flex;
                    flex-direction: column;
                    padding-top: 0.75rem;
                    padding-bottom: 3rem;
                }

                /* Slim Containerless Sticky Studio Header */
                .pm-header {
                    position: sticky;
                    top: 0;
                    z-index: 45;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.75rem;
                    margin: 0 -0.5rem 0.95rem;
                    padding: 0.6rem 0.5rem;
                    background: rgba(255, 255, 255, 0.94);
                    backdrop-filter: blur(10px);
                    -webkit-backdrop-filter: blur(10px);
                    border-bottom: 1px solid rgba(15, 23, 42, 0.06);
                }
                .pm-header-left {
                    display: flex;
                    align-items: center;
                    gap: 0.45rem;
                    min-width: 0;
                }
                .pm-bare-back-btn {
                    background: transparent;
                    border: none;
                    box-shadow: none;
                    padding: 0.25rem;
                    color: #475569;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    flex-shrink: 0;
                    transition: transform 0.16s ease, color 0.16s ease;
                }
                .pm-bare-back-btn:hover {
                    color: #ef4444;
                    transform: translateX(-2px);
                }
                .pm-header-brand {
                    display: flex;
                    align-items: center;
                    gap: 0.45rem;
                    min-width: 0;
                }
                .pm-brand-icon {
                    color: #ef4444;
                    flex-shrink: 0;
                }
                .pm-title {
                    margin: 0;
                    font-size: 1rem;
                    font-weight: 550;
                    color: #0f172a;
                    letter-spacing: -0.015em;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }
                .pm-bare-clear-btn {
                    background: transparent;
                    border: none;
                    box-shadow: none;
                    padding: 0.25rem 0.15rem;
                    display: inline-flex;
                    align-items: center;
                    gap: 0.26rem;
                    color: #ef4444;
                    font-size: 0.78rem;
                    font-weight: 550;
                    cursor: pointer;
                    flex-shrink: 0;
                    transition: opacity 0.15s ease, transform 0.15s ease;
                }
                .pm-bare-clear-btn:hover {
                    opacity: 0.8;
                    transform: translateY(-1px);
                }

                /* Empty State (Matches Merge PDF tool card pastel gradient) */
                .pm-empty-wrap {
                    width: 100%;
                    max-width: 680px;
                    margin: auto;
                    display: flex;
                    flex-direction: column;
                    gap: 0.85rem;
                }
                .pm-dropzone {
                    position: relative;
                    height: 164px;
                    border: 1.5px solid rgba(239, 68, 68, 0.18);
                    border-radius: 22px;
                    background: linear-gradient(135deg, rgb(254, 238, 238) 0%, rgb(252, 220, 220) 52%, rgb(253, 234, 234) 100%);
                    box-shadow: var(--pm-depth-inset-lg), 0 10px 24px -14px rgba(239, 68, 68, 0.18);
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    text-align: center;
                    padding: 1rem;
                    cursor: pointer;
                    overflow: hidden;
                    transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
                }
                .pm-dropzone::before {
                    content: '';
                    position: absolute;
                    inset: 10px;
                    border: 1.5px dashed rgba(239, 68, 68, 0.24);
                    border-radius: 15px;
                    pointer-events: none;
                    transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
                }
                .pm-dropzone:hover,
                .pm-dropzone.is-dragging {
                    border-color: rgba(239, 68, 68, 0.38);
                    transform: translateY(-1px);
                }
                .pm-dropzone:hover::before,
                .pm-dropzone.is-dragging::before {
                    inset: 8px;
                    border-color: rgba(239, 68, 68, 0.44);
                }
                .pm-hero-emblem {
                    position: relative;
                    width: 82px;
                    height: 58px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    margin-bottom: 0.7rem;
                }
                .pm-paper-card {
                    position: absolute;
                    width: 34px;
                    height: 44px;
                    background: #ffffff;
                    border: 1px solid rgba(239, 68, 68, 0.16);
                    border-radius: 8px;
                    box-shadow: var(--pm-depth-raised-sm);
                    padding: 6px;
                    display: flex;
                    flex-direction: column;
                    gap: 3px;
                    transition: transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
                    pointer-events: none;
                }
                .pm-paper-back { left: 6px; top: 8px; transform: rotate(-11deg); }
                .pm-paper-front { right: 6px; top: 8px; transform: rotate(11deg); }
                .pm-mini-num { font-size: 0.52rem; font-weight: 550; color: #ef4444; line-height: 1; }
                .pm-mini-line { display: block; height: 3px; width: 100%; border-radius: 2px; background: #e2e8f0; }
                .pm-mini-line.short { width: 65%; }
                .pm-dropzone:hover .pm-paper-back,
                .pm-dropzone.is-dragging .pm-paper-back { transform: translate(-6px, -3px) rotate(-17deg); }
                .pm-dropzone:hover .pm-paper-front,
                .pm-dropzone.is-dragging .pm-paper-front { transform: translate(6px, -3px) rotate(17deg); }
                .pm-dropzone-icon {
                    position: relative;
                    z-index: 2;
                    width: 44px;
                    height: 44px;
                    border-radius: 13px;
                    background: linear-gradient(135deg, #f87171 0%, #ef4444 100%);
                    color: #ffffff;
                    border: 1px solid rgba(255, 255, 255, 0.35);
                    box-shadow: 0 8px 18px -6px rgba(239, 68, 68, 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.32);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    transition: transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1);
                }
                .pm-dropzone:hover .pm-dropzone-icon,
                .pm-dropzone.is-dragging .pm-dropzone-icon { transform: translateY(-3px) scale(1.05); }
                .pm-dropzone-title {
                    font-size: 1rem;
                    font-weight: 550;
                    color: #0f172a;
                    margin: 0 0 0.2rem 0;
                    line-height: 1.3;
                    position: relative;
                    z-index: 2;
                }
                .pm-dropzone-title span { color: #ef4444; }
                .pm-dropzone-sub {
                    font-size: 0.78rem;
                    font-weight: 450;
                    color: #475569;
                    margin: 0;
                    line-height: 1.4;
                    position: relative;
                    z-index: 2;
                }

                .pm-capabilities {
                    display: grid;
                    grid-template-columns: repeat(3, minmax(0, 1fr));
                    gap: 0.5rem;
                    width: 100%;
                }
                .pm-cap-item {
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    gap: 0.38rem;
                    padding: 0.42rem 0.55rem;
                    background: linear-gradient(180deg, #ffffff 0%, rgb(254, 247, 247) 100%);
                    border: 1px solid rgba(239, 68, 68, 0.14);
                    border-radius: 999px;
                    box-shadow: 0 4px 10px -6px rgba(239, 68, 68, 0.14), inset 0 1px 0 #ffffff;
                    min-width: 0;
                }
                .pm-cap-bare-icon { flex-shrink: 0; }
                .pm-cap-bare-icon.is-green { color: #10b981; }
                .pm-cap-bare-icon.is-red { color: #ef4444; }
                .pm-cap-bare-icon.is-amber { color: #f59e0b; }
                .pm-cap-text { min-width: 0; }
                .pm-cap-text h3 {
                    font-size: 0.72rem;
                    font-weight: 500;
                    color: #334155;
                    margin: 0;
                    line-height: 1.2;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }
                .pm-cap-text p { display: none; }

                /* Active Workspace Controls & Horizontal Swipers */
                .pm-section-bar {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.65rem;
                    margin-bottom: 0.6rem;
                }
                .pm-section-title-group {
                    display: flex;
                    align-items: center;
                    gap: 0.45rem;
                    min-width: 0;
                }
                .pm-section-title {
                    margin: 0;
                    font-size: 0.86rem;
                    font-weight: 550;
                    color: #0f172a;
                }
                .pm-count-badge {
                    font-size: 0.68rem;
                    font-weight: 550;
                    color: #ef4444;
                    background: rgba(239, 68, 68, 0.1);
                    padding: 0.15rem 0.52rem;
                    border-radius: 999px;
                }
                @keyframes pmAddBorderSpin {
                    to { transform: translate(-50%, -50%) rotate(360deg); }
                }
                .pm-add-pill-btn {
                    position: relative;
                    display: inline-flex;
                    align-items: center;
                    gap: 0.3rem;
                    padding: 0.38rem 0.84rem;
                    border-radius: 999px;
                    border: none;
                    background: transparent;
                    color: #ef4444;
                    font-size: 0.72rem;
                    font-weight: 600;
                    cursor: pointer;
                    overflow: hidden;
                    isolation: isolate;
                    touch-action: manipulation;
                    box-shadow: 0 3px 10px -2px rgba(239, 68, 68, 0.22);
                    transition: transform 0.15s ease, box-shadow 0.15s ease;
                }
                .pm-add-pill-btn::before {
                    content: '';
                    position: absolute;
                    left: 50%;
                    top: 50%;
                    width: 185%;
                    aspect-ratio: 1 / 1;
                    background: conic-gradient(
                        from 0deg,
                        rgba(239, 68, 68, 0.14) 0deg,
                        rgba(239, 68, 68, 0.18) 115deg,
                        #fb7185 165deg,
                        #ef4444 200deg,
                        #fda4af 240deg,
                        rgba(239, 68, 68, 0.18) 285deg,
                        rgba(239, 68, 68, 0.14) 360deg
                    );
                    transform: translate(-50%, -50%) rotate(0deg);
                    animation: pmAddBorderSpin 2.6s linear infinite;
                    z-index: -2;
                }
                .pm-add-pill-btn::after {
                    content: '';
                    position: absolute;
                    inset: 1.5px;
                    border-radius: 999px;
                    background: linear-gradient(135deg, #fff5f5 0%, #ffe4e6 100%);
                    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.9);
                    z-index: -1;
                }
                .pm-add-pill-btn:hover {
                    transform: translateY(-1px);
                    box-shadow: 0 6px 14px -2px rgba(239, 68, 68, 0.28);
                }
                .queue-section { margin-top: 0.15rem; }
                .preview-workspace-section { margin-top: 1.25rem; }

                /* Horizontal Swipeable Upload File Container */
                .pm-files-well {
                    background: linear-gradient(135deg, rgb(254, 245, 245) 0%, rgb(252, 231, 231) 52%, rgb(254, 242, 242) 100%);
                    border: 1.5px solid rgba(239, 68, 68, 0.16);
                    border-radius: 18px;
                    padding: 0.65rem;
                    box-shadow: var(--pm-depth-inset-lg);
                    overflow-x: auto;
                    overflow-y: hidden;
                    -webkit-overflow-scrolling: touch;
                    scroll-snap-type: x proximity;
                    scrollbar-width: thin;
                    scrollbar-color: rgba(239, 68, 68, 0.25) transparent;
                }
                .pm-files-well.is-sorting {
                    scroll-snap-type: none;
                    touch-action: none;
                    overflow-x: hidden;
                }
                .pm-files-well::-webkit-scrollbar {
                    height: 5px;
                }
                .pm-files-well::-webkit-scrollbar-track {
                    background: rgba(255, 255, 255, 0.5);
                    border-radius: 999px;
                }
                .pm-files-well::-webkit-scrollbar-thumb {
                    background: rgba(239, 68, 68, 0.25);
                    border-radius: 999px;
                }
                .pm-files-track {
                    display: flex;
                    flex-direction: row;
                    flex-wrap: nowrap;
                    gap: 0.65rem;
                    width: max-content;
                    min-width: 100%;
                    touch-action: pan-x;
                }
                .pm-file-card {
                    flex: 0 0 218px;
                    width: 218px;
                    scroll-snap-align: start;
                    background: linear-gradient(180deg, #ffffff 0%, rgb(254, 247, 247) 100%);
                    border: 1px solid rgba(239, 68, 68, 0.16);
                    border-radius: 0;
                    padding: 0.56rem 0.7rem;
                    display: flex;
                    align-items: center;
                    gap: 0.45rem;
                    box-shadow: 0 5px 12px -6px rgba(239, 68, 68, 0.14), inset 0 1px 0 #ffffff;
                    transition: box-shadow 0.18s ease, border-color 0.18s ease;
                    position: relative;
                    box-sizing: border-box;
                    cursor: grab;
                    touch-action: pan-x pan-y;
                    user-select: none;
                    -webkit-user-select: none;
                    -webkit-touch-callout: none;
                }
                .pm-file-drag-handle {
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    padding: 4px 2px;
                    margin-left: -2px;
                    border: none;
                    background: transparent;
                    color: #94a3b8;
                    cursor: grab;
                    touch-action: none;
                    flex-shrink: 0;
                }
                .pm-file-drag-handle:active {
                    cursor: grabbing;
                    color: #ef4444;
                }
                .pm-file-card:hover {
                    border-color: rgba(239, 68, 68, 0.3);
                }
                .pm-file-card.dragging {
                    box-shadow: 0 14px 28px rgba(239, 68, 68, 0.2);
                    border-color: #f87171;
                }
                .pm-file-index {
                    font-size: 0.66rem;
                    font-weight: 550;
                    color: #94a3b8;
                    flex-shrink: 0;
                }
                .pm-file-icon {
                    color: #ef4444;
                    background: rgba(239, 68, 68, 0.1);
                    padding: 6px;
                    border-radius: 10px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    flex-shrink: 0;
                }
                .pm-file-details {
                    min-width: 0;
                    flex: 1;
                }
                .pm-file-name {
                    font-size: 0.77rem;
                    font-weight: 550;
                    color: #1e293b;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    margin: 0 0 0.08rem 0;
                }
                .pm-file-meta {
                    font-size: 0.65rem;
                    font-weight: 450;
                    color: #64748b;
                    margin: 0;
                }
                .pm-remove-btn {
                    color: #94a3b8;
                    background: transparent;
                    border: none;
                    padding: 4px;
                    cursor: pointer;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    border-radius: 999px;
                    transition: color 0.16s ease;
                    flex-shrink: 0;
                }
                .pm-remove-btn:hover {
                    color: #ef4444;
                }

                /* Summary & Export Card */
                .pm-summary-card {
                    background: linear-gradient(180deg, #ffffff 0%, rgb(254, 247, 247) 100%);
                    border-radius: 20px;
                    padding: 1.15rem 1.25rem;
                    box-shadow: 0 12px 26px -14px rgba(239, 68, 68, 0.16), inset 0 1px 0 #ffffff;
                    border: 1px solid rgba(239, 68, 68, 0.14);
                    position: sticky;
                    top: 3.8rem;
                }
                .pm-summary-title {
                    font-size: 0.88rem;
                    font-weight: 550;
                    margin: 0 0 0.8rem 0;
                    color: #0f172a;
                }
                .pm-summary-grid {
                    display: grid;
                    grid-template-columns: repeat(3, minmax(0, 1fr));
                    gap: 0.45rem;
                    padding: 0.65rem;
                    border-radius: 14px;
                    background: linear-gradient(135deg, rgb(254, 238, 238) 0%, rgb(252, 220, 220) 52%, rgb(253, 234, 234) 100%);
                    border: 1px solid rgba(239, 68, 68, 0.15);
                    box-shadow: var(--pm-depth-inset-lg);
                }
                .pm-summary-stat {
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    text-align: center;
                    min-width: 0;
                }
                .pm-summary-stat span {
                    font-size: 0.65rem;
                    font-weight: 450;
                    color: #64748b;
                }
                .pm-summary-stat strong {
                    font-size: 0.82rem;
                    font-weight: 550;
                    color: #1e293b;
                    white-space: nowrap;
                }
                .pm-filename-group {
                    margin-top: 0.9rem;
                    margin-bottom: 0.95rem;
                }
                .pm-field-label {
                    display: block;
                    font-size: 0.72rem;
                    font-weight: 500;
                    color: #475569;
                    margin-bottom: 0.35rem;
                }
                .pm-filename-row {
                    display: flex;
                    align-items: center;
                    gap: 0.4rem;
                }
                .pm-filename-input {
                    flex: 1;
                    min-width: 0;
                    padding: 0.52rem 0.72rem;
                    font-size: 0.8rem;
                    font-weight: 500;
                    border-radius: 12px;
                    border: 1px solid rgba(239, 68, 68, 0.18);
                    background: #ffffff;
                    color: #0f172a;
                    outline: none;
                }
                .pm-filename-input:focus {
                    border-color: rgba(239, 68, 68, 0.42);
                }
                .pm-ext-badge {
                    font-size: 0.72rem;
                    font-weight: 550;
                    color: #ef4444;
                    background: rgba(239, 68, 68, 0.1);
                    padding: 0.42rem 0.58rem;
                    border-radius: 10px;
                }
                
                .pm-merge-btn {
                    width: 100%;
                    border: none;
                    padding: 0.76rem 1rem;
                    font-weight: 550;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 7px;
                    cursor: pointer;
                    transition: all 0.2s ease;
                    font-size: 0.83rem;
                    border-radius: 999px;
                    color: white;
                    background: linear-gradient(135deg, #f87171 0%, #ef4444 100%);
                    box-shadow: 0 8px 18px -6px rgba(239, 68, 68, 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.32);
                }
                .pm-merge-btn:hover:not(:disabled) {
                    transform: translateY(-1px);
                    box-shadow: 0 10px 22px -6px rgba(239, 68, 68, 0.44), inset 0 1px 0 rgba(255, 255, 255, 0.32);
                }
                .pm-merge-btn:disabled {
                    opacity: 0.45;
                    cursor: not-allowed;
                    background: #cbd5e1 !important;
                    box-shadow: none !important;
                    color: #64748b !important;
                }
                .pm-merge-btn.is-processing {
                    opacity: 0.96 !important;
                    background: linear-gradient(135deg, #f87171 0%, #ef4444 100%) !important;
                    color: #ffffff !important;
                    position: relative;
                    overflow: hidden;
                    cursor: wait;
                }
                .pm-merge-btn.is-processing::after {
                    content: '';
                    position: absolute;
                    inset: 0;
                    background: linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.36) 50%, transparent 100%);
                    transform: translateX(-100%);
                    animation: pmProgressFlow 1.1s ease-in-out infinite;
                }

                .pm-undo-inline-btn {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.3rem;
                    padding: 0.3rem 0.68rem;
                    border-radius: 999px;
                    border: 1px solid rgba(239, 68, 68, 0.22);
                    background: #ffffff;
                    color: #ef4444;
                    font-size: 0.71rem;
                    font-weight: 550;
                    cursor: pointer;
                    box-shadow: 0 3px 8px -4px rgba(239, 68, 68, 0.2);
                    transition: transform 0.15s ease, background 0.15s ease;
                }
                .pm-undo-inline-btn:hover {
                    background: rgb(254, 245, 245);
                    transform: translateY(-1px);
                }

                .pm-undo-dock {
                    position: fixed;
                    left: 50%;
                    bottom: 1.35rem;
                    transform: translateX(-50%);
                    z-index: 1200;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.8rem;
                    max-width: calc(100vw - 1.5rem);
                    padding: 0.5rem 0.55rem 0.5rem 0.78rem;
                    border-radius: 999px;
                    background: rgba(255, 255, 255, 0.96);
                    backdrop-filter: blur(14px);
                    border: 1px solid rgba(239, 68, 68, 0.22);
                    box-shadow: 0 14px 32px -10px rgba(15, 23, 42, 0.22), 0 6px 16px -8px rgba(239, 68, 68, 0.22), inset 0 1px 0 #ffffff;
                    animation: pmPageEnter 0.22s cubic-bezier(0.22, 1, 0.36, 1);
                }
                .pm-undo-dock-info {
                    display: flex;
                    align-items: center;
                    gap: 0.45rem;
                    min-width: 0;
                }
                .pm-undo-dock-icon {
                    width: 24px;
                    height: 24px;
                    border-radius: 999px;
                    background: rgba(239, 68, 68, 0.1);
                    color: #ef4444;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    flex-shrink: 0;
                }
                .pm-undo-dock-text {
                    font-size: 0.76rem;
                    font-weight: 550;
                    color: #0f172a;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }
                .pm-undo-dock-actions {
                    display: flex;
                    align-items: center;
                    gap: 0.32rem;
                    flex-shrink: 0;
                }
                .pm-undo-dock-btn {
                    border: none;
                    border-radius: 999px;
                    padding: 0.34rem 0.72rem;
                    font-size: 0.72rem;
                    font-weight: 550;
                    cursor: pointer;
                    white-space: nowrap;
                    transition: transform 0.15s ease, opacity 0.15s ease;
                }
                .pm-undo-dock-btn.primary {
                    background: linear-gradient(135deg, #f87171 0%, #ef4444 100%);
                    color: #ffffff;
                    box-shadow: 0 4px 10px -4px rgba(239, 68, 68, 0.4);
                }
                .pm-undo-dock-btn.subtle {
                    background: rgba(239, 68, 68, 0.1);
                    color: #ef4444;
                }
                .pm-undo-dock-btn:hover {
                    transform: translateY(-1px);
                }
                .pm-undo-dock-close {
                    width: 24px;
                    height: 24px;
                    border-radius: 999px;
                    border: none;
                    background: transparent;
                    color: #64748b;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    padding: 0;
                }
                .pm-undo-dock-close:hover {
                    background: rgba(15, 23, 42, 0.06);
                    color: #0f172a;
                }
                @media (max-width: 768px) {
                    .pm-undo-dock {
                        bottom: calc(env(safe-area-inset-bottom, 0px) + 4.9rem);
                        width: max-content;
                        padding: 0.45rem 0.5rem 0.45rem 0.7rem;
                        gap: 0.55rem;
                    }
                }

                .spin { animation: spin 1s linear infinite; }
                @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }

                .merge-layout-grid {
                    display: grid;
                    grid-template-columns: 1fr;
                    gap: 1.2rem;
                    align-items: start;
                    max-width: 100%;
                    overflow: hidden;
                }

                .merge-main {
                    max-width: 100%;
                    overflow: hidden;
                    min-width: 0;
                }

                .merge-sidebar {
                    min-width: 0;
                    width: 100%;
                }
                
                @media (min-width: 960px) {
                    .merge-layout-grid.has-files {
                        grid-template-columns: minmax(0, 1fr) 295px;
                    }
                }

                @media (max-width: 768px) {
                    .pdf-merge-container {
                        padding-top: 0 !important;
                        padding-bottom: 5.5rem !important;
                    }
                    .pm-header {
                        margin: 0 -0.75rem 0.85rem;
                        padding: calc(env(safe-area-inset-top, 0px) + 0.65rem) 0.75rem 0.65rem;
                    }
                    .pm-title {
                        font-size: 0.94rem;
                    }
                    .pm-dropzone {
                        height: 148px;
                    }
                    .pm-cap-item {
                        padding: 0.38rem 0.42rem;
                        gap: 0.3rem;
                    }
                    .pm-cap-text h3 {
                        font-size: 0.66rem;
                    }
                    .queue-section {
                        margin-top: 0.1rem;
                    }
                    .preview-workspace-section {
                        margin-top: 0.95rem;
                    }
                    .pm-files-well {
                        padding: 0.55rem;
                        border-radius: 16px;
                    }
                    .pm-file-card {
                        flex: 0 0 196px;
                        width: 196px;
                        padding: 0.48rem 0.6rem;
                    }
                    .pm-file-name {
                        font-size: 0.74rem;
                    }
                    .pm-file-meta {
                        font-size: 0.62rem;
                    }
                    .merge-layout-grid {
                        gap: 1rem;
                    }
                    .merge-sidebar {
                        width: 100%;
                    }
                    .pm-summary-card {
                        position: static;
                        margin-top: 0.25rem;
                        padding: 1rem;
                    }
                    .pm-preview-well {
                        padding: 0.65rem;
                        border-radius: 16px;
                    }
                    .pm-page-card {
                        flex: 0 0 124px;
                        width: 124px;
                        border-radius: 0;
                    }
                    .pm-footer-actions {
                        gap: 0.16rem;
                    }
                }
                @media (max-width: 420px) {
                    .pm-capabilities {
                        gap: 0.35rem;
                    }
                    .pm-cap-item {
                        padding: 0.34rem 0.35rem;
                    }
                    .pm-cap-text h3 {
                        font-size: 0.64rem;
                    }
                    .pm-other-tools-grid {
                        grid-template-columns: 1fr;
                    }
                }

                /* Merged Final Result Page & Other Tools */
                .pm-complete-wrap {
                    width: 100%;
                    max-width: 680px;
                    margin: 0.65rem auto 0;
                    display: flex;
                    flex-direction: column;
                    gap: 1.15rem;
                    animation: pmPageEnter 0.28s cubic-bezier(0.22, 1, 0.36, 1);
                }
                .pm-complete-card {
                    background: linear-gradient(180deg, #ffffff 0%, rgb(254, 247, 247) 100%);
                    border: 1px solid rgba(239, 68, 68, 0.14);
                    border-radius: 22px;
                    padding: 1.35rem;
                    box-shadow: 0 14px 30px -16px rgba(239, 68, 68, 0.16), inset 0 1px 0 #ffffff;
                    display: flex;
                    flex-direction: column;
                    gap: 1rem;
                }
                .pm-complete-top {
                    display: flex;
                    flex-direction: column;
                    align-items: flex-start;
                    gap: 0.45rem;
                }
                .pm-complete-badge {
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
                .pm-complete-heading {
                    margin: 0;
                    font-size: 1.12rem;
                    font-weight: 600;
                    color: #0f172a;
                    letter-spacing: -0.015em;
                }
                .pm-final-file-well {
                    background: linear-gradient(135deg, rgb(254, 238, 238) 0%, rgb(252, 220, 220) 52%, rgb(253, 234, 234) 100%);
                    border: 1px solid rgba(239, 68, 68, 0.16);
                    border-radius: 16px;
                    padding: 0.85rem;
                    box-shadow: var(--pm-depth-inset-lg);
                }
                .pm-final-file-row {
                    background: #ffffff;
                    border: 1px solid rgba(15, 23, 42, 0.08);
                    border-radius: 0;
                    padding: 0.7rem 0.85rem;
                    display: flex;
                    align-items: center;
                    gap: 0.85rem;
                    box-shadow: 0 6px 14px -8px rgba(15, 23, 42, 0.12);
                }
                .pm-final-thumb {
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
                .pm-final-thumb img {
                    width: 100%;
                    height: 100%;
                    object-fit: cover;
                    display: block;
                }
                .pm-final-meta-col {
                    min-width: 0;
                    flex: 1;
                }
                .pm-final-filename {
                    margin: 0 0 0.22rem;
                    font-size: 0.92rem;
                    font-weight: 600;
                    color: #0f172a;
                    word-break: break-word;
                }
                .pm-final-specs {
                    margin: 0;
                    font-size: 0.74rem;
                    font-weight: 450;
                    color: #64748b;
                }
                .pm-complete-actions {
                    display: flex;
                    flex-wrap: wrap;
                    gap: 0.6rem;
                }
                .pm-download-again-btn {
                    flex: 1 1 170px;
                }
                .pm-secondary-pill-btn {
                    flex: 0 1 auto;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    gap: 0.32rem;
                    padding: 0.74rem 1.05rem;
                    border-radius: 999px;
                    border: 1px solid rgba(15, 23, 42, 0.12);
                    background: #ffffff;
                    color: #334155;
                    font-size: 0.82rem;
                    font-weight: 550;
                    cursor: pointer;
                    transition: transform 0.16s ease, border-color 0.16s ease;
                }
                .pm-secondary-pill-btn:hover {
                    transform: translateY(-1px);
                    border-color: rgba(239, 68, 68, 0.3);
                    color: #ef4444;
                }

                .pm-other-tools-section {
                    display: flex;
                    flex-direction: column;
                    gap: 0.7rem;
                }
                .pm-other-tools-header {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.75rem;
                }
                .pm-other-tools-header h3 {
                    margin: 0;
                    font-size: 0.88rem;
                    font-weight: 600;
                    color: #0f172a;
                }
                .pm-all-tools-link {
                    background: transparent;
                    border: none;
                    padding: 0.2rem 0.1rem;
                    display: inline-flex;
                    align-items: center;
                    gap: 0.28rem;
                    font-size: 0.76rem;
                    font-weight: 550;
                    color: #ef4444;
                    cursor: pointer;
                }
                .pm-other-tools-grid {
                    display: grid;
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                    gap: 0.6rem;
                }
                @media (min-width: 640px) {
                    .pm-other-tools-grid {
                        grid-template-columns: repeat(3, minmax(0, 1fr));
                    }
                }
                .pm-other-tool-card {
                    display: flex;
                    align-items: center;
                    gap: 0.65rem;
                    padding: 0.72rem 0.8rem;
                    border-radius: 16px;
                    background: #ffffff;
                    border: 1px solid rgba(15, 23, 42, 0.08);
                    box-shadow: 0 5px 14px -8px rgba(15, 23, 42, 0.12), inset 0 1px 0 #ffffff;
                    cursor: pointer;
                    text-align: left;
                    transition: transform 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;
                    min-width: 0;
                }
                .pm-other-tool-card:hover:not(:disabled) {
                    transform: translateY(-2px);
                    border-color: rgba(239, 68, 68, 0.26);
                    box-shadow: 0 10px 20px -10px rgba(239, 68, 68, 0.18);
                }
                .pm-other-tool-card:disabled {
                    opacity: 0.6;
                    cursor: wait;
                }
                .pm-other-tool-icon {
                    width: 32px;
                    height: 32px;
                    border-radius: 10px;
                    background: rgba(239, 68, 68, 0.08);
                    color: #ef4444;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    flex-shrink: 0;
                }
                .pm-other-tool-text {
                    display: flex;
                    flex-direction: column;
                    min-width: 0;
                    flex: 1;
                }
                .pm-other-tool-text strong {
                    font-size: 0.78rem;
                    font-weight: 550;
                    color: #0f172a;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }
                .pm-other-tool-text span {
                    font-size: 0.67rem;
                    font-weight: 450;
                    color: #64748b;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }
                .pm-other-tool-arrow {
                    color: #94a3b8;
                    flex-shrink: 0;
                }
            `}</style>
        </main>
    );
};

export default PdfMerge;
