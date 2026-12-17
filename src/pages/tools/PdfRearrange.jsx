import SEO from '../../components/SEO';
import { buildToolStructuredData } from '../../utils/seoSchemas';
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
    FileText, Download, ArrowRight, ArrowUpDown,
    X, RotateCw, RotateCcw, Pencil, Trash2,
    ChevronLeft, ChevronRight, AlertCircle,
    Plus, Crop, Copy, Check, GripVertical,
    ZoomIn, ZoomOut, FlipHorizontal, FlipVertical,
    Eye, Minimize2, Droplets, Lock, Unlock
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PDFDocument } from 'pdf-lib';
import { loadEditablePdfDoc } from '../../utils/pdfLoadSafe';
import { applyPageTransformsToExportDoc } from '../../utils/pdfTransformHelpers';
import { configurePdfWorker } from '../../utils/pdfWorker';
import * as pdfjsLib from 'pdfjs-dist';
import {
    isPdfFile,
    computeThumbnailScale,
    reorderPagesByFileOrder,
    formatBytesCompact,
    buildMergedOutputFilename,
    canvasToThumbnailUrl,
    restoreDeletedPageEntry,
    restoreAllDeletedEntries
} from '../../utils/pdfMergeHelpers';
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

const SortableRearrangeFileItem = ({ item, index, pageCount, onRemove }) => {
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging
    } = useSortable({ id: item.id });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.3 : 1,
        zIndex: isDragging ? 100 : 1,
        willChange: 'transform'
    };

    const stopBubble = (e) => e.stopPropagation();

    return (
        <div
            ref={setNodeRef}
            style={style}
            className="pr-file-card"
            {...attributes}
            {...listeners}
            onContextMenu={(e) => e.preventDefault()}
        >
            <span className="pr-file-drag-handle" title="Press and hold to reorder file" aria-hidden="true">
                <GripVertical size={13} />
            </span>
            <span className="pr-file-index" aria-hidden="true">#{index + 1}</span>
            <div className="pr-file-icon"><FileText size={16} /></div>
            <div className="pr-file-details">
                <p className="pr-file-name" title={item.name}>{item.name}</p>
                <p className="pr-file-meta">
                    {formatBytesCompact(item.size)} · {pageCount} {pageCount === 1 ? 'page' : 'pages'}
                </p>
            </div>
            <button
                type="button"
                onClick={(e) => {
                    e.stopPropagation();
                    onRemove(item.id);
                }}
                onPointerDown={stopBubble}
                onMouseDown={stopBubble}
                onTouchStart={stopBubble}
                className="pr-file-remove-btn"
                title={`Remove ${item.name}`}
                aria-label={`Remove ${item.name}`}
            >
                <X size={13} />
            </button>
        </div>
    );
};

const SortableRearrangePageItem = ({
    page,
    index,
    totalPages,
    fileNumber,
    onDelete,
    onSwap,
    onPreview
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

    const hasCustomEdits = Boolean(
        page.rotation ||
        page.flipH ||
        page.flipV ||
        (page.crop && (page.crop.x > 0 || page.crop.y > 0 || page.crop.w < 100 || page.crop.h < 100))
    );
    const isRotatedSideways = (page.rotation || 0) % 180 !== 0;

    return (
        <div
            ref={setNodeRef}
            style={style}
            className="pr-page-card"
            {...attributes}
            {...listeners}
            onContextMenu={(e) => e.preventDefault()}
        >
            <div className="pr-card-header">
                <span className="pr-page-drag-handle" title="Press and hold to reorder page">
                    <GripVertical size={12} style={{ flexShrink: 0, color: '#94a3b8' }} />
                    <span className="pr-source-badge" title={page.fileName}>
                        File {fileNumber}
                    </span>
                </span>
                <button
                    type="button"
                    className="pr-page-delete-btn"
                    onClick={(e) => {
                        e.stopPropagation();
                        onDelete(page.id);
                    }}
                    onPointerDown={preventDrag}
                    onMouseDown={preventDrag}
                    onTouchStart={preventDrag}
                    aria-label={`Delete page ${index + 1}`}
                    title="Delete page"
                >
                    <Trash2 size={11} strokeWidth={2.2} />
                </button>
            </div>

            <div
                className="pr-thumb-box"
                onClick={(e) => {
                    e.stopPropagation();
                    onPreview(page, index);
                }}
            >
                <img
                    src={page.thumbnail}
                    alt={`Page ${index + 1}`}
                    draggable={false}
                    style={{
                        transform: `rotate(${page.rotation || 0}deg) scaleX(${page.flipH ? -1 : 1}) scaleY(${page.flipV ? -1 : 1})`,
                        clipPath: page.crop ? `inset(${page.crop.y}% ${100 - (page.crop.x + page.crop.w)}% ${100 - (page.crop.y + page.crop.h)}% ${page.crop.x}%)` : 'none',
                        maxWidth: isRotatedSideways ? '80%' : '100%',
                        maxHeight: isRotatedSideways ? '80%' : '100%'
                    }}
                />
                {hasCustomEdits && <span className="pr-edited-dot" title="Edited" />}
            </div>

            <div className="pr-card-footer">
                <span className="pr-page-num">P{index + 1}</span>
                <div className="pr-footer-actions">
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
                        className="pr-mini-action"
                        title="Move Page Back"
                        aria-label={`Move page ${index + 1} back`}
                    >
                        <ChevronLeft size={12} />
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
                        className="pr-mini-action"
                        title="Move Page Forward"
                        aria-label={`Move page ${index + 1} forward`}
                    >
                        <ChevronRight size={12} />
                    </button>
                    <button
                        type="button"
                        className="pr-edit-icon-btn"
                        onClick={(e) => {
                            e.stopPropagation();
                            onPreview(page, index);
                        }}
                        onPointerDown={preventDrag}
                        onMouseDown={preventDrag}
                        onTouchStart={preventDrag}
                        aria-label={`Edit page ${index + 1}`}
                        title="Edit page"
                    >
                        <Pencil size={11} strokeWidth={2.2} />
                    </button>
                </div>
            </div>
        </div>
    );
};

const PdfRearrange = () => {
    const navigate = useNavigate();
    const [files, setFiles] = useState([]);
    const [pages, setPages] = useState([]);
    const [loading, setLoading] = useState(false);
    const [loadProgress, setLoadProgress] = useState(0);
    const [pendingPageCount, setPendingPageCount] = useState(0);
    const [loadingMeta, setLoadingMeta] = useState({ phase: 'idle', title: '', fileName: '' });
    const [processing, setProcessing] = useState(false);
    const [error, setError] = useState(null);
    const [success, setSuccess] = useState(null);
    const [activeFileId, setActiveFileId] = useState(null);
    const [activePageId, setActivePageId] = useState(null);
    const [isDraggingOver, setIsDraggingOver] = useState(false);
    const [outputName, setOutputName] = useState('');
    const [rearrangeResult, setRearrangeResult] = useState(null);
    const [handoffBusyId, setHandoffBusyId] = useState(null);
    const [deletedHistory, setDeletedHistory] = useState([]);

    const fileInputRef = useRef(null);
    const loadSessionRef = useRef(0);
    const removedFileIdsRef = useRef(new Set());
    const objectUrlsRef = useRef(new Map());
    const resultUrlRef = useRef(null);
    const pdfDocsRef = useRef(new Map());
    const undoTimerRef = useRef(null);
    const pagesRef = useRef(pages);
    pagesRef.current = pages;

    const MAX_UNDO_HISTORY = 15;

    const sensors = useSensors(
        useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
        useSensor(TouchSensor, { activationConstraint: { delay: 260, tolerance: 8 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
    );

    // Editor State
    const [previewPage, setPreviewPage] = useState(null);
    const [editorHiResUrl, setEditorHiResUrl] = useState(null);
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
                const list = objectUrlsRef.current.get(entry.page.fileId);
                if (list) {
                    objectUrlsRef.current.set(entry.page.fileId, list.filter((u) => u !== thumb));
                }
            }
        }
    };

    const revokeUrlsForIds = (fileIds) => {
        for (const id of fileIds) {
            const urls = objectUrlsRef.current.get(id);
            if (urls) {
                if (typeof URL?.revokeObjectURL === 'function') {
                    for (const u of urls) URL.revokeObjectURL(u);
                }
                objectUrlsRef.current.delete(id);
            }
        }
    };

    const revokeResultUrl = () => {
        if (resultUrlRef.current && typeof URL?.revokeObjectURL === 'function') {
            URL.revokeObjectURL(resultUrlRef.current);
            resultUrlRef.current = null;
        }
    };

    useEffect(() => {
        const urlsMap = objectUrlsRef.current;
        const docsMap = pdfDocsRef.current;
        return () => {
            loadSessionRef.current += 1;
            clearUndoTimer();
            for (const urls of urlsMap.values()) {
                if (typeof URL?.revokeObjectURL === 'function') {
                    for (const u of urls) URL.revokeObjectURL(u);
                }
            }
            urlsMap.clear();
            revokeResultUrl();
            for (const pdfDoc of docsMap.values()) {
                pdfDoc?.destroy?.();
            }
            docsMap.clear();
        };
    }, []);

    useEffect(() => {
        if (!containerRef.current) return undefined;
        const observer = new ResizeObserver((entries) => {
            for (const entry of entries) {
                const { width, height } = entry.contentRect;
                setContainerSize({ width, height });
            }
        });
        observer.observe(containerRef.current);
        return () => observer.disconnect();
    }, [previewPage]);

    useEffect(() => {
        if (previewPage) {
            document.body.classList.add('body-editor-active');
        } else {
            document.body.classList.remove('body-editor-active');
        }
        return () => document.body.classList.remove('body-editor-active');
    }, [previewPage]);

    useEffect(() => {
        const sourceDoc = previewPage ? pdfDocsRef.current.get(previewPage.fileId) : null;
        if (!previewPage || !sourceDoc) {
            setEditorHiResUrl(null);
            return undefined;
        }
        let cancelled = false;
        let activeUrl = null;

        const renderHiRes = async () => {
            try {
                const page = await sourceDoc.getPage(previewPage.originalIndex + 1);
                const vp1 = page.getViewport({ scale: 1 });
                const hiScale = Math.min(2.6, Math.max(1.85, 1300 / Math.max(1, vp1.width)));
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
            displayH = containerSize.height;
            displayW = displayH * pageRatio;
        } else {
            displayW = containerSize.width;
            displayH = displayW / pageRatio;
        }

        return { displayW, displayH };
    };

    const viewportSize = getCropViewportSize();

    const addPdfFiles = async (incomingFiles) => {
        const list = Array.from(incomingFiles || []);
        const validFiles = list.filter(isPdfFile);
        if (validFiles.length < list.length) {
            setError("Some files were skipped. Only PDF files are supported.");
        }
        if (validFiles.length === 0) return;

        const newFiles = validFiles.map((rawFile) => ({
            id: `${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 9)}`,
            name: rawFile.name,
            size: rawFile.size,
            file: rawFile
        }));

        const currentSession = ++loadSessionRef.current;
        setRearrangeResult(null);
        setLoading(true);
        setLoadProgress(5);
        setPendingPageCount((prev) => prev + newFiles.length * 2);
        setLoadingMeta({
            phase: 'parsing',
            title: 'Preparing PDF previews...',
            fileName: newFiles.length === 1 ? newFiles[0].name : `${newFiles.length} PDF files`
        });
        setError(null);
        setSuccess(null);
        setFiles((prev) => [...prev, ...newFiles]);
        setOutputName((prev) => prev || `${newFiles[0].name.replace(/\.pdf$/i, '')}_rearranged`);

        const sharedCanvas = document.createElement('canvas');
        const sharedCtx = sharedCanvas.getContext('2d', { alpha: false });
        const loadedDocs = [];

        try {
            const parsedResults = await Promise.all(
                newFiles.map(async (fileObj) => {
                    const buffer = await fileObj.file.arrayBuffer();
                    const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buffer) }).promise;
                    return { fileObj, pdf };
                })
            );

            if (loadSessionRef.current !== currentSession) {
                parsedResults.forEach(({ pdf }) => pdf.destroy?.());
                return;
            }

            let addedTotalPages = 0;
            for (const entry of parsedResults) {
                if (!removedFileIdsRef.current.has(entry.fileObj.id)) {
                    pdfDocsRef.current.set(entry.fileObj.id, entry.pdf);
                    addedTotalPages += entry.pdf.numPages;
                    loadedDocs.push(entry);
                } else {
                    entry.pdf.destroy?.();
                }
            }

            if (addedTotalPages === 0) {
                setPendingPageCount(0);
                setLoadProgress(100);
                return;
            }

            setPendingPageCount(addedTotalPages);
            let renderedCount = 0;
            const CHUNK_SIZE = 3;

            for (const { fileObj, pdf } of loadedDocs) {
                if (loadSessionRef.current !== currentSession || removedFileIdsRef.current.has(fileObj.id)) {
                    continue;
                }

                const sessionPrefix = Math.random().toString(36).substring(2, 8);
                if (!objectUrlsRef.current.has(fileObj.id)) {
                    objectUrlsRef.current.set(fileObj.id, []);
                }

                for (let start = 1; start <= pdf.numPages; start += CHUNK_SIZE) {
                    if (loadSessionRef.current !== currentSession || removedFileIdsRef.current.has(fileObj.id)) {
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
                        if (loadSessionRef.current !== currentSession || removedFileIdsRef.current.has(fileObj.id)) {
                            break;
                        }
                        try {
                            const page = await pdf.getPage(pageNum);
                            const baseVp = page.getViewport({ scale: 1 });
                            const thumbScale = computeThumbnailScale(baseVp.width, 420);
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
                                originalIndex: pageNum - 1,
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

                    if (loadSessionRef.current === currentSession && !removedFileIdsRef.current.has(fileObj.id) && chunkPages.length > 0) {
                        setPages((prev) => [...prev, ...chunkPages]);
                        setPendingPageCount((prev) => Math.max(0, prev - chunkPages.length));
                        setLoadProgress(Math.round((renderedCount / addedTotalPages) * 100));
                    }

                    await new Promise((resolve) => setTimeout(resolve, 0));
                }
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

    const removeFile = (fileId) => {
        removedFileIdsRef.current.add(fileId);
        pdfDocsRef.current.get(fileId)?.destroy?.();
        pdfDocsRef.current.delete(fileId);
        revokeUrlsForIds([fileId]);
        setFiles((prev) => prev.filter((f) => f.id !== fileId));
        setPages((prev) => prev.filter((p) => p.fileId !== fileId));
        setDeletedHistory((prev) => prev.filter((entry) => entry.page.fileId !== fileId));
        if (previewPage?.fileId === fileId) {
            setPreviewPage(null);
        }
    };

    // Consume tool handoff file(s) when chained from another Workspace tool
    useEffect(() => {
        const handoff = consumeHandoffFiles();
        if (handoff?.files?.length) {
            const pdfs = handoff.files.filter(isPdfFile);
            if (pdfs.length > 0) {
                addPdfFiles(pdfs);
            }
        }
    }, []);

    const handleFileChange = async (e) => {
        const selected = Array.from(e.target?.files || []);
        if (fileInputRef.current) fileInputRef.current.value = '';
        if (selected.length === 0) return;
        await addPdfFiles(selected);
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
        if (dropped.length === 0) return;
        await addPdfFiles(dropped);
    };

    const swapPages = (fromIndex, toIndex) => {
        if (fromIndex < 0 || fromIndex >= pages.length || toIndex < 0 || toIndex >= pages.length) return;
        setPages((prev) => {
            const next = [...prev];
            const [moved] = next.splice(fromIndex, 1);
            next.splice(toIndex, 0, moved);
            return next;
        });
    };

    const handleReverseOrder = () => {
        if (pages.length < 2) return;
        setPages((prev) => [...prev].reverse());
    };

    const handleFileDragStart = (e) => setActiveFileId(e.active.id);
    const handleFileDragEnd = (e) => {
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
        setActiveFileId(null);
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

    const scheduleUndoAutoDismiss = useCallback(() => {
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

    const dismissUndoHistory = useCallback(() => {
        clearUndoTimer();
        setDeletedHistory((prev) => {
            if (prev.length > 0) {
                revokeOrphanEntries(prev, pagesRef.current);
            }
            return [];
        });
    }, []);

    const deletePage = (pageId) => {
        const pageIndex = pages.findIndex((p) => p.id === pageId);
        if (pageIndex === -1) return;

        const targetPage = pages[pageIndex];
        const nextPages = pages.filter((p) => p.id !== pageId);
        const hasRemainingForFile = nextPages.some((p) => p.fileId === targetPage.fileId);
        const shouldPruneFile = !loading && !hasRemainingForFile;
        const fileIndex = files.findIndex((f) => f.id === targetPage.fileId);
        const fileObj = shouldPruneFile && fileIndex !== -1 ? files[fileIndex] : null;

        setPages(nextPages);

        if (previewPage?.id === pageId) {
            setPreviewPage(null);
        }

        if (shouldPruneFile) {
            setFiles((prev) => prev.filter((f) => f.id !== targetPage.fileId));
        }

        const historyEntry = {
            page: targetPage,
            pageIndex,
            fileObj,
            fileIndex: fileIndex !== -1 ? fileIndex : 0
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

    const handleUndoDelete = useCallback(() => {
        if (deletedHistory.length === 0) return;

        const lastEntry = deletedHistory[deletedHistory.length - 1];
        const remainingHistory = deletedHistory.slice(0, -1);

        const { pages: nextPages, files: nextFiles } = restoreDeletedPageEntry({
            pages,
            files,
            entry: lastEntry
        });

        setFiles(nextFiles);
        setPages(nextPages);
        setDeletedHistory(remainingHistory);

        if (remainingHistory.length > 0) {
            scheduleUndoAutoDismiss();
        } else {
            clearUndoTimer();
        }
    }, [deletedHistory, pages, files, scheduleUndoAutoDismiss]);

    const handleRestoreAllDeleted = useCallback(() => {
        if (deletedHistory.length === 0) return;
        const { pages: nextPages, files: nextFiles } = restoreAllDeletedEntries({
            pages,
            files,
            history: deletedHistory
        });
        setFiles(nextFiles);
        setPages(nextPages);
        clearUndoTimer();
        setDeletedHistory([]);
    }, [deletedHistory, pages, files]);

    useEffect(() => {
        const handleUndoShortcut = (e) => {
            if (rearrangeResult || deletedHistory.length === 0) return;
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
    }, [deletedHistory.length, handleUndoDelete, rearrangeResult]);

    const editorHistoryPushedRef = useRef(false);

    const openEditor = (page) => {
        if (!editorHistoryPushedRef.current && typeof window !== 'undefined' && window.history?.pushState) {
            window.history.pushState({ prPageEditor: page.id }, '');
            editorHistoryPushedRef.current = true;
        }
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

    const closeEditor = useCallback(() => {
        setPreviewPage(null);
        if (editorHistoryPushedRef.current && typeof window !== 'undefined' && window.history?.state?.prPageEditor) {
            editorHistoryPushedRef.current = false;
            window.history.back();
        } else {
            editorHistoryPushedRef.current = false;
        }
    }, []);

    useEffect(() => {
        if (!previewPage) return undefined;
        const handlePopState = () => {
            editorHistoryPushedRef.current = false;
            setPreviewPage(null);
        };
        window.addEventListener('popstate', handlePopState);
        return () => window.removeEventListener('popstate', handlePopState);
    }, [previewPage]);

    const saveEdit = () => {
        setPages(prev => prev.map(p =>
            p.id === previewPage.id ? { ...p, ...editConfig, rotation: (editConfig.rotation % 360 + 360) % 360 } : p
        ));
        closeEditor();
    };

    const applyToAllPages = () => {
        setPages(prev => prev.map(p => ({
            ...p,
            rotation: (editConfig.rotation % 360 + 360) % 360,
            flipH: editConfig.flipH,
            flipV: editConfig.flipV,
            crop: { ...editConfig.crop }
        })));
        setSuccess("Applied settings to all pages!");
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
                if (newCw >= 5) { cx = px; cw = newCw; }
                if (newCh >= 5) { cy = py; ch = newCh; }
            } else if (activeHandle === 'tr') {
                const newCw = px - cx;
                const newCh = (cy + ch) - py;
                if (newCw >= 5) cw = newCw;
                if (newCh >= 5) { cy = py; ch = newCh; }
            } else if (activeHandle === 'bl') {
                const newCw = (cx + cw) - px;
                const newCh = py - cy;
                if (newCw >= 5) { cx = px; cw = newCw; }
                if (newCh >= 5) ch = newCh;
            } else if (activeHandle === 'br') {
                const newCw = px - cx;
                const newCh = py - cy;
                if (newCw >= 5) cw = newCw;
                if (newCh >= 5) ch = newCh;
            } else if (activeHandle === 't') {
                const newCh = (cy + ch) - py;
                if (newCh >= 5) { cy = py; ch = newCh; }
            } else if (activeHandle === 'b') {
                const newCh = py - cy;
                if (newCh >= 5) ch = newCh;
            } else if (activeHandle === 'l') {
                const newCw = (cx + cw) - px;
                if (newCw >= 5) { cx = px; cw = newCw; }
            } else if (activeHandle === 'r') {
                const newCw = px - cx;
                if (newCw >= 5) cw = newCw;
            }

            cx = Math.max(0, Math.min(cx, 100));
            cy = Math.max(0, Math.min(cy, 100));
            cw = Math.max(5, Math.min(cw, 100 - cx));
            ch = Math.max(5, Math.min(ch, 100 - cy));

            return { ...prev, crop: { x: cx, y: cy, w: cw, h: ch } };
        });
    };

    const handleEditorPointerUp = () => {
        if (activeHandle) {
            setActiveHandle(null);
        }
    };

    const handleDownload = async () => {
        if (files.length === 0 || pages.length === 0) return;
        setProcessing(true);
        setError(null);

        try {
            const newPdf = await PDFDocument.create();
            const neededFileIds = Array.from(new Set(pages.map((p) => p.fileId)));
            const loadedPdfs = new Map();

            await Promise.all(
                neededFileIds.map(async (fId) => {
                    const sourceFile = files.find((f) => f.id === fId);
                    if (!sourceFile) return;
                    const buffer = await sourceFile.file.arrayBuffer();
                    const pdfDoc = await loadEditablePdfDoc(buffer, sourceFile.name);
                    loadedPdfs.set(fId, pdfDoc);
                })
            );

            for (const pageInfo of pages) {
                const srcPdf = loadedPdfs.get(pageInfo.fileId);
                if (!srcPdf) continue;
                await applyPageTransformsToExportDoc(newPdf, srcPdf, pageInfo.originalIndex, pageInfo);
            }

            const pdfBytes = await newPdf.save();
            const finalFileName = buildMergedOutputFilename(outputName, 'rearranged_document');
            const blob = new Blob([pdfBytes], { type: 'application/pdf' });
            revokeResultUrl();
            const url = URL.createObjectURL(blob);
            resultUrlRef.current = url;

            const link = document.createElement('a');
            link.href = url;
            link.download = finalFileName;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);

            setRearrangeResult({
                fileName: finalFileName,
                blob,
                downloadUrl: url,
                sizeBytes: pdfBytes.byteLength,
                pageCount: pages.length,
                previewThumb: pages[0]?.thumbnail || null
            });
        } catch (err) {
            console.error("Error generating PDF:", err);
            setError("Failed to generate the rearranged PDF. Ensure the file is not password protected.");
        } finally {
            setProcessing(false);
        }
    };

    const handleDownloadAgain = () => {
        if (!rearrangeResult?.downloadUrl) return;
        const link = document.createElement('a');
        link.href = rearrangeResult.downloadUrl;
        link.download = rearrangeResult.fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const handleSendToTool = async (tool) => {
        if (!rearrangeResult?.blob || handoffBusyId) return;
        setHandoffBusyId(tool.id);
        try {
            const outFile = new File([rearrangeResult.blob], rearrangeResult.fileName, {
                type: 'application/pdf',
                lastModified: Date.now()
            });
            setHandoffFiles([outFile], 'pdf-rearrange');
            navigate(`${tool.route}?handoff=1`);
        } catch {
            setError('Failed to open tool with rearranged PDF.');
        } finally {
            setHandoffBusyId(null);
        }
    };

    const reset = () => {
        loadSessionRef.current += 1;
        clearUndoTimer();
        files.forEach((f) => removedFileIdsRef.current.add(f.id));
        revokeUrlsForIds(Array.from(objectUrlsRef.current.keys()));
        revokeResultUrl();
        for (const pdfDoc of pdfDocsRef.current.values()) {
            pdfDoc?.destroy?.();
        }
        pdfDocsRef.current.clear();
        setDeletedHistory([]);
        setRearrangeResult(null);
        setLoading(false);
        setPendingPageCount(0);
        setLoadProgress(0);
        setLoadingMeta({ phase: 'idle', title: '', fileName: '' });
        setFiles([]);
        setPages([]);
        setOutputName('');
        setError(null);
        setSuccess(null);
    };

    const chainTools = getChainTargets('pdf-rearrange', 1);
    const TOOL_CARD_META = {
        'pdf-viewer': { icon: Eye, desc: 'Read & annotate' },
        'pdf-compressor': { icon: Minimize2, desc: 'Reduce file size' },
        'pdf-watermark': { icon: Droplets, desc: 'Add text or stamp' },
        'pdf-protect': { icon: Lock, desc: 'Set password lock' },
        'pdf-unlock': { icon: Unlock, desc: 'Remove security' }
    };

    return (
        <main className="container pop-in pdf-rearrange-container">
            <SEO
                title="Rearrange PDF Pages Online - Reorder PDFs Free"
                description="Drag and drop to reorder, rotate, or delete PDF pages online. Fully client-side, secure, and free on Noteground."
                canonicalPath="/workspace/pdf-rearrange"
                structuredData={buildToolStructuredData({
                    name: 'Rearrange PDF Pages Online - Reorder PDFs Free',
                    description: 'Drag and drop to reorder, rotate, or delete PDF pages online. Fully client-side, secure, and free on Noteground.',
                    path: '/workspace/pdf-rearrange'
                })}
            />

            <header className="pr-header">
                <div className="pr-header-left">
                    <button
                        type="button"
                        onClick={() => (rearrangeResult ? setRearrangeResult(null) : navigate('/workspace'))}
                        className="pr-bare-back-btn"
                        aria-label={rearrangeResult ? 'Back to Editor' : 'Back to Workspace'}
                        title="Back"
                    >
                        <ChevronLeft size={20} strokeWidth={2.1} />
                    </button>
                    <div className="pr-header-brand">
                        <ArrowUpDown size={17} strokeWidth={2} className="pr-brand-icon" />
                        <h1 className="pr-title">Rearrange PDF</h1>
                    </div>
                </div>

                {files.length > 0 && (
                    <button
                        type="button"
                        onClick={reset}
                        className="pr-bare-clear-btn"
                        title="Clear All"
                    >
                        <X size={14} strokeWidth={2.1} />
                        <span>{rearrangeResult ? 'New File' : 'Clear'}</span>
                    </button>
                )}
            </header>

            <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                multiple
                accept="application/pdf"
                style={{ display: 'none' }}
            />

            {rearrangeResult ? (
                <section className="pr-complete-wrap" aria-label="Rearranged PDF Ready">
                    <div className="pr-complete-card">
                        <div className="pr-complete-top">
                            <span className="pr-complete-badge">
                                <Check size={13} strokeWidth={2.5} />
                                <span>Download Complete</span>
                            </span>
                            <h2 className="pr-complete-heading">Your PDF is ready</h2>
                        </div>

                        <div className="pr-final-file-well">
                            <div className="pr-final-file-row">
                                <div className="pr-final-thumb">
                                    {rearrangeResult.previewThumb ? (
                                        <img src={rearrangeResult.previewThumb} alt={`${rearrangeResult.fileName} cover`} />
                                    ) : (
                                        <FileText size={20} color="#ec4899" />
                                    )}
                                </div>
                                <div className="pr-final-meta-col">
                                    <p className="pr-final-filename">{rearrangeResult.fileName}</p>
                                    <p className="pr-final-specs">
                                        {rearrangeResult.pageCount} {rearrangeResult.pageCount === 1 ? 'page' : 'pages'} · {formatBytesCompact(rearrangeResult.sizeBytes)}
                                    </p>
                                </div>
                            </div>
                        </div>

                        <div className="pr-complete-actions">
                            <button
                                type="button"
                                onClick={handleDownloadAgain}
                                className="pr-export-btn pr-download-again-btn"
                            >
                                <Download size={15} />
                                <span>Download Again</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setRearrangeResult(null)}
                                className="pr-secondary-pill-btn"
                            >
                                <ChevronLeft size={14} />
                                <span>Edit Pages</span>
                            </button>
                        </div>
                    </div>

                    <div className="pr-other-tools-section">
                        <div className="pr-other-tools-header">
                            <h3>Other Tools</h3>
                            <button
                                type="button"
                                onClick={() => navigate('/workspace')}
                                className="pr-all-tools-link"
                            >
                                <span>All Tools</span>
                                <ArrowRight size={13} />
                            </button>
                        </div>

                        <div className="pr-other-tools-grid">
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
                                        className="pr-other-tool-card"
                                    >
                                        <span className="pr-other-tool-icon">
                                            {isBusy ? <RotateCw size={16} className="spin" /> : <ToolIcon size={16} strokeWidth={2} />}
                                        </span>
                                        <span className="pr-other-tool-text">
                                            <strong>{tool.label}</strong>
                                            <span>{meta.desc}</span>
                                        </span>
                                        <ArrowRight size={13} className="pr-other-tool-arrow" />
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </section>
            ) : files.length === 0 ? (
                <section className="pr-empty-wrap">
                    <div
                        onClick={() => fileInputRef.current?.click()}
                        onDragOver={handleDragOver}
                        onDragLeave={handleDragLeave}
                        onDrop={handleDropFile}
                        className={`pr-dropzone ${isDraggingOver ? 'is-dragging' : ''}`}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                fileInputRef.current?.click();
                            }
                        }}
                    >
                        <div className="pr-hero-emblem" aria-hidden="true">
                            <div className="pr-paper-card pr-paper-back">
                                <span className="pr-mini-num">2</span>
                                <span className="pr-mini-line" />
                                <span className="pr-mini-line short" />
                            </div>
                            <div className="pr-paper-card pr-paper-front">
                                <span className="pr-mini-num">1</span>
                                <span className="pr-mini-line" />
                                <span className="pr-mini-line short" />
                            </div>
                            <div className="pr-dropzone-icon">
                                <ArrowUpDown size={20} strokeWidth={2} />
                            </div>
                        </div>

                        <h2 className="pr-dropzone-title">
                            Drop PDFs here or <span>browse</span>
                        </h2>
                        <p className="pr-dropzone-sub">
                            Upload one or multiple PDFs to reorder, crop, or rotate locally
                        </p>
                    </div>

                    <div className="pr-capabilities">
                        <div className="pr-cap-item">
                            <Check size={14} strokeWidth={2.2} className="pr-cap-bare-icon is-green" />
                            <div className="pr-cap-text">
                                <h3>Local Privacy</h3>
                            </div>
                        </div>
                        <div className="pr-cap-item">
                            <ArrowUpDown size={14} className="pr-cap-bare-icon is-pink" />
                            <div className="pr-cap-text">
                                <h3>Visual Sort</h3>
                            </div>
                        </div>
                        <div className="pr-cap-item">
                            <Crop size={14} className="pr-cap-bare-icon is-amber" />
                            <div className="pr-cap-text">
                                <h3>Crop &amp; Rotate</h3>
                            </div>
                        </div>
                    </div>
                </section>
            ) : (
                <div
                    className={`rearrange-layout-grid has-files ${isDraggingOver ? 'is-dragging-drop' : ''}`}
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDropFile}
                >
                    <div className="rearrange-main">
                        <section className="pr-file-section">
                            <div className="pr-section-bar">
                                <div className="pr-section-title-group">
                                    <h2 className="pr-section-title">{files.length > 1 ? 'Files' : 'File'}</h2>
                                    <span className="pr-count-badge">{files.length} {files.length === 1 ? 'file' : 'files'} · {pages.length} pages</span>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => fileInputRef.current?.click()}
                                    className="pr-add-pill-btn"
                                >
                                    <Plus size={14} strokeWidth={2.2} />
                                    <span>Add PDF</span>
                                </button>
                            </div>

                            <DndContext
                                sensors={sensors}
                                collisionDetection={closestCenter}
                                onDragStart={handleFileDragStart}
                                onDragEnd={handleFileDragEnd}
                                modifiers={[restrictToHorizontalAxis]}
                            >
                                <div className={`pr-files-well ${activeFileId ? 'is-sorting' : ''}`}>
                                    <SortableContext items={files.map((f) => f.id)} strategy={horizontalListSortingStrategy}>
                                        <div className="pr-files-track">
                                            {files.map((item, fIdx) => (
                                                <SortableRearrangeFileItem
                                                    key={item.id}
                                                    item={item}
                                                    index={fIdx}
                                                    pageCount={pages.filter((p) => p.fileId === item.id).length}
                                                    onRemove={removeFile}
                                                />
                                            ))}
                                        </div>
                                    </SortableContext>
                                </div>
                                <DragOverlay adjustScale={false} dropAnimation={{ duration: 180, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }}>
                                    {activeFileId ? (() => {
                                        const draggedFile = files.find((f) => f.id === activeFileId);
                                        if (!draggedFile) return null;
                                        return (
                                            <div className="pr-file-card dragging" style={{ opacity: 0.94 }}>
                                                <span className="pr-file-index">#</span>
                                                <div className="pr-file-icon"><FileText size={16} /></div>
                                                <div className="pr-file-details">
                                                    <p className="pr-file-name">{draggedFile.name}</p>
                                                    <p className="pr-file-meta">{formatBytesCompact(draggedFile.size)}</p>
                                                </div>
                                            </div>
                                        );
                                    })() : null}
                                </DragOverlay>
                            </DndContext>
                        </section>

                        <section className="pr-preview-section">
                            {loading && (
                                <div className="pr-inline-progress" role="status" aria-live="polite">
                                    <div className="pr-inline-progress-top">
                                        <div className="pr-loader-head">
                                            <span className="pr-loader-emblem" aria-hidden="true">
                                                <FileText size={14} strokeWidth={2.2} />
                                                <span className="pr-loader-scan" />
                                            </span>
                                            <div className="pr-loader-copy">
                                                <span className="pr-loader-title">
                                                    {loadingMeta.title || 'Rendering previews...'}
                                                </span>
                                                {loadingMeta.fileName && (
                                                    <span className="pr-loader-file">{loadingMeta.fileName}</span>
                                                )}
                                            </div>
                                        </div>
                                        <span className="pr-inline-progress-pct">{loadProgress}%</span>
                                    </div>
                                    <div className="pr-inline-track">
                                        <div className="pr-inline-fill" style={{ width: `${Math.max(8, loadProgress)}%` }} />
                                    </div>
                                </div>
                            )}

                            <div className="pr-section-bar">
                                <div className="pr-section-title-group">
                                    <h2 className="pr-section-title">Pages</h2>
                                    <span className="pr-count-badge">{pages.length}</span>
                                </div>
                                <div className="pr-bar-actions">
                                    {deletedHistory.length > 0 && (
                                        <button
                                            type="button"
                                            onClick={handleUndoDelete}
                                            className="pr-undo-inline-btn"
                                            title="Restore deleted page (Ctrl+Z)"
                                        >
                                            <RotateCcw size={12} strokeWidth={2.2} />
                                            <span>Undo</span>
                                        </button>
                                    )}
                                    {pages.length > 1 && (
                                        <button
                                            type="button"
                                            onClick={handleReverseOrder}
                                            className="pr-action-pill-btn"
                                            title="Reverse current page order"
                                        >
                                            <ArrowUpDown size={12} />
                                            <span>Reverse</span>
                                        </button>
                                    )}
                                </div>
                            </div>

                            <div className={`pr-preview-well ${activePageId ? 'is-sorting' : ''}`}>
                                {pages.length === 0 && loading ? (
                                    <div className="pr-pages-track" aria-label="Loading PDF page previews">
                                        {Array.from({ length: Math.min(6, Math.max(3, pendingPageCount || 3)) }).map((_, idx) => (
                                            <div key={`init-skel-${idx}`} className="pr-page-card pr-page-skeleton">
                                                <div className="pr-thumb-box pr-skel-body">
                                                    <span className="pr-skel-box pr-skel-overlay-box" />
                                                    <div className="pr-skel-lines">
                                                        <span />
                                                        <span />
                                                        <span className="short" />
                                                    </div>
                                                </div>
                                                <div className="pr-card-footer">
                                                    <span className="pr-skel-label" />
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                ) : pages.length === 0 ? (
                                    <div className="pr-empty-pages-notice">
                                        <p>All pages deleted.</p>
                                        {deletedHistory.length > 0 && (
                                            <button type="button" onClick={handleRestoreAllDeleted} className="pr-action-pill-btn">
                                                Restore pages
                                            </button>
                                        )}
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
                                            <div className={`pr-pages-track ${activePageId ? 'dragging-active' : ''}`}>
                                                {pages.map((page, index) => (
                                                    <SortableRearrangePageItem
                                                        key={page.id}
                                                        page={page}
                                                        index={index}
                                                        totalPages={pages.length}
                                                        fileNumber={Math.max(1, files.findIndex((f) => f.id === page.fileId) + 1)}
                                                        onDelete={deletePage}
                                                        onSwap={swapPages}
                                                        onPreview={openEditor}
                                                    />
                                                ))}

                                                {loading && Array.from({ length: Math.min(3, Math.max(1, pendingPageCount)) }).map((_, idx) => (
                                                    <div key={`tail-skel-${idx}`} className="pr-page-card pr-page-skeleton">
                                                        <div className="pr-thumb-box pr-skel-body">
                                                            <span className="pr-skel-box pr-skel-overlay-box" />
                                                            <div className="pr-skel-lines">
                                                                <span />
                                                                <span />
                                                                <span className="short" />
                                                            </div>
                                                        </div>
                                                        <div className="pr-card-footer">
                                                            <span className="pr-skel-label" />
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </SortableContext>
                                        <DragOverlay adjustScale={false} dropAnimation={{ duration: 180, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }}>
                                            {activePageId ? (() => {
                                                const draggedIdx = pages.findIndex(p => p.id === activePageId);
                                                const dragged = pages[draggedIdx];
                                                if (!dragged) return null;
                                                return (
                                                    <div style={{ pointerEvents: 'none' }}>
                                                        <div className="pr-page-card dragging" style={{ width: '132px', opacity: 0.92 }}>
                                                            <div className="pr-thumb-box">
                                                                <img
                                                                    src={dragged.thumbnail}
                                                                    alt=""
                                                                    style={{ transform: `rotate(${dragged.rotation || 0}deg)` }}
                                                                />
                                                            </div>
                                                            <div className="pr-card-footer">
                                                                <span className="pr-page-num">P{draggedIdx + 1}</span>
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

                    <aside className="rearrange-sidebar">
                        <div className="pr-summary-card">
                            <div className="pr-summary-head">
                                <h3 className="pr-summary-title">Export</h3>
                                <span className="pr-summary-count">{pages.length} {pages.length === 1 ? 'page' : 'pages'}</span>
                            </div>

                            <div className="pr-summary-grid">
                                <div className="pr-summary-stat">
                                    <span>Pages</span>
                                    <strong>{pages.length}</strong>
                                </div>
                                <div className="pr-summary-stat">
                                    <span>Size</span>
                                    <strong>{formatBytesCompact(files.reduce((acc, f) => acc + (f.size || 0), 0))}</strong>
                                </div>
                            </div>

                            <div className="pr-field-group">
                                <label className="pr-field-label" htmlFor="pr-output-name">File name</label>
                                <div className="pr-filename-row">
                                    <input
                                        id="pr-output-name"
                                        type="text"
                                        value={outputName}
                                        onChange={(e) => setOutputName(e.target.value)}
                                        placeholder="rearranged_document"
                                        className="pr-filename-input"
                                    />
                                    <span className="pr-ext-badge">.pdf</span>
                                </div>
                            </div>

                            <button
                                type="button"
                                className={`pr-export-btn ${processing ? 'is-processing' : ''}`}
                                onClick={handleDownload}
                                disabled={processing || loading || pages.length === 0}
                            >
                                {processing ? (
                                    <>
                                        <RotateCw className="spin" size={15} />
                                        <span>Saving PDF...</span>
                                    </>
                                ) : (
                                    <><Download size={15} /> Save Rearranged PDF</>
                                )}
                            </button>

                            {pages.length === 0 && !loading && (
                                <p className="pr-empty-hint">Keep or restore at least 1 page</p>
                            )}
                        </div>
                    </aside>
                </div>
            )}

            {previewPage && createPortal(
                <div
                    className="pr-editor-overlay"
                    onPointerMove={handleEditorPointerMove}
                    onPointerUp={handleEditorPointerUp}
                >
                    <div className="pr-editor-modal">
                        <div className="pr-editor-layout">
                            <div className="pr-editor-preview-area">
                                <div className="pr-preview-header">
                                    <button type="button" onClick={closeEditor} className="pr-btn-back-main">
                                        <ChevronLeft size={18} />
                                        <span>Back</span>
                                    </button>
                                    <div className="pr-pe-title-group">
                                        <span className="pr-pe-page-title">
                                            Page {Math.max(1, pages.findIndex(p => p.id === previewPage.id) + 1)}
                                        </span>
                                        <span className="pr-pe-page-sub">of {pages.length}</span>
                                    </div>
                                    <div className="pr-header-actions">
                                        <button
                                            type="button"
                                            onClick={applyToAllPages}
                                            className="pr-btn-apply-all-header"
                                        >
                                            Apply to All
                                        </button>
                                        <button type="button" onClick={saveEdit} className="pr-btn-save-top">
                                            Apply
                                        </button>
                                    </div>
                                </div>

                                <div
                                    ref={containerRef}
                                    className="pr-preview-canvas-container"
                                    style={{ overflow: editConfig.zoom > 1 ? 'auto' : 'hidden' }}
                                >
                                    <div
                                        ref={editorImgRef}
                                        className="pr-crop-viewport"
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
                                        <div
                                            className="pr-image-wrapper"
                                            style={{
                                                width: (editConfig.rotation % 180 === 0) ? '100%' : `${viewportSize.displayH}px`,
                                                height: (editConfig.rotation % 180 === 0) ? '100%' : `${viewportSize.displayW}px`,
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                transform: `scale(${editConfig.zoom}) rotate(${editConfig.rotation}deg) scaleX(${editConfig.flipH ? -1 : 1}) scaleY(${editConfig.flipV ? -1 : 1})`,
                                                transition: activeHandle ? 'none' : 'transform 0.3s ease',
                                                position: 'relative'
                                            }}
                                        >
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
                                            <div className="pr-crop-mask-overlay">
                                                <div
                                                    className="pr-crop-selector"
                                                    style={{
                                                        top: `${editConfig.crop.y}%`,
                                                        left: `${editConfig.crop.x}%`,
                                                        width: `${editConfig.crop.w}%`,
                                                        height: `${editConfig.crop.h}%`
                                                    }}
                                                >
                                                    <div className="pr-crop-grid-h h1" />
                                                    <div className="pr-crop-grid-h h2" />
                                                    <div className="pr-crop-grid-v v1" />
                                                    <div className="pr-crop-grid-v v2" />

                                                    <div className="pr-crop-handles">
                                                        <div className="pr-handle tl" onPointerDown={(e) => handleCropPointerDown(e, 'tl')} />
                                                        <div className="pr-handle tr" onPointerDown={(e) => handleCropPointerDown(e, 'tr')} />
                                                        <div className="pr-handle bl" onPointerDown={(e) => handleCropPointerDown(e, 'bl')} />
                                                        <div className="pr-handle br" onPointerDown={(e) => handleCropPointerDown(e, 'br')} />
                                                        <div className="pr-handle t" onPointerDown={(e) => handleCropPointerDown(e, 't')} />
                                                        <div className="pr-handle b" onPointerDown={(e) => handleCropPointerDown(e, 'b')} />
                                                        <div className="pr-handle l" onPointerDown={(e) => handleCropPointerDown(e, 'l')} />
                                                        <div className="pr-handle r" onPointerDown={(e) => handleCropPointerDown(e, 'r')} />
                                                    </div>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>

                            <aside className="pr-editor-sidebar">
                                <div className="pr-sidebar-header">
                                    <h3>Edit Page</h3>
                                    <p>Rotate, flip, or crop page</p>
                                </div>

                                <div className="pr-sidebar-content">
                                    <div className="pr-control-group">
                                        <label>Transform</label>
                                        <div className="pr-tool-grid">
                                            <button
                                                type="button"
                                                onClick={() => setEditConfig(c => ({ ...c, rotation: c.rotation + 90 }))}
                                                className={`pr-sidebar-tool ${editConfig.rotation % 360 !== 0 ? 'is-active' : ''}`}
                                                title="Rotate 90°"
                                            >
                                                <RotateCw size={16} />
                                                <span>Rotate</span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setEditConfig(c => ({ ...c, flipH: !c.flipH }))}
                                                className={`pr-sidebar-tool ${editConfig.flipH ? 'is-active' : ''}`}
                                                title="Flip Horizontal"
                                            >
                                                <FlipHorizontal size={16} />
                                                <span>Flip H</span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setEditConfig(c => ({ ...c, flipV: !c.flipV }))}
                                                className={`pr-sidebar-tool ${editConfig.flipV ? 'is-active' : ''}`}
                                                title="Flip Vertical"
                                            >
                                                <FlipVertical size={16} />
                                                <span>Flip V</span>
                                            </button>
                                        </div>
                                    </div>

                                    <div className="pr-control-group">
                                        <div className="pr-pe-label-row">
                                            <label>Zoom</label>
                                            {editConfig.zoom !== 1 && (
                                                <button type="button" onClick={() => setEditConfig(c => ({ ...c, zoom: 1 }))} className="pr-btn-reset-view">Reset</button>
                                            )}
                                        </div>
                                        <div className="pr-zoom-controls">
                                            <button type="button" onClick={() => setEditConfig(c => ({ ...c, zoom: Math.max(c.zoom - 0.2, 0.5) }))} className="pr-zoom-btn" title="Zoom Out"><ZoomOut size={14} /></button>
                                            <div className="pr-zoom-value">{Math.round(editConfig.zoom * 100)}%</div>
                                            <button type="button" onClick={() => setEditConfig(c => ({ ...c, zoom: Math.min(c.zoom + 0.2, 3) }))} className="pr-zoom-btn" title="Zoom In"><ZoomIn size={14} /></button>
                                        </div>
                                    </div>

                                    <div className="pr-control-group">
                                        <label>Crop</label>
                                        <div className="pr-crop-row">
                                            <button
                                                type="button"
                                                onClick={() => setIsCropping(!isCropping)}
                                                className={`pr-btn-sidebar-action ${isCropping ? 'active' : ''}`}
                                            >
                                                <Crop size={15} />
                                                <span>{isCropping ? 'Done Cropping' : 'Crop Area'}</span>
                                            </button>
                                            {isCropping && (
                                                <button
                                                    type="button"
                                                    onClick={() => setEditConfig(c => ({ ...c, crop: { x: 0, y: 0, w: 100, h: 100 } }))}
                                                    className="pr-btn-reset-crop"
                                                >
                                                    Reset Crop
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                <div className="pr-sidebar-footer">
                                    <button
                                        type="button"
                                        onClick={applyToAllPages}
                                        className="pr-btn-sidebar-cancel"
                                    >
                                        <Copy size={14} />
                                        <span>All Pages</span>
                                    </button>
                                    <button type="button" onClick={saveEdit} className="pr-btn-sidebar-save">
                                        Apply Changes
                                    </button>
                                </div>
                            </aside>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {error && createPortal(
                <div className="error-toast">
                    <AlertCircle color="#ef4444" size={20} />
                    <span>{error}</span>
                    <button onClick={() => setError(null)} className="toast-close-btn"><X size={18} /></button>
                </div>,
                document.body
            )}

            {success && createPortal(
                <div className="success-toast">
                    <Check color="white" size={20} />
                    <span>{success}</span>
                </div>,
                document.body
            )}

            {!rearrangeResult && deletedHistory.length > 0 && createPortal(
                <div className="pr-undo-dock" role="status" aria-live="polite">
                    <div className="pr-undo-dock-info">
                        <span className="pr-undo-dock-icon">
                            <RotateCcw size={13} strokeWidth={2.2} />
                        </span>
                        <span className="pr-undo-dock-text">
                            {deletedHistory.length === 1
                                ? `Removed Page ${deletedHistory[0].page.pageNumber}`
                                : `${deletedHistory.length} pages deleted`}
                        </span>
                    </div>
                    <div className="pr-undo-dock-actions">
                        <button type="button" onClick={handleUndoDelete} className="pr-undo-dock-btn primary">
                            Undo
                        </button>
                        {deletedHistory.length > 1 && (
                            <button type="button" onClick={handleRestoreAllDeleted} className="pr-undo-dock-btn subtle">
                                Restore all
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={dismissUndoHistory}
                            className="pr-undo-dock-close"
                            aria-label="Dismiss undo notice"
                            title="Dismiss"
                        >
                            <X size={13} />
                        </button>
                    </div>
                </div>,
                document.body
            )}

            <style>{`
                /* Rearrange PDF - Workspace Pink Depth UI Palette */
                .pdf-rearrange-container {
                    min-height: 100vh;
                    min-height: 100svh;
                    display: flex;
                    flex-direction: column;
                    padding-top: 0.75rem;
                    padding-bottom: 3.5rem;
                    --pr-depth-card: 0 10px 26px -14px rgba(15, 23, 42, 0.14), 0 4px 12px -6px rgba(236, 72, 153, 0.14), inset 0 1px 0 #ffffff;
                    --pr-depth-inset-lg: inset 0 4px 10px rgba(236, 72, 153, 0.1), inset 0 -1px 0 rgba(255, 255, 255, 0.88);
                    --pr-depth-inset-sm: inset 0 2px 5px rgba(236, 72, 153, 0.08);
                }

                .pr-header {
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
                .pr-header-left { display: flex; align-items: center; gap: 0.5rem; min-width: 0; }
                .pr-bare-back-btn {
                    width: 30px; height: 30px; padding: 0; border: none; border-radius: 999px;
                    background: transparent; color: #334155; display: inline-flex; align-items: center; justify-content: center;
                    cursor: pointer; flex-shrink: 0; transition: transform 0.16s ease, color 0.16s ease;
                }
                .pr-bare-back-btn:hover { color: #ec4899; transform: translateX(-1px); }
                .pr-header-brand { display: inline-flex; align-items: center; gap: 0.45rem; min-width: 0; }
                .pr-brand-icon { color: #ec4899; flex-shrink: 0; }
                .pr-title {
                    font-size: 1.05rem; font-weight: 550; color: #0f172a; margin: 0; line-height: 1.2;
                    letter-spacing: -0.015em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
                }
                .pr-bare-clear-btn {
                    display: inline-flex; align-items: center; gap: 0.28rem; padding: 0.25rem 0.2rem;
                    border: none; background: transparent; color: #ec4899; font-size: 0.78rem; font-weight: 500;
                    cursor: pointer; flex-shrink: 0; transition: opacity 0.16s ease, transform 0.16s ease;
                }
                .pr-bare-clear-btn:hover { opacity: 0.8; transform: translateY(-1px); }

                /* Empty State Dropzone */
                .pr-empty-wrap { width: 100%; max-width: 660px; margin: auto; display: flex; flex-direction: column; gap: 1rem; }
                .pr-dropzone {
                    position: relative; height: 164px;
                    border: 1.5px dashed rgba(236, 72, 153, 0.3); border-radius: 22px;
                    background: linear-gradient(135deg, rgb(254, 240, 247) 0%, rgb(252, 224, 238) 52%, rgb(254, 235, 245) 100%);
                    display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center;
                    padding: 1.15rem 1.25rem; cursor: pointer;
                    box-shadow: var(--pr-depth-inset-lg), 0 12px 26px -16px rgba(236, 72, 153, 0.26);
                    transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.2s ease, box-shadow 0.2s ease;
                    overflow: hidden;
                }
                .pr-dropzone::before {
                    content: ''; position: absolute; inset: 8px; border-radius: 16px;
                    border: 1px dashed rgba(236, 72, 153, 0.14); pointer-events: none;
                }
                .pr-dropzone:hover, .pr-dropzone.is-dragging {
                    transform: translateY(-2px); border-color: #ec4899;
                    box-shadow: var(--pr-depth-inset-lg), 0 18px 34px -14px rgba(236, 72, 153, 0.32);
                }
                .pr-hero-emblem { position: relative; width: 82px; height: 50px; display: flex; align-items: center; justify-content: center; margin-bottom: 0.65rem; }
                .pr-paper-card {
                    position: absolute; width: 30px; height: 38px; border-radius: 6px; background: #ffffff;
                    border: 1px solid rgba(236, 72, 153, 0.18); box-shadow: 0 6px 14px -6px rgba(15, 23, 42, 0.16);
                    padding: 4px; display: flex; flex-direction: column; gap: 3px;
                    transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
                }
                .pr-paper-back { transform: translate(-18px, 3px) rotate(-13deg); opacity: 0.9; }
                .pr-paper-front { transform: translate(18px, 3px) rotate(13deg); opacity: 0.94; }
                .pr-mini-num { font-size: 0.52rem; font-weight: 550; color: #ec4899; line-height: 1; }
                .pr-mini-line { display: block; height: 3px; width: 100%; border-radius: 2px; background: #e2e8f0; }
                .pr-mini-line.short { width: 65%; }
                .pr-dropzone:hover .pr-paper-back, .pr-dropzone.is-dragging .pr-paper-back { transform: translate(-22px, 0) rotate(-17deg); }
                .pr-dropzone:hover .pr-paper-front, .pr-dropzone.is-dragging .pr-paper-front { transform: translate(22px, 0) rotate(17deg); }
                .pr-dropzone-icon {
                    position: relative; z-index: 2; width: 44px; height: 44px; border-radius: 13px;
                    background: linear-gradient(135deg, #f472b6 0%, #ec4899 100%); color: #ffffff;
                    border: 1px solid rgba(255, 255, 255, 0.35);
                    box-shadow: 0 8px 18px -6px rgba(236, 72, 153, 0.38), inset 0 1px 0 rgba(255, 255, 255, 0.32);
                    display: flex; align-items: center; justify-content: center;
                    transition: transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1);
                }
                .pr-dropzone:hover .pr-dropzone-icon, .pr-dropzone.is-dragging .pr-dropzone-icon { transform: translateY(-3px) scale(1.05); }
                .pr-dropzone-title { font-size: 1rem; font-weight: 550; color: #0f172a; margin: 0 0 0.2rem; line-height: 1.3; position: relative; z-index: 2; }
                .pr-dropzone-title span { color: #ec4899; }
                .pr-dropzone-sub { font-size: 0.78rem; font-weight: 450; color: #475569; margin: 0; line-height: 1.4; position: relative; z-index: 2; }

                .pr-capabilities { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.5rem; width: 100%; }
                .pr-cap-item {
                    display: inline-flex; align-items: center; justify-content: center; gap: 0.38rem; padding: 0.42rem 0.55rem;
                    background: linear-gradient(180deg, #ffffff 0%, rgb(254, 245, 250) 100%);
                    border: 1px solid rgba(236, 72, 153, 0.14); border-radius: 999px;
                    box-shadow: 0 4px 10px -6px rgba(236, 72, 153, 0.14), inset 0 1px 0 #ffffff; min-width: 0;
                }
                .pr-cap-bare-icon { flex-shrink: 0; }
                .pr-cap-bare-icon.is-green { color: #10b981; }
                .pr-cap-bare-icon.is-pink { color: #ec4899; }
                .pr-cap-bare-icon.is-amber { color: #f59e0b; }
                .pr-cap-text { min-width: 0; }
                .pr-cap-text h3 { font-size: 0.72rem; font-weight: 500; color: #334155; margin: 0; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

                /* Section Bars & Action Pills */
                .pr-section-bar { display: flex; align-items: center; justify-content: space-between; gap: 0.65rem; margin-bottom: 0.6rem; }
                .pr-section-title-group { display: flex; align-items: center; gap: 0.45rem; min-width: 0; }
                .pr-section-title { margin: 0; font-size: 0.86rem; font-weight: 550; color: #0f172a; }
                .pr-count-badge {
                    font-size: 0.68rem; font-weight: 550; color: #ec4899;
                    background: rgba(236, 72, 153, 0.1); padding: 0.15rem 0.52rem; border-radius: 999px;
                }
                @keyframes prAddBorderSpin {
                    to { transform: translate(-50%, -50%) rotate(360deg); }
                }
                .pr-add-pill-btn {
                    position: relative;
                    display: inline-flex;
                    align-items: center;
                    gap: 0.3rem;
                    padding: 0.38rem 0.84rem;
                    border-radius: 999px;
                    border: none;
                    background: transparent;
                    color: #ec4899;
                    font-size: 0.72rem;
                    font-weight: 600;
                    cursor: pointer;
                    overflow: hidden;
                    isolation: isolate;
                    touch-action: manipulation;
                    box-shadow: 0 3px 10px -2px rgba(236, 72, 153, 0.24);
                    transition: transform 0.15s ease, box-shadow 0.15s ease;
                }
                .pr-add-pill-btn::before {
                    content: '';
                    position: absolute;
                    left: 50%;
                    top: 50%;
                    width: 185%;
                    aspect-ratio: 1 / 1;
                    background: conic-gradient(
                        from 0deg,
                        rgba(236, 72, 153, 0.14) 0deg,
                        rgba(236, 72, 153, 0.18) 115deg,
                        #f472b6 165deg,
                        #ec4899 200deg,
                        #f9a8d4 240deg,
                        rgba(236, 72, 153, 0.18) 285deg,
                        rgba(236, 72, 153, 0.14) 360deg
                    );
                    transform: translate(-50%, -50%) rotate(0deg);
                    animation: prAddBorderSpin 2.6s linear infinite;
                    z-index: -2;
                }
                .pr-add-pill-btn::after {
                    content: '';
                    position: absolute;
                    inset: 1.5px;
                    border-radius: 999px;
                    background: linear-gradient(135deg, #fdf2f8 0%, #fce7f3 100%);
                    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.92);
                    z-index: -1;
                }
                .pr-add-pill-btn:hover { transform: translateY(-1px); box-shadow: 0 6px 14px -2px rgba(236, 72, 153, 0.3); }

                .pr-bar-actions { display: flex; align-items: center; gap: 0.35rem; }
                .pr-undo-inline-btn, .pr-action-pill-btn {
                    display: inline-flex; align-items: center; gap: 0.28rem; padding: 0.28rem 0.65rem;
                    border-radius: 999px; border: 1px solid rgba(236, 72, 153, 0.22); background: #ffffff;
                    color: #ec4899; font-size: 0.7rem; font-weight: 550; cursor: pointer;
                    box-shadow: 0 3px 8px -4px rgba(236, 72, 153, 0.2); transition: transform 0.15s ease, background 0.15s ease;
                }
                .pr-undo-inline-btn:hover, .pr-action-pill-btn:hover { background: rgb(254, 245, 250); transform: translateY(-1px); }

                .pr-file-section { margin-top: 0.15rem; }
                .pr-preview-section { margin-top: 1.2rem; }

                .pr-files-well {
                    background: linear-gradient(135deg, rgb(254, 240, 247) 0%, rgb(252, 224, 238) 52%, rgb(254, 235, 245) 100%);
                    border: 1.5px solid rgba(236, 72, 153, 0.16); border-radius: 18px; padding: 0.62rem;
                    box-shadow: var(--pr-depth-inset-lg);
                    overflow-x: auto; overflow-y: hidden; -webkit-overflow-scrolling: touch;
                    scroll-snap-type: x proximity; scrollbar-width: thin; scrollbar-color: rgba(236, 72, 153, 0.25) transparent;
                }
                .pr-files-well.is-sorting { scroll-snap-type: none; touch-action: none; overflow-x: hidden; }
                .pr-files-track {
                    display: flex; flex-direction: row; flex-wrap: nowrap; gap: 0.62rem;
                    width: max-content; min-width: 100%; touch-action: pan-x pan-y;
                }
                .pr-file-card {
                    flex: 0 0 218px; width: 218px; scroll-snap-align: start;
                    display: flex; align-items: center; gap: 0.45rem; padding: 0.56rem 0.7rem;
                    background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.08);
                    border-left: 3px solid #ec4899; border-radius: 0;
                    box-shadow: 0 6px 14px -8px rgba(15, 23, 42, 0.12), inset 0 1px 0 #ffffff;
                    box-sizing: border-box; cursor: grab;
                    touch-action: pan-x pan-y; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none;
                }
                .pr-file-card.dragging { border-color: #f472b6; box-shadow: 0 14px 28px rgba(236, 72, 153, 0.2); cursor: grabbing; }
                .pr-file-drag-handle { display: inline-flex; align-items: center; color: #94a3b8; flex-shrink: 0; }
                .pr-file-index { font-size: 0.65rem; font-weight: 600; color: #94a3b8; flex-shrink: 0; }
                .pr-file-icon { color: #ec4899; display: flex; align-items: center; flex-shrink: 0; }
                .pr-file-details { flex: 1; min-width: 0; }
                .pr-file-name { font-size: 0.78rem; font-weight: 550; color: #0f172a; margin: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .pr-file-meta { font-size: 0.66rem; font-weight: 450; color: #64748b; margin: 0.08rem 0 0; }
                .pr-file-remove-btn {
                    width: 24px; height: 24px; border-radius: 999px; border: none; background: transparent;
                    color: #94a3b8; display: flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0;
                    transition: color 0.15s ease, background 0.15s ease;
                }
                .pr-file-remove-btn:hover { color: #ec4899; background: rgba(236, 72, 153, 0.1); }

                /* Scanning Progress Banner */
                .pr-inline-progress {
                    background: linear-gradient(135deg, #ffffff 0%, rgb(254, 245, 250) 55%, rgb(252, 232, 243) 100%);
                    border: 1px solid rgba(236, 72, 153, 0.18); border-radius: 16px; padding: 0.72rem 0.92rem;
                    margin-bottom: 0.85rem; box-shadow: 0 10px 22px -12px rgba(236, 72, 153, 0.2), inset 0 1px 0 #ffffff;
                    animation: prPageEnter 0.24s cubic-bezier(0.22, 1, 0.36, 1);
                }
                .pr-inline-progress-top { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; margin-bottom: 0.55rem; }
                .pr-loader-head { display: flex; align-items: center; gap: 0.62rem; min-width: 0; flex: 1; }
                .pr-loader-emblem {
                    position: relative; width: 30px; height: 30px; border-radius: 9px;
                    background: rgba(236, 72, 153, 0.1); border: 1px solid rgba(236, 72, 153, 0.18);
                    color: #ec4899; display: flex; align-items: center; justify-content: center; flex-shrink: 0;
                    overflow: hidden; animation: prPulseRing 1.9s ease-in-out infinite;
                }
                .pr-loader-scan {
                    position: absolute; left: 2px; right: 2px; height: 2px; border-radius: 999px;
                    background: linear-gradient(90deg, transparent 0%, #ec4899 50%, transparent 100%);
                    box-shadow: 0 0 6px rgba(236, 72, 153, 0.6); animation: prScanBeam 1.25s ease-in-out infinite;
                }
                .pr-loader-copy { display: flex; flex-direction: column; min-width: 0; gap: 0.06rem; }
                .pr-loader-title { font-size: 0.76rem; font-weight: 550; color: #0f172a; line-height: 1.25; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .pr-loader-file { font-size: 0.67rem; font-weight: 450; color: #64748b; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .pr-inline-progress-pct {
                    font-size: 0.72rem; font-weight: 600; font-variant-numeric: tabular-nums; color: #ec4899;
                    background: rgba(255, 255, 255, 0.9); border: 1px solid rgba(236, 72, 153, 0.16);
                    padding: 0.18rem 0.52rem; border-radius: 999px; box-shadow: inset 0 1px 0 #ffffff; flex-shrink: 0;
                }
                .pr-inline-track {
                    width: 100%; height: 7px; border-radius: 999px; background: rgba(236, 72, 153, 0.12);
                    box-shadow: inset 0 1px 2px rgba(236, 72, 153, 0.12); overflow: hidden; position: relative;
                }
                .pr-inline-fill {
                    height: 100%; border-radius: 999px; background: linear-gradient(90deg, #f9a8d4 0%, #f472b6 45%, #ec4899 100%);
                    transition: width 0.24s cubic-bezier(0.22, 1, 0.36, 1); position: relative; overflow: hidden;
                }
                .pr-inline-fill::after {
                    content: ''; position: absolute; inset: 0;
                    background: linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.65) 50%, transparent 100%);
                    transform: translateX(-100%); animation: prProgressFlow 1.2s ease-in-out infinite;
                }
                @keyframes prScanBeam { 0%, 100% { top: 4px; opacity: 0.35; } 50% { top: calc(100% - 6px); opacity: 1; } }
                @keyframes prPulseRing { 0%, 100% { box-shadow: 0 0 0 0 rgba(236, 72, 153, 0.22); } 50% { box-shadow: 0 0 0 5px rgba(236, 72, 153, 0); } }
                @keyframes prProgressFlow { 0% { transform: translateX(-100%); } 100% { transform: translateX(180%); } }
                @keyframes prPageEnter { 0% { opacity: 0; transform: translateY(10px) scale(0.96); } 100% { opacity: 1; transform: translateY(0) scale(1); } }
                @keyframes prShimmerSlide { 0% { background-position: -200% 0; } 100% { background-position: 200% 0; } }

                /* Horizontal Single-Row Swipeable Pages Well */
                .pr-preview-well {
                    background: linear-gradient(135deg, rgb(254, 240, 247) 0%, rgb(252, 224, 238) 52%, rgb(254, 235, 245) 100%);
                    border: 1.5px solid rgba(236, 72, 153, 0.16); border-radius: 18px; padding: 0.78rem;
                    box-shadow: var(--pr-depth-inset-lg); overflow-x: auto; overflow-y: hidden;
                    -webkit-overflow-scrolling: touch; scroll-snap-type: x proximity;
                    scrollbar-width: thin; scrollbar-color: rgba(236, 72, 153, 0.25) transparent;
                }
                .pr-preview-well.is-sorting { scroll-snap-type: none; touch-action: none; overflow-x: hidden; }
                .pr-preview-well::-webkit-scrollbar { height: 6px; }
                .pr-preview-well::-webkit-scrollbar-track { background: rgba(255, 255, 255, 0.55); border-radius: 999px; }
                .pr-preview-well::-webkit-scrollbar-thumb { background: rgba(236, 72, 153, 0.25); border-radius: 999px; }
                .pr-preview-well::-webkit-scrollbar-thumb:hover { background: #ec4899; }

                .pr-pages-track {
                    display: flex; flex-direction: row; flex-wrap: nowrap; gap: 0.75rem;
                    width: max-content; min-width: 100%; align-items: stretch; touch-action: pan-x pan-y;
                }

                .pr-page-card {
                    flex: 0 0 132px; width: 132px; scroll-snap-align: start; background: #ffffff;
                    border: 1px solid rgba(15, 23, 42, 0.09); border-radius: 0;
                    display: flex; flex-direction: column; position: relative;
                    transition: box-shadow 0.2s ease, border-color 0.2s ease;
                    box-shadow: 0 6px 16px -8px rgba(15, 23, 42, 0.12), inset 0 1px 0 #ffffff;
                    overflow: hidden; cursor: grab;
                    touch-action: pan-x pan-y; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none;
                    animation: prPageEnter 0.26s cubic-bezier(0.22, 1, 0.36, 1);
                }
                .pr-page-card:hover { box-shadow: 0 10px 22px -10px rgba(236, 72, 153, 0.22); border-color: rgba(236, 72, 153, 0.34); }
                .pr-page-card.dragging { box-shadow: 0 16px 32px -8px rgba(236, 72, 153, 0.26); border-color: #f472b6; opacity: 0.96; cursor: grabbing; }

                .pr-page-skeleton { cursor: default; pointer-events: none; }
                .pr-skel-overlay-box { position: absolute; top: 6px; right: 6px; }
                .pr-skel-box { width: 18px; height: 18px; border-radius: 5px; background: #e2e8f0; }
                .pr-skel-body { background: linear-gradient(90deg, #f8fafc 25%, #fdf2f8 50%, #f8fafc 75%); background-size: 200% 100%; animation: prShimmerSlide 1.35s infinite linear; }
                .pr-skel-lines { width: 68%; display: flex; flex-direction: column; gap: 6px; }
                .pr-skel-lines span { display: block; height: 5px; border-radius: 999px; background: rgba(148, 163, 184, 0.25); }
                .pr-skel-lines span.short { width: 58%; }
                .pr-skel-label { width: 32px; height: 9px; border-radius: 999px; background: #e2e8f0; }

                .pr-empty-pages-notice {
                    width: 100%; padding: 2rem 1rem; text-align: center; color: #64748b;
                    font-size: 0.82rem; font-weight: 500; display: flex; flex-direction: column; align-items: center; gap: 0.6rem;
                }
                .pr-empty-pages-notice p { margin: 0; }

                .pr-card-header {
                    padding: 0.34rem 0.44rem; display: flex; align-items: center; justify-content: space-between;
                    background: #ffffff; border-bottom: 1px solid rgba(15, 23, 42, 0.06); z-index: 10;
                }
                .pr-page-drag-handle {
                    display: inline-flex; align-items: center; gap: 3px; flex: 1; min-width: 0;
                }
                .pr-source-badge {
                    background: rgba(236, 72, 153, 0.1); color: #ec4899; font-size: 0.58rem; font-weight: 600;
                    padding: 1.5px 6px; max-width: 65px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; border-radius: 999px;
                }
                .pr-page-delete-btn {
                    width: 20px; height: 20px;
                    border-radius: 6px; border: 1px solid rgba(236, 72, 153, 0.18);
                    background: rgba(253, 242, 248, 0.96); color: #ec4899;
                    display: flex; align-items: center; justify-content: center; padding: 0; cursor: pointer;
                    transition: all 0.16s ease;
                }
                .pr-page-delete-btn:hover {
                    background: linear-gradient(135deg, #f472b6 0%, #ec4899 100%); color: #ffffff; border-color: transparent;
                }

                .pr-thumb-box {
                    flex: 1; display: flex; align-items: center; justify-content: center;
                    background: #f8fafc; padding: 0.22rem; aspect-ratio: 1 / 1.18;
                    position: relative; overflow: hidden; cursor: zoom-in; touch-action: pan-x pan-y;
                }
                .pr-thumb-box img { max-width: 100%; max-height: 100%; box-shadow: 0 3px 10px rgba(15, 23, 42, 0.08); display: block; transition: transform 0.2s ease; }
                .pr-edited-dot {
                    position: absolute; right: 6px; bottom: 6px; z-index: 12; width: 7px; height: 7px;
                    border-radius: 999px; background: #ec4899; box-shadow: 0 0 0 2px #ffffff;
                }

                .pr-card-footer {
                    padding: 0.3rem 0.42rem; background: #ffffff; border-top: 1px solid rgba(15, 23, 42, 0.06);
                    display: flex; align-items: center; justify-content: space-between; gap: 0.2rem;
                }
                .pr-footer-actions { display: inline-flex; align-items: center; gap: 0.18rem; }
                .pr-mini-action {
                    background: none; border: none; color: #64748b; padding: 2px; cursor: pointer;
                    display: inline-flex; align-items: center; justify-content: center; border-radius: 5px; transition: all 0.15s ease;
                }
                .pr-mini-action:hover:not(:disabled) { color: #ec4899; background: rgba(236, 72, 153, 0.08); }
                .pr-mini-action:disabled { opacity: 0.28; cursor: default; pointer-events: none; }
                .pr-page-num { color: #475569; font-weight: 600; font-size: 0.64rem; white-space: nowrap; }
                .pr-edit-icon-btn {
                    width: 24px; height: 24px; padding: 0; border-radius: 7px;
                    border: 1px solid rgba(236, 72, 153, 0.18); background: rgba(253, 242, 248, 0.94); color: #ec4899;
                    display: inline-flex; align-items: center; justify-content: center; cursor: pointer; transition: all 0.16s ease;
                }
                .pr-edit-icon-btn:hover {
                    background: linear-gradient(135deg, #f472b6 0%, #ec4899 100%); color: #ffffff; border-color: transparent;
                }

                /* Export Sidebar & Responsive Grid */
                .rearrange-layout-grid {
                    display: grid; grid-template-columns: 1fr; gap: 1.2rem; align-items: start;
                    max-width: 100%; overflow: hidden;
                }
                .rearrange-main { max-width: 100%; overflow: hidden; min-width: 0; }
                .rearrange-sidebar { min-width: 0; width: 100%; }
                @media (min-width: 960px) {
                    .rearrange-layout-grid.has-files { grid-template-columns: minmax(0, 1fr) 295px; }
                }

                .pr-summary-card {
                    background: linear-gradient(180deg, #ffffff 0%, rgb(254, 248, 251) 100%);
                    border: 1px solid rgba(236, 72, 153, 0.16); border-radius: 20px; padding: 1.1rem;
                    box-shadow: var(--pr-depth-card); position: sticky; top: 3.4rem; width: 100%; box-sizing: border-box;
                }
                .pr-summary-head { display: flex; align-items: baseline; justify-content: space-between; gap: 0.5rem; margin-bottom: 0.72rem; }
                .pr-summary-title { font-size: 0.92rem; font-weight: 550; margin: 0; color: #0f172a; }
                .pr-summary-count { font-size: 0.7rem; font-weight: 500; color: #64748b; }

                .pr-summary-grid {
                    display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.45rem;
                    padding: 0.58rem; border-radius: 14px;
                    background: linear-gradient(135deg, rgb(254, 240, 247) 0%, rgb(252, 224, 238) 100%);
                    box-shadow: var(--pr-depth-inset-sm); margin-bottom: 0.9rem;
                }
                .pr-summary-stat { display: flex; flex-direction: column; align-items: center; gap: 0.1rem; min-width: 0; }
                .pr-summary-stat span { font-size: 0.62rem; font-weight: 500; color: #64748b; }
                .pr-summary-stat strong { font-size: 0.8rem; font-weight: 600; color: #0f172a; }

                .pr-field-group { margin-bottom: 0.9rem; }
                .pr-field-label { display: block; font-size: 0.7rem; font-weight: 500; color: #475569; margin-bottom: 0.35rem; }
                .pr-filename-row { display: flex; align-items: center; gap: 0.4rem; }
                .pr-filename-input {
                    flex: 1; min-width: 0; padding: 0.5rem 0.68rem; font-size: 0.78rem; font-weight: 500;
                    border: 1px solid rgba(15, 23, 42, 0.12); border-radius: 11px; outline: none;
                    color: #0f172a; background: #ffffff; box-sizing: border-box;
                    transition: border-color 0.16s ease, box-shadow 0.16s ease;
                }
                .pr-filename-input:focus { border-color: #ec4899; box-shadow: 0 0 0 3px rgba(236, 72, 153, 0.12); }
                .pr-ext-badge {
                    font-size: 0.68rem; font-weight: 550; color: #ec4899; background: rgba(236, 72, 153, 0.1);
                    padding: 0.4rem 0.55rem; border-radius: 10px; flex-shrink: 0;
                }

                .pr-export-btn {
                    width: 100%; border: none; padding: 0.74rem 1rem; font-weight: 550;
                    display: flex; align-items: center; justify-content: center; gap: 7px;
                    cursor: pointer; transition: all 0.2s ease; font-size: 0.82rem; border-radius: 999px; color: #ffffff;
                    background: linear-gradient(135deg, #f472b6 0%, #ec4899 100%);
                    box-shadow: 0 8px 18px -6px rgba(236, 72, 153, 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.32);
                }
                .pr-export-btn:hover:not(:disabled) {
                    transform: translateY(-1px);
                    box-shadow: 0 10px 22px -6px rgba(236, 72, 153, 0.44), inset 0 1px 0 rgba(255, 255, 255, 0.32);
                }
                .pr-export-btn:disabled { opacity: 0.45; cursor: not-allowed; background: #cbd5e1 !important; box-shadow: none !important; color: #64748b !important; }
                .pr-export-btn.is-processing { opacity: 0.96 !important; background: linear-gradient(135deg, #f472b6 0%, #ec4899 100%) !important; color: #ffffff !important; position: relative; overflow: hidden; cursor: wait; }
                .pr-export-btn.is-processing::after {
                    content: ''; position: absolute; inset: 0;
                    background: linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.36) 50%, transparent 100%);
                    transform: translateX(-100%); animation: prProgressFlow 1.1s ease-in-out infinite;
                }
                .pr-empty-hint { margin: 0.45rem 0 0; font-size: 0.69rem; font-weight: 500; color: #ec4899; text-align: center; }

                /* Light Depth UI Page Editor Modal */
                body.body-editor-active .nav-header,
                body.body-editor-active .bottom-nav,
                body.body-editor-active .floating-help-btn { display: none !important; }

                .pr-editor-overlay {
                    position: fixed; inset: 0; background: rgba(15, 23, 42, 0.42); backdrop-filter: blur(10px);
                    display: flex; align-items: center; justify-content: center; z-index: 10000; padding: 0; overflow: hidden;
                }
                .pr-editor-modal { width: 100%; height: 100%; background: #f8fafc; display: flex; flex-direction: column; animation: prPageEnter 0.22s ease; }
                .pr-editor-layout { display: flex; flex: 1; min-height: 0; width: 100%; }
                .pr-editor-preview-area {
                    flex: 1; display: flex; flex-direction: column;
                    background: linear-gradient(135deg, #f8fafc 0%, rgb(254, 245, 250) 100%);
                    position: relative; overflow: hidden; min-height: 0;
                }
                .pr-preview-header {
                    display: flex; padding: 0.65rem 1.2rem; background: rgba(255, 255, 255, 0.94); backdrop-filter: blur(12px);
                    border-bottom: 1px solid rgba(15, 23, 42, 0.08); align-items: center; justify-content: space-between; gap: 0.75rem; z-index: 100;
                }
                .pr-btn-back-main {
                    display: inline-flex; align-items: center; gap: 0.25rem; background: transparent; border: none; border-radius: 999px;
                    padding: 0.35rem 0.5rem 0.35rem 0.2rem; color: #334155; font-weight: 550; cursor: pointer; font-size: 0.82rem;
                    transition: color 0.16s ease, transform 0.16s ease;
                }
                .pr-btn-back-main:hover { color: #ec4899; transform: translateX(-1px); }
                .pr-pe-title-group { display: inline-flex; align-items: baseline; gap: 0.35rem; }
                .pr-pe-page-title { font-weight: 600; color: #0f172a; font-size: 0.9rem; }
                .pr-pe-page-sub { font-size: 0.76rem; font-weight: 450; color: #64748b; }
                .pr-header-actions { display: flex; gap: 0.45rem; align-items: center; }
                .pr-btn-apply-all-header {
                    background: rgba(253, 242, 248, 0.95); color: #ec4899; border: 1px solid rgba(236, 72, 153, 0.24);
                    padding: 0.38rem 0.8rem; border-radius: 999px; font-weight: 550; cursor: pointer; font-size: 0.75rem;
                    transition: transform 0.15s ease;
                }
                .pr-btn-apply-all-header:hover { transform: translateY(-1px); }
                .pr-btn-save-top {
                    background: linear-gradient(135deg, #f472b6 0%, #ec4899 100%); color: #ffffff; border: none;
                    padding: 0.4rem 0.95rem; border-radius: 999px; font-weight: 550; cursor: pointer; font-size: 0.76rem;
                    box-shadow: 0 6px 14px -6px rgba(236, 72, 153, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.32);
                }

                .pr-preview-canvas-container {
                    flex: 1; padding: 1.75rem; display: flex; align-items: center; justify-content: center; overflow: hidden;
                    background: linear-gradient(135deg, #f8fafc 0%, rgb(254, 245, 250) 100%);
                    background-image: radial-gradient(rgba(148, 163, 184, 0.24) 1px, transparent 1px);
                    background-size: 20px 20px; min-height: 0;
                }
                .pr-crop-viewport { max-width: 100%; max-height: 100%; box-shadow: 0 22px 46px -14px rgba(15, 23, 42, 0.22); border: 1px solid rgba(15, 23, 42, 0.08); }
                .pr-crop-viewport img { background: #ffffff; border-radius: 0; }

                .pr-editor-sidebar {
                    width: 296px; background: #ffffff; border-left: 1px solid rgba(15, 23, 42, 0.08);
                    display: flex; flex-direction: column; z-index: 10; box-shadow: -8px 0 24px -16px rgba(15, 23, 42, 0.12);
                }
                .pr-sidebar-header { padding: 1rem 1.2rem; border-bottom: 1px solid rgba(15, 23, 42, 0.06); }
                .pr-sidebar-header h3 { margin: 0; font-size: 0.92rem; font-weight: 600; color: #0f172a; }
                .pr-sidebar-header p { margin: 0.2rem 0 0; font-size: 0.72rem; color: #64748b; font-weight: 450; }
                .pr-sidebar-content { flex: 1; padding: 1.15rem 1.2rem; overflow-y: auto; display: flex; flex-direction: column; gap: 1.25rem; }
                .pr-control-group { display: flex; flex-direction: column; gap: 0.5rem; }
                .pr-control-group label { font-size: 0.7rem; font-weight: 550; color: #475569; }
                .pr-pe-label-row { display: flex; align-items: center; justify-content: space-between; }
                .pr-tool-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.48rem; }
                .pr-sidebar-tool {
                    display: flex; flex-direction: column; align-items: center; gap: 0.35rem; padding: 0.7rem 0.35rem;
                    background: #f8fafc; border: 1px solid rgba(15, 23, 42, 0.08); border-radius: 13px; color: #334155;
                    cursor: pointer; transition: all 0.18s ease;
                }
                .pr-sidebar-tool:hover, .pr-sidebar-tool.is-active { background: rgba(253, 242, 248, 0.98); border-color: rgba(236, 72, 153, 0.35); color: #ec4899; }
                .pr-sidebar-tool span { font-size: 0.68rem; font-weight: 550; color: inherit; }

                .pr-zoom-controls { display: flex; align-items: center; background: #f8fafc; border: 1px solid rgba(15, 23, 42, 0.08); border-radius: 13px; padding: 0.25rem; }
                .pr-zoom-btn {
                    width: 32px; height: 32px; border: none; background: #ffffff; border-radius: 10px; color: #334155;
                    cursor: pointer; display: flex; align-items: center; justify-content: center; box-shadow: 0 2px 6px -2px rgba(15, 23, 42, 0.1);
                    transition: all 0.16s ease;
                }
                .pr-zoom-btn:hover { background: linear-gradient(135deg, #f472b6 0%, #ec4899 100%); color: #ffffff; }
                .pr-zoom-value { flex: 1; text-align: center; font-size: 0.8rem; font-weight: 600; font-variant-numeric: tabular-nums; color: #0f172a; }
                .pr-btn-reset-view { background: transparent; border: none; font-size: 0.68rem; color: #ec4899; font-weight: 550; cursor: pointer; padding: 0; }

                .pr-crop-row { display: flex; flex-direction: column; gap: 0.45rem; }
                .pr-btn-sidebar-action {
                    display: flex; align-items: center; justify-content: center; gap: 0.45rem; padding: 0.62rem 0.75rem;
                    background: #f8fafc; border: 1px solid rgba(15, 23, 42, 0.08); border-radius: 13px; font-weight: 550; color: #334155;
                    cursor: pointer; font-size: 0.76rem; transition: all 0.18s ease;
                }
                .pr-btn-sidebar-action:hover { border-color: rgba(236, 72, 153, 0.35); color: #ec4899; background: rgba(253, 242, 248, 0.95); }
                .pr-btn-sidebar-action.active { background: linear-gradient(135deg, #f472b6 0%, #ec4899 100%); border-color: transparent; color: #ffffff; box-shadow: 0 6px 14px -6px rgba(236, 72, 153, 0.42); }
                .pr-btn-reset-crop { background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.1); padding: 0.48rem 0.75rem; border-radius: 11px; font-size: 0.72rem; color: #475569; font-weight: 550; cursor: pointer; width: 100%; }
                .pr-btn-reset-crop:hover { border-color: rgba(236, 72, 153, 0.32); color: #ec4899; }

                .pr-sidebar-footer { padding: 0.9rem 1.2rem; border-top: 1px solid rgba(15, 23, 42, 0.06); display: flex; gap: 0.55rem; background: #ffffff; }
                .pr-btn-sidebar-cancel {
                    flex: 1; background: rgba(253, 242, 248, 0.95); color: #ec4899; border: 1px solid rgba(236, 72, 153, 0.24);
                    padding: 0.65rem 0.75rem; border-radius: 999px; font-weight: 550; cursor: pointer; font-size: 0.76rem;
                    display: inline-flex; align-items: center; justify-content: center; gap: 0.32rem;
                }
                .pr-btn-sidebar-save {
                    flex: 1.25; background: linear-gradient(135deg, #f472b6 0%, #ec4899 100%); color: #ffffff; border: none;
                    padding: 0.65rem 0.85rem; border-radius: 999px; font-weight: 550; cursor: pointer; font-size: 0.76rem;
                    box-shadow: 0 6px 14px -6px rgba(236, 72, 153, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.32);
                }

                .pr-crop-mask-overlay { position: absolute; inset: 0; background: rgba(15, 23, 42, 0.48); pointer-events: none; z-index: 10; }
                .pr-crop-selector { position: absolute; border: 1.5px solid #ec4899; box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.6), inset 0 0 10px rgba(0, 0, 0, 0.18); background: transparent; pointer-events: auto; }
                .pr-crop-grid-h { position: absolute; left: 0; right: 0; height: 1px; border-top: 1px dashed rgba(255, 255, 255, 0.55); pointer-events: none; }
                .pr-crop-grid-h.h1 { top: 33.33%; }
                .pr-crop-grid-h.h2 { top: 66.66%; }
                .pr-crop-grid-v { position: absolute; top: 0; bottom: 0; width: 1px; border-left: 1px dashed rgba(255, 255, 255, 0.55); pointer-events: none; }
                .pr-crop-grid-v.v1 { left: 33.33%; }
                .pr-crop-grid-v.v2 { left: 66.66%; }
                .pr-handle { position: absolute; z-index: 20; touch-action: none; transition: transform 0.1s; }
                .pr-handle.tl { top: -3px; left: -3px; width: 18px; height: 18px; border-top: 3px solid #ec4899; border-left: 3px solid #ec4899; cursor: nwse-resize; }
                .pr-handle.tr { top: -3px; right: -3px; width: 18px; height: 18px; border-top: 3px solid #ec4899; border-right: 3px solid #ec4899; cursor: nesw-resize; }
                .pr-handle.bl { bottom: -3px; left: -3px; width: 18px; height: 18px; border-bottom: 3px solid #ec4899; border-left: 3px solid #ec4899; cursor: nesw-resize; }
                .pr-handle.br { bottom: -3px; right: -3px; width: 18px; height: 18px; border-bottom: 3px solid #ec4899; border-right: 3px solid #ec4899; cursor: nwse-resize; }
                .pr-handle.t { top: -4px; left: 50%; transform: translateX(-50%); width: 24px; height: 8px; background: #ec4899; border: 1.5px solid white; border-radius: 4px; cursor: ns-resize; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25); }
                .pr-handle.b { bottom: -4px; left: 50%; transform: translateX(-50%); width: 24px; height: 8px; background: #ec4899; border: 1.5px solid white; border-radius: 4px; cursor: ns-resize; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25); }
                .pr-handle.l { left: -4px; top: 50%; transform: translateY(-50%); width: 8px; height: 24px; background: #ec4899; border: 1.5px solid white; border-radius: 4px; cursor: ew-resize; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25); }
                .pr-handle.r { right: -4px; top: 50%; transform: translateY(-50%); width: 8px; height: 24px; background: #ec4899; border: 1.5px solid white; border-radius: 4px; cursor: ew-resize; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25); }

                @media (max-width: 1024px) { .pr-editor-sidebar { width: 272px; } }
                @media (max-width: 900px) {
                    .pr-editor-layout { flex-direction: column; height: 100%; }
                    .pr-editor-preview-area { flex: 1; min-height: 0; }
                    .pr-preview-header { padding: 0.6rem 0.9rem; }
                    .pr-header-actions { display: none; }
                    .pr-preview-canvas-container { padding: 0.75rem; }
                    .pr-editor-sidebar {
                        width: 100%; height: auto; border-left: none; border-top: 1px solid rgba(15, 23, 42, 0.08);
                        border-radius: 20px 20px 0 0; box-shadow: 0 -8px 28px -12px rgba(15, 23, 42, 0.14);
                        padding: 0.85rem 0.95rem calc(env(safe-area-inset-bottom, 0px) + 0.85rem);
                    }
                    .pr-sidebar-header { display: none; }
                    .pr-sidebar-content { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.75rem; padding: 0; overflow: visible; }
                    .pr-sidebar-content .pr-control-group:nth-child(2) { grid-column: span 2; }
                    .pr-tool-grid { display: flex; gap: 0.35rem; }
                    .pr-sidebar-tool { flex: 1; padding: 0.45rem 0.35rem; flex-direction: row; justify-content: center; gap: 0; }
                    .pr-sidebar-tool span { display: none; }
                    .pr-sidebar-footer { margin-top: 0.75rem; padding: 0.65rem 0 0; }
                }

                /* Floating Undo Dock */
                .pr-undo-dock {
                    position: fixed; left: 50%; bottom: 1.35rem; transform: translateX(-50%); z-index: 1200;
                    display: flex; align-items: center; justify-content: space-between; gap: 0.8rem;
                    max-width: calc(100vw - 1.5rem); padding: 0.5rem 0.55rem 0.5rem 0.78rem; border-radius: 999px;
                    background: rgba(255, 255, 255, 0.96); backdrop-filter: blur(14px);
                    border: 1px solid rgba(236, 72, 153, 0.22);
                    box-shadow: 0 14px 32px -10px rgba(15, 23, 42, 0.22), 0 6px 16px -8px rgba(236, 72, 153, 0.22), inset 0 1px 0 #ffffff;
                    animation: prPageEnter 0.22s cubic-bezier(0.22, 1, 0.36, 1);
                }
                .pr-undo-dock-info { display: flex; align-items: center; gap: 0.45rem; min-width: 0; }
                .pr-undo-dock-icon { width: 24px; height: 24px; border-radius: 999px; background: rgba(236, 72, 153, 0.1); color: #ec4899; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
                .pr-undo-dock-text { font-size: 0.76rem; font-weight: 550; color: #0f172a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .pr-undo-dock-actions { display: flex; align-items: center; gap: 0.32rem; flex-shrink: 0; }
                .pr-undo-dock-btn { border: none; border-radius: 999px; padding: 0.34rem 0.72rem; font-size: 0.72rem; font-weight: 550; cursor: pointer; white-space: nowrap; transition: transform 0.15s ease; }
                .pr-undo-dock-btn.primary { background: linear-gradient(135deg, #f472b6 0%, #ec4899 100%); color: #ffffff; box-shadow: 0 4px 10px -4px rgba(236, 72, 153, 0.4); }
                .pr-undo-dock-btn.subtle { background: rgba(236, 72, 153, 0.1); color: #ec4899; }
                .pr-undo-dock-btn:hover { transform: translateY(-1px); }
                .pr-undo-dock-close { width: 24px; height: 24px; border-radius: 999px; border: none; background: transparent; color: #64748b; display: flex; align-items: center; justify-content: center; cursor: pointer; padding: 0; }

                /* Post-Download Completion & Other Tools */
                .pr-complete-wrap { width: 100%; max-width: 720px; margin: 0.75rem auto 0; display: flex; flex-direction: column; gap: 1.5rem; animation: prPageEnter 0.28s cubic-bezier(0.22, 1, 0.36, 1); }
                .pr-complete-card {
                    background: linear-gradient(180deg, #ffffff 0%, rgb(254, 248, 251) 100%);
                    border: 1px solid rgba(236, 72, 153, 0.16); border-radius: 22px; padding: 1.35rem;
                    box-shadow: var(--pr-depth-card); display: flex; flex-direction: column; gap: 1rem;
                }
                .pr-complete-top { display: flex; flex-direction: column; align-items: flex-start; gap: 0.45rem; }
                .pr-complete-badge {
                    display: inline-flex; align-items: center; gap: 0.35rem; padding: 0.28rem 0.72rem; border-radius: 999px;
                    background: #ecfdf5; border: 1px solid rgba(16, 185, 129, 0.22); color: #059669; font-size: 0.72rem; font-weight: 550;
                }
                .pr-complete-heading { margin: 0; font-size: 1.12rem; font-weight: 600; color: #0f172a; letter-spacing: -0.015em; }
                .pr-final-file-well {
                    background: linear-gradient(135deg, rgb(254, 240, 247) 0%, rgb(252, 224, 238) 52%, rgb(254, 235, 245) 100%);
                    border: 1px solid rgba(236, 72, 153, 0.16); border-radius: 16px; padding: 0.85rem; box-shadow: var(--pr-depth-inset-lg);
                }
                .pr-final-file-row {
                    background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.08); border-radius: 0; padding: 0.7rem 0.85rem;
                    display: flex; align-items: center; gap: 0.85rem; box-shadow: 0 6px 14px -8px rgba(15, 23, 42, 0.12);
                }
                .pr-final-thumb {
                    width: 44px; height: 58px; border: 1px solid rgba(15, 23, 42, 0.1); border-radius: 0; background: #f8fafc;
                    display: flex; align-items: center; justify-content: center; overflow: hidden; flex-shrink: 0;
                }
                .pr-final-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
                .pr-final-meta-col { min-width: 0; flex: 1; }
                .pr-final-filename { margin: 0 0 0.22rem; font-size: 0.92rem; font-weight: 600; color: #0f172a; word-break: break-word; }
                .pr-final-specs { margin: 0; font-size: 0.74rem; font-weight: 450; color: #64748b; }
                .pr-complete-actions { display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap; }
                .pr-download-again-btn { flex: 1; min-width: 170px; }
                .pr-secondary-pill-btn {
                    display: inline-flex; align-items: center; justify-content: center; gap: 0.32rem; padding: 0.72rem 1.05rem;
                    border-radius: 999px; border: 1px solid rgba(15, 23, 42, 0.12); background: #ffffff; color: #334155;
                    font-size: 0.8rem; font-weight: 550; cursor: pointer; transition: all 0.18s ease;
                }
                .pr-secondary-pill-btn:hover { border-color: rgba(236, 72, 153, 0.35); color: #ec4899; }

                .pr-other-tools-section { display: flex; flex-direction: column; gap: 0.72rem; }
                .pr-other-tools-header { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
                .pr-other-tools-header h3 { margin: 0; font-size: 0.9rem; font-weight: 550; color: #0f172a; }
                .pr-all-tools-link { display: inline-flex; align-items: center; gap: 0.28rem; border: none; background: transparent; color: #ec4899; font-size: 0.76rem; font-weight: 550; cursor: pointer; padding: 0.2rem 0.1rem; }
                .pr-other-tools-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(195px, 1fr)); gap: 0.65rem; }
                .pr-other-tool-card {
                    display: flex; align-items: center; gap: 0.65rem; padding: 0.72rem 0.85rem; background: #ffffff;
                    border: 1px solid rgba(15, 23, 42, 0.08); border-radius: 16px;
                    box-shadow: 0 6px 16px -10px rgba(15, 23, 42, 0.12), inset 0 1px 0 #ffffff; cursor: pointer; text-align: left;
                    transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
                }
                .pr-other-tool-card:hover:not(:disabled) { transform: translateY(-2px); border-color: rgba(236, 72, 153, 0.3); box-shadow: 0 10px 22px -10px rgba(236, 72, 153, 0.22); }
                .pr-other-tool-card:disabled { opacity: 0.6; cursor: wait; }
                .pr-other-tool-icon { width: 34px; height: 34px; border-radius: 10px; background: rgba(236, 72, 153, 0.1); color: #ec4899; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
                .pr-other-tool-text { display: flex; flex-direction: column; min-width: 0; flex: 1; }
                .pr-other-tool-text strong { font-size: 0.78rem; font-weight: 550; color: #0f172a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .pr-other-tool-text span { font-size: 0.67rem; font-weight: 450; color: #64748b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .pr-other-tool-arrow { color: #94a3b8; flex-shrink: 0; }

                .error-toast {
                    position: fixed; bottom: 2rem; left: 50%; transform: translateX(-50%); background: #ffffff;
                    padding: 0.85rem 1.35rem; border-radius: 14px; box-shadow: 0 20px 40px rgba(15, 23, 42, 0.14);
                    display: flex; align-items: center; gap: 10px; z-index: 10000; border: 1px solid #fee2e2; font-size: 0.82rem;
                }
                .success-toast {
                    position: fixed; bottom: 2rem; left: 50%; transform: translateX(-50%); color: #ffffff;
                    padding: 0.78rem 1.35rem; border-radius: 999px; display: flex; align-items: center; gap: 10px;
                    z-index: 10000; font-size: 0.82rem; font-weight: 550; box-shadow: 0 20px 40px rgba(15, 23, 42, 0.2); background: #0f172a;
                }
                .toast-close-btn { background: none; border: none; color: #94a3b8; cursor: pointer; }
                .spin { animation: spin 1s linear infinite; }
                @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }

                @media (max-width: 768px) {
                    .pdf-rearrange-container { padding-top: 0 !important; padding-bottom: 5.5rem !important; }
                    .pr-header { margin: 0 -0.75rem 0.85rem; padding: calc(env(safe-area-inset-top, 0px) + 0.65rem) 0.75rem 0.65rem; }
                    .pr-title { font-size: 0.94rem; }
                    .pr-dropzone { height: 148px; }
                    .pr-cap-item { padding: 0.38rem 0.42rem; gap: 0.3rem; }
                    .pr-cap-text h3 { font-size: 0.66rem; }
                    .pr-files-well { padding: 0.55rem; border-radius: 16px; }
                    .pr-preview-section { margin-top: 0.95rem; }
                    .pr-preview-well { padding: 0.65rem; border-radius: 16px; }
                    .pr-page-card { flex: 0 0 120px; width: 120px; border-radius: 0; }
                    .pr-summary-card { position: static; margin-top: 0.25rem; padding: 1rem; }
                    .pr-complete-card { padding: 1rem; border-radius: 18px; }
                    .pr-other-tools-grid { grid-template-columns: 1fr; }
                    .pr-undo-dock { bottom: calc(env(safe-area-inset-bottom, 0px) + 4.9rem); width: max-content; padding: 0.45rem 0.5rem 0.45rem 0.7rem; gap: 0.55rem; }
                }
            `}</style>
        </main>
    );
};

export default PdfRearrange;
