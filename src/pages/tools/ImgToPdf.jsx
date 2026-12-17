import SEO from '../../components/SEO';
import { buildToolStructuredData } from '../../utils/seoSchemas';
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
    FileText, Download, ArrowRight,
    X, RotateCw, RotateCcw, Trash2,
    ChevronLeft, ChevronRight, AlertCircle,
    Plus, FileImage, Check,
    Eye, Minimize2, Droplets, Lock, Unlock
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PDFDocument } from 'pdf-lib';
import {
    formatBytesCompact,
    buildMergedOutputFilename
} from '../../utils/pdfMergeHelpers';
import {
    getChainTargets,
    setHandoffFiles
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

const SortableImageItem = ({
    imgObj,
    index,
    totalCount,
    onSwap,
    onRotate,
    onDelete
}) => {
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging
    } = useSortable({ id: imgObj.id });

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

    return (
        <div
            ref={setNodeRef}
            style={style}
            className="itp-image-card"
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
                className="itp-shift-btn left"
                title="Move Backward"
            >
                <ChevronLeft size={13} />
            </button>

            <button
                type="button"
                disabled={index === totalCount - 1}
                onClick={(e) => {
                    e.stopPropagation();
                    onSwap(index, index + 1);
                }}
                onPointerDown={preventDrag}
                onMouseDown={preventDrag}
                onTouchStart={preventDrag}
                className="itp-shift-btn right"
                title="Move Forward"
            >
                <ChevronRight size={13} />
            </button>

            <div className="itp-thumb-box">
                <button
                    type="button"
                    className="itp-card-delete-btn"
                    onClick={(e) => {
                        e.stopPropagation();
                        onDelete(imgObj.id);
                    }}
                    onPointerDown={preventDrag}
                    onMouseDown={preventDrag}
                    onTouchStart={preventDrag}
                    aria-label={`Remove image ${index + 1}`}
                    title="Delete image"
                >
                    <Trash2 size={11} strokeWidth={2.2} />
                </button>

                <img
                    src={imgObj.preview}
                    alt={`Image ${index + 1}`}
                    draggable={false}
                    style={{
                        transform: `rotate(${imgObj.rotation || 0}deg)`
                    }}
                />
            </div>

            <div className="itp-card-footer">
                <span className="itp-page-num">P{index + 1}</span>
                <button
                    type="button"
                    className="itp-rotate-icon-btn"
                    onClick={(e) => {
                        e.stopPropagation();
                        onRotate(imgObj.id);
                    }}
                    onPointerDown={preventDrag}
                    onMouseDown={preventDrag}
                    onTouchStart={preventDrag}
                    aria-label={`Rotate image ${index + 1} 90 degrees`}
                    title="Rotate 90°"
                >
                    <RotateCw size={12} strokeWidth={2.2} />
                </button>
            </div>
        </div>
    );
};

const ImgToPdf = () => {
    const navigate = useNavigate();
    const [images, setImages] = useState([]);
    const [pageSize, setPageSize] = useState('fit'); // 'fit' | 'a4' | 'letter'
    const [orientation, setOrientation] = useState('auto'); // 'auto' | 'portrait' | 'landscape'
    const [margin, setMargin] = useState('none'); // 'none' | 'small' | 'medium'
    const [outputName, setOutputName] = useState('images_converted');
    const [processing, setProcessing] = useState(false);
    const [genStatus, setGenStatus] = useState('');
    const [activeDragId, setActiveDragId] = useState(null);
    const [isDraggingOver, setIsDraggingOver] = useState(false);
    const [pdfResult, setPdfResult] = useState(null);
    const [handoffBusyId, setHandoffBusyId] = useState(null);
    const [deletedHistory, setDeletedHistory] = useState([]);
    const [error, setError] = useState(null);
    const [success, setSuccess] = useState(null);

    const fileInputRef = useRef(null);
    const previewUrlsRef = useRef(new Set());
    const resultUrlRef = useRef(null);
    const undoTimerRef = useRef(null);
    const imagesRef = useRef(images);
    imagesRef.current = images;

    const MAX_UNDO_HISTORY = 15;

    const sensors = useSensors(
        useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
        useSensor(TouchSensor, { activationConstraint: { delay: 140, tolerance: 8 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
    );

    const clearUndoTimer = () => {
        if (undoTimerRef.current) {
            clearTimeout(undoTimerRef.current);
            undoTimerRef.current = null;
        }
    };

    const revokeResultUrl = () => {
        if (resultUrlRef.current && typeof URL?.revokeObjectURL === 'function') {
            URL.revokeObjectURL(resultUrlRef.current);
            resultUrlRef.current = null;
        }
    };

    const revokeOrphanPreviews = (entries, liveImages) => {
        if (typeof URL?.revokeObjectURL !== 'function' || !Array.isArray(entries)) return;
        for (const entry of entries) {
            const url = entry?.item?.preview;
            if (!url) continue;
            if (!liveImages.some((img) => img.preview === url)) {
                URL.revokeObjectURL(url);
                previewUrlsRef.current.delete(url);
            }
        }
    };

    useEffect(() => {
        const urls = previewUrlsRef.current;
        return () => {
            clearUndoTimer();
            if (typeof URL?.revokeObjectURL === 'function') {
                for (const u of urls) {
                    URL.revokeObjectURL(u);
                }
            }
            urls.clear();
            revokeResultUrl();
        };
    }, []);

    const isImageFile = (f) => {
        if (!f) return false;
        if (typeof f.type === 'string' && f.type.toLowerCase().startsWith('image/')) return true;
        return /\.(png|jpe?g|webp|bmp|gif)$/i.test(String(f.name || ''));
    };

    const appendImageFiles = (rawList) => {
        const selectedFiles = Array.from(rawList || []);
        const validImages = selectedFiles.filter(isImageFile);

        if (validImages.length < selectedFiles.length) {
            setError("Some files were skipped. Only PNG, JPG, and WebP images are supported.");
        } else {
            setError(null);
        }

        if (validImages.length === 0) return;

        const batchPrefix = `${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 7)}`;
        const newEntries = validImages.map((file, idx) => {
            const preview = URL.createObjectURL(file);
            previewUrlsRef.current.add(preview);
            return {
                id: `img-${batchPrefix}-${idx}`,
                file,
                name: file.name,
                size: file.size,
                preview,
                rotation: 0
            };
        });

        setPdfResult(null);
        setImages((prev) => [...prev, ...newEntries]);
    };

    const handleFileSelect = (e) => {
        appendImageFiles(e.target?.files);
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const handleDragOver = (e) => {
        e.preventDefault();
        if (!isDraggingOver) setIsDraggingOver(true);
    };

    const handleDragLeave = (e) => {
        e.preventDefault();
        setIsDraggingOver(false);
    };

    const handleDropFiles = (e) => {
        e.preventDefault();
        setIsDraggingOver(false);
        if (e.dataTransfer?.files?.length) {
            appendImageFiles(e.dataTransfer.files);
        }
    };

    const swapImages = (index1, index2) => {
        if (index1 < 0 || index1 >= images.length || index2 < 0 || index2 >= images.length) return;
        setImages((prev) => {
            const next = [...prev];
            const temp = next[index1];
            next[index1] = next[index2];
            next[index2] = temp;
            return next;
        });
    };

    const rotateImage = (id) => {
        setImages((prev) => prev.map((img) => (
            img.id === id ? { ...img, rotation: (img.rotation + 90) % 360 } : img
        )));
    };

    const scheduleUndoAutoDismiss = useCallback(() => {
        clearUndoTimer();
        undoTimerRef.current = setTimeout(() => {
            setDeletedHistory((prev) => {
                if (prev.length > 0) revokeOrphanPreviews(prev, imagesRef.current);
                return [];
            });
            undoTimerRef.current = null;
        }, 9000);
    }, []);

    const dismissUndoHistory = useCallback(() => {
        clearUndoTimer();
        setDeletedHistory((prev) => {
            if (prev.length > 0) revokeOrphanPreviews(prev, imagesRef.current);
            return [];
        });
    }, []);

    const deleteImage = (id) => {
        const index = images.findIndex((img) => img.id === id);
        if (index === -1) return;

        const targetItem = images[index];
        const nextImages = images.filter((img) => img.id !== id);
        setImages(nextImages);

        setDeletedHistory((prev) => {
            const nextHistory = [...prev, { item: targetItem, index }];
            if (nextHistory.length > MAX_UNDO_HISTORY) {
                const evicted = nextHistory.slice(0, nextHistory.length - MAX_UNDO_HISTORY);
                revokeOrphanPreviews(evicted, nextImages);
                return nextHistory.slice(nextHistory.length - MAX_UNDO_HISTORY);
            }
            return nextHistory;
        });

        scheduleUndoAutoDismiss();
    };

    const handleUndoDelete = useCallback(() => {
        if (deletedHistory.length === 0) return;

        const lastEntry = deletedHistory[deletedHistory.length - 1];
        const remaining = deletedHistory.slice(0, -1);

        setImages((prev) => {
            if (prev.some((img) => img.id === lastEntry.item.id)) return prev;
            const idx = Math.max(0, Math.min(lastEntry.index, prev.length));
            return [...prev.slice(0, idx), lastEntry.item, ...prev.slice(idx)];
        });
        setDeletedHistory(remaining);

        if (remaining.length > 0) scheduleUndoAutoDismiss();
        else clearUndoTimer();
    }, [deletedHistory, scheduleUndoAutoDismiss]);

    const handleRestoreAllDeleted = useCallback(() => {
        if (deletedHistory.length === 0) return;
        setImages((prev) => {
            let next = [...prev];
            for (let i = deletedHistory.length - 1; i >= 0; i--) {
                const entry = deletedHistory[i];
                if (!next.some((img) => img.id === entry.item.id)) {
                    const idx = Math.max(0, Math.min(entry.index, next.length));
                    next = [...next.slice(0, idx), entry.item, ...next.slice(idx)];
                }
            }
            return next;
        });
        clearUndoTimer();
        setDeletedHistory([]);
    }, [deletedHistory]);

    useEffect(() => {
        const handleUndoShortcut = (e) => {
            if (pdfResult || deletedHistory.length === 0) return;
            const targetTag = e.target?.tagName?.toLowerCase();
            if (targetTag === 'input' || targetTag === 'textarea' || e.target?.isContentEditable) return;
            if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
                e.preventDefault();
                handleUndoDelete();
            }
        };
        window.addEventListener('keydown', handleUndoShortcut);
        return () => window.removeEventListener('keydown', handleUndoShortcut);
    }, [deletedHistory.length, handleUndoDelete, pdfResult]);

    const handleDragStart = (e) => setActiveDragId(e.active.id);
    const handleDragEnd = (e) => {
        const { active, over } = e;
        if (over && active.id !== over.id) {
            setImages((prev) => {
                const oldIndex = prev.findIndex((i) => i.id === active.id);
                const newIndex = prev.findIndex((i) => i.id === over.id);
                return arrayMove(prev, oldIndex, newIndex);
            });
        }
        setActiveDragId(null);
    };

    const loadImageElement = (src) => new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Failed to decode image'));
        el.src = src;
    });

    const handleGeneratePdf = async () => {
        if (images.length === 0 || processing) return;

        setProcessing(true);
        setGenStatus(`Converting 1/${images.length}...`);
        setError(null);
        setSuccess(null);

        const sharedCanvas = document.createElement('canvas');
        const sharedCtx = sharedCanvas.getContext('2d', { alpha: false });

        try {
            const pdfDoc = await PDFDocument.create();

            for (let i = 0; i < images.length; i++) {
                const imgObj = images[i];
                setGenStatus(`Converting ${i + 1}/${images.length}...`);

                const imgEl = await loadImageElement(imgObj.preview);
                const rot = ((imgObj.rotation || 0) % 360 + 360) % 360;
                const swapped = rot === 90 || rot === 270;

                const outW = swapped ? imgEl.naturalHeight : imgEl.naturalWidth;
                const outH = swapped ? imgEl.naturalWidth : imgEl.naturalHeight;

                sharedCanvas.width = Math.max(1, outW);
                sharedCanvas.height = Math.max(1, outH);
                sharedCtx.fillStyle = '#ffffff';
                sharedCtx.fillRect(0, 0, sharedCanvas.width, sharedCanvas.height);

                sharedCtx.save();
                sharedCtx.translate(sharedCanvas.width / 2, sharedCanvas.height / 2);
                if (rot !== 0) {
                    sharedCtx.rotate((rot * Math.PI) / 180);
                }
                sharedCtx.drawImage(imgEl, -imgEl.naturalWidth / 2, -imgEl.naturalHeight / 2);
                sharedCtx.restore();

                const jpegBlob = await new Promise((resolve, reject) => {
                    sharedCanvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Encoding failed'))), 'image/jpeg', 0.9);
                });
                const jpegBytes = await jpegBlob.arrayBuffer();
                const embeddedImage = await pdfDoc.embedJpg(jpegBytes);

                let pageWidth = embeddedImage.width;
                let pageHeight = embeddedImage.height;

                if (pageSize === 'a4') {
                    pageWidth = 595.28;
                    pageHeight = 841.89;
                } else if (pageSize === 'letter') {
                    pageWidth = 612;
                    pageHeight = 792;
                }

                if (pageSize !== 'fit') {
                    const isLandscapeImg = embeddedImage.width > embeddedImage.height;
                    const forceLandscape = orientation === 'landscape' || (orientation === 'auto' && isLandscapeImg);
                    const forcePortrait = orientation === 'portrait' || (orientation === 'auto' && !isLandscapeImg);

                    if ((forceLandscape && pageWidth < pageHeight) || (forcePortrait && pageWidth > pageHeight)) {
                        const temp = pageWidth;
                        pageWidth = pageHeight;
                        pageHeight = temp;
                    }
                }

                const page = pdfDoc.addPage([pageWidth, pageHeight]);
                const m = margin === 'small' ? 12 : margin === 'medium' ? 24 : 0;
                const availableWidth = pageWidth - 2 * m;
                const availableHeight = pageHeight - 2 * m;

                const scale = Math.min(availableWidth / embeddedImage.width, availableHeight / embeddedImage.height);
                const drawWidth = embeddedImage.width * scale;
                const drawHeight = embeddedImage.height * scale;

                page.drawImage(embeddedImage, {
                    x: m + (availableWidth - drawWidth) / 2,
                    y: m + (availableHeight - drawHeight) / 2,
                    width: drawWidth,
                    height: drawHeight
                });
            }

            setGenStatus('Finalizing PDF...');
            const pdfBytes = await pdfDoc.save();
            const finalFileName = buildMergedOutputFilename(outputName, 'images_converted');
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

            setPdfResult({
                fileName: finalFileName,
                blob,
                downloadUrl: url,
                sizeBytes: pdfBytes.byteLength,
                pageCount: images.length,
                previewThumb: images[0]?.preview || null
            });

            setSuccess("Images converted into PDF cleanly!");
            setTimeout(() => setSuccess(null), 3000);
        } catch (err) {
            console.error("PDF Compiling Error:", err);
            setError("Failed to compile PDF. Ensure all uploaded images are valid.");
        } finally {
            setProcessing(false);
            setGenStatus('');
        }
    };

    const handleDownloadAgain = () => {
        if (!pdfResult?.downloadUrl) return;
        const link = document.createElement('a');
        link.href = pdfResult.downloadUrl;
        link.download = pdfResult.fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const handleSendToTool = async (tool) => {
        if (!pdfResult?.blob || handoffBusyId) return;
        setHandoffBusyId(tool.id);
        try {
            const outFile = new File([pdfResult.blob], pdfResult.fileName, {
                type: 'application/pdf',
                lastModified: Date.now()
            });
            setHandoffFiles([outFile], 'img-to-pdf');
            navigate(`${tool.route}?handoff=1`);
        } catch {
            setError('Failed to open tool with generated PDF.');
        } finally {
            setHandoffBusyId(null);
        }
    };

    const reset = () => {
        clearUndoTimer();
        if (typeof URL?.revokeObjectURL === 'function') {
            for (const u of previewUrlsRef.current) {
                URL.revokeObjectURL(u);
            }
        }
        previewUrlsRef.current.clear();
        revokeResultUrl();
        setDeletedHistory([]);
        setPdfResult(null);
        setImages([]);
        setError(null);
        setSuccess(null);
    };

    const chainTools = getChainTargets('img-to-pdf', 1);
    const TOOL_CARD_META = {
        'pdf-viewer': { icon: Eye, desc: 'Read & annotate' },
        'pdf-compressor': { icon: Minimize2, desc: 'Reduce file size' },
        'pdf-watermark': { icon: Droplets, desc: 'Add text or stamp' },
        'pdf-protect': { icon: Lock, desc: 'Set password lock' },
        'pdf-unlock': { icon: Unlock, desc: 'Remove security' }
    };

    const totalInputBytes = images.reduce((sum, img) => sum + (img.size || 0), 0);

    return (
        <main className="container pop-in img-to-pdf-container">
            <SEO
                title="Convert Image to PDF - JPG/PNG to PDF Free"
                description="Transform your photos, scans, and images (JPG, PNG, WebP) into a clean, high-quality PDF document online. Drag, sort, and convert free on Noteground."
                canonicalPath="/workspace/img-to-pdf"
                structuredData={buildToolStructuredData({
                    name: 'Convert Image to PDF - JPG/PNG to PDF Free',
                    description: 'Transform your photos, scans, and images (JPG, PNG, WebP) into a clean, high-quality PDF document online. Drag, sort, and convert free on Noteground.',
                    path: '/workspace/img-to-pdf'
                })}
            />

            <header className="itp-header">
                <div className="itp-header-left">
                    <button
                        type="button"
                        onClick={() => (pdfResult ? setPdfResult(null) : navigate('/workspace'))}
                        className="itp-bare-back-btn"
                        aria-label={pdfResult ? 'Back to Editor' : 'Back to Workspace'}
                        title="Back"
                    >
                        <ChevronLeft size={20} strokeWidth={2.1} />
                    </button>
                    <div className="itp-header-brand">
                        <FileImage size={17} strokeWidth={2} className="itp-brand-icon" />
                        <h1 className="itp-title">Image to PDF</h1>
                    </div>
                </div>

                {images.length > 0 && (
                    <button
                        type="button"
                        onClick={reset}
                        className="itp-bare-clear-btn"
                        title="Clear All"
                    >
                        <X size={14} strokeWidth={2.1} />
                        <span>{pdfResult ? 'New PDF' : 'Clear'}</span>
                    </button>
                )}
            </header>

            <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileSelect}
                multiple
                accept="image/*"
                style={{ display: 'none' }}
            />

            {pdfResult ? (
                <section className="itp-complete-wrap" aria-label="PDF Ready">
                    <div className="itp-complete-card">
                        <div className="itp-complete-top">
                            <span className="itp-complete-badge">
                                <Check size={13} strokeWidth={2.5} />
                                <span>Download Complete</span>
                            </span>
                            <h2 className="itp-complete-heading">Your PDF is ready</h2>
                        </div>

                        <div className="itp-final-file-well">
                            <div className="itp-final-file-row">
                                <div className="itp-final-thumb">
                                    {pdfResult.previewThumb ? (
                                        <img src={pdfResult.previewThumb} alt={`${pdfResult.fileName} cover`} />
                                    ) : (
                                        <FileText size={20} color="#10b981" />
                                    )}
                                </div>
                                <div className="itp-final-meta-col">
                                    <p className="itp-final-filename">{pdfResult.fileName}</p>
                                    <p className="itp-final-specs">
                                        {pdfResult.pageCount} {pdfResult.pageCount === 1 ? 'page' : 'pages'} · {formatBytesCompact(pdfResult.sizeBytes)}
                                    </p>
                                </div>
                            </div>
                        </div>

                        <div className="itp-complete-actions">
                            <button
                                type="button"
                                onClick={handleDownloadAgain}
                                className="itp-export-btn itp-download-again-btn"
                            >
                                <Download size={15} />
                                <span>Download Again</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setPdfResult(null)}
                                className="itp-secondary-pill-btn"
                            >
                                <ChevronLeft size={14} />
                                <span>Edit Images</span>
                            </button>
                        </div>
                    </div>

                    <div className="itp-other-tools-section">
                        <div className="itp-other-tools-header">
                            <h3>Other Tools</h3>
                            <button
                                type="button"
                                onClick={() => navigate('/workspace')}
                                className="itp-all-tools-link"
                            >
                                <span>All Tools</span>
                                <ArrowRight size={13} />
                            </button>
                        </div>

                        <div className="itp-other-tools-grid">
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
                                        className="itp-other-tool-card"
                                    >
                                        <span className="itp-other-tool-icon">
                                            {isBusy ? <RotateCw size={16} className="spin" /> : <ToolIcon size={16} strokeWidth={2} />}
                                        </span>
                                        <span className="itp-other-tool-text">
                                            <strong>{tool.label}</strong>
                                            <span>{meta.desc}</span>
                                        </span>
                                        <ArrowRight size={13} className="itp-other-tool-arrow" />
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </section>
            ) : images.length === 0 ? (
                <section className="itp-empty-wrap">
                    <div
                        onClick={() => fileInputRef.current?.click()}
                        onDragOver={handleDragOver}
                        onDragLeave={handleDragLeave}
                        onDrop={handleDropFiles}
                        className={`itp-dropzone ${isDraggingOver ? 'is-dragging' : ''}`}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                fileInputRef.current?.click();
                            }
                        }}
                    >
                        <div className="itp-hero-emblem" aria-hidden="true">
                            <div className="itp-paper-card itp-paper-back">
                                <span className="itp-mini-num">JPG</span>
                                <span className="itp-mini-line" />
                                <span className="itp-mini-line short" />
                            </div>
                            <div className="itp-paper-card itp-paper-front">
                                <span className="itp-mini-num">PNG</span>
                                <span className="itp-mini-line" />
                                <span className="itp-mini-line short" />
                            </div>
                            <div className="itp-dropzone-icon">
                                <FileImage size={20} strokeWidth={2} />
                            </div>
                        </div>

                        <h2 className="itp-dropzone-title">
                            Drop images here or <span>browse</span>
                        </h2>
                        <p className="itp-dropzone-sub">
                            Combine JPG, PNG &amp; WebP photos into one PDF locally
                        </p>
                    </div>

                    <div className="itp-capabilities">
                        <div className="itp-cap-item">
                            <Check size={14} strokeWidth={2.2} className="itp-cap-bare-icon is-green" />
                            <div className="itp-cap-text">
                                <h3>Local Privacy</h3>
                            </div>
                        </div>
                        <div className="itp-cap-item">
                            <FileImage size={14} className="itp-cap-bare-icon is-emerald" />
                            <div className="itp-cap-text">
                                <h3>Drag Reorder</h3>
                            </div>
                        </div>
                        <div className="itp-cap-item">
                            <RotateCw size={14} className="itp-cap-bare-icon is-amber" />
                            <div className="itp-cap-text">
                                <h3>Rotate &amp; Fit</h3>
                            </div>
                        </div>
                    </div>
                </section>
            ) : (
                <div
                    className={`img2pdf-layout-grid has-files ${isDraggingOver ? 'is-dragging-drop' : ''}`}
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDropFiles}
                >
                    <div className="img2pdf-main">
                        <section className="itp-preview-section">
                            <div className="itp-section-bar">
                                <div className="itp-section-title-group">
                                    <h2 className="itp-section-title">Images</h2>
                                    <span className="itp-count-badge">{images.length}</span>
                                </div>
                                <div className="itp-bar-actions">
                                    {deletedHistory.length > 0 && (
                                        <button
                                            type="button"
                                            onClick={handleUndoDelete}
                                            className="itp-undo-inline-btn"
                                            title="Restore removed image (Ctrl+Z)"
                                        >
                                            <RotateCcw size={12} strokeWidth={2.2} />
                                            <span>Undo</span>
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => fileInputRef.current?.click()}
                                        className="itp-add-pill-btn"
                                    >
                                        <Plus size={14} strokeWidth={2.2} />
                                        <span>Add Images</span>
                                    </button>
                                </div>
                            </div>

                            <DndContext
                                sensors={sensors}
                                collisionDetection={closestCenter}
                                onDragStart={handleDragStart}
                                onDragEnd={handleDragEnd}
                                modifiers={[restrictToHorizontalAxis]}
                            >
                                <div className={`itp-preview-well ${activeDragId ? 'is-sorting' : ''}`}>
                                    <SortableContext items={images.map((i) => i.id)} strategy={horizontalListSortingStrategy}>
                                        <div className="itp-images-track">
                                            {images.map((imgObj, index) => (
                                                <SortableImageItem
                                                    key={imgObj.id}
                                                    imgObj={imgObj}
                                                    index={index}
                                                    totalCount={images.length}
                                                    onSwap={swapImages}
                                                    onRotate={rotateImage}
                                                    onDelete={deleteImage}
                                                />
                                            ))}
                                        </div>
                                    </SortableContext>
                                </div>
                                <DragOverlay adjustScale={false} dropAnimation={{ duration: 180, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }}>
                                    {activeDragId ? (() => {
                                        const draggedIdx = images.findIndex((i) => i.id === activeDragId);
                                        const dragged = images[draggedIdx];
                                        if (!dragged) return null;
                                        return (
                                            <div style={{ pointerEvents: 'none' }}>
                                                <div className="itp-image-card dragging" style={{ width: '132px', opacity: 0.92 }}>
                                                    <div className="itp-thumb-box">
                                                        <img
                                                            src={dragged.preview}
                                                            alt=""
                                                            style={{ transform: `rotate(${dragged.rotation || 0}deg)` }}
                                                        />
                                                    </div>
                                                    <div className="itp-card-footer">
                                                        <span className="itp-page-num">P{draggedIdx + 1}</span>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })() : null}
                                </DragOverlay>
                            </DndContext>
                        </section>
                    </div>

                    <aside className="img2pdf-sidebar">
                        <div className="itp-summary-card">
                            <div className="itp-summary-head">
                                <h3 className="itp-summary-title">Export</h3>
                                <span className="itp-summary-count">{images.length} {images.length === 1 ? 'image' : 'images'}</span>
                            </div>

                            <div className="itp-summary-grid">
                                <div className="itp-summary-stat">
                                    <span>Pages</span>
                                    <strong>{images.length}</strong>
                                </div>
                                <div className="itp-summary-stat">
                                    <span>Input Size</span>
                                    <strong>{formatBytesCompact(totalInputBytes)}</strong>
                                </div>
                            </div>

                            <div className="itp-field-group">
                                <label className="itp-field-label">Page size</label>
                                <div className="itp-option-row">
                                    {[
                                        { val: 'fit', label: 'Fit Image' },
                                        { val: 'a4', label: 'A4' },
                                        { val: 'letter', label: 'Letter' }
                                    ].map((opt) => (
                                        <button
                                            key={opt.val}
                                            type="button"
                                            className={`itp-option-pill ${pageSize === opt.val ? 'active' : ''}`}
                                            onClick={() => setPageSize(opt.val)}
                                        >
                                            {opt.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {pageSize !== 'fit' && (
                                <div className="itp-field-group">
                                    <label className="itp-field-label">Orientation</label>
                                    <div className="itp-option-row">
                                        {[
                                            { val: 'auto', label: 'Auto' },
                                            { val: 'portrait', label: 'Portrait' },
                                            { val: 'landscape', label: 'Landscape' }
                                        ].map((opt) => (
                                            <button
                                                key={opt.val}
                                                type="button"
                                                className={`itp-option-pill ${orientation === opt.val ? 'active' : ''}`}
                                                onClick={() => setOrientation(opt.val)}
                                            >
                                                {opt.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <div className="itp-field-group">
                                <label className="itp-field-label">Margin</label>
                                <div className="itp-option-row">
                                    {[
                                        { val: 'none', label: 'None' },
                                        { val: 'small', label: 'Small' },
                                        { val: 'medium', label: 'Medium' }
                                    ].map((opt) => (
                                        <button
                                            key={opt.val}
                                            type="button"
                                            className={`itp-option-pill ${margin === opt.val ? 'active' : ''}`}
                                            onClick={() => setMargin(opt.val)}
                                        >
                                            {opt.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="itp-field-group">
                                <label className="itp-field-label" htmlFor="itp-output-name">File name</label>
                                <div className="itp-filename-row">
                                    <input
                                        id="itp-output-name"
                                        type="text"
                                        value={outputName}
                                        onChange={(e) => setOutputName(e.target.value)}
                                        placeholder="images_converted"
                                        className="itp-filename-input"
                                    />
                                    <span className="itp-ext-badge">.pdf</span>
                                </div>
                            </div>

                            <button
                                type="button"
                                className={`itp-export-btn ${processing ? 'is-processing' : ''}`}
                                onClick={handleGeneratePdf}
                                disabled={processing || images.length === 0}
                            >
                                {processing ? (
                                    <>
                                        <RotateCw className="spin" size={15} />
                                        <span>{genStatus || 'Generating PDF...'}</span>
                                    </>
                                ) : (
                                    <><Download size={15} /> Create PDF ({images.length})</>
                                )}
                            </button>
                        </div>
                    </aside>
                </div>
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

            {!pdfResult && deletedHistory.length > 0 && createPortal(
                <div className="itp-undo-dock" role="status" aria-live="polite">
                    <div className="itp-undo-dock-info">
                        <span className="itp-undo-dock-icon">
                            <RotateCcw size={13} strokeWidth={2.2} />
                        </span>
                        <span className="itp-undo-dock-text">
                            {deletedHistory.length === 1
                                ? `Removed ${deletedHistory[0].item.name}`
                                : `${deletedHistory.length} images deleted`}
                        </span>
                    </div>
                    <div className="itp-undo-dock-actions">
                        <button type="button" onClick={handleUndoDelete} className="itp-undo-dock-btn primary">
                            Undo
                        </button>
                        {deletedHistory.length > 1 && (
                            <button type="button" onClick={handleRestoreAllDeleted} className="itp-undo-dock-btn subtle">
                                Restore all
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={dismissUndoHistory}
                            className="itp-undo-dock-close"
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
                /* Image to PDF - Workspace Emerald Depth UI Palette */
                .img-to-pdf-container {
                    min-height: 100vh;
                    min-height: 100svh;
                    display: flex;
                    flex-direction: column;
                    padding-top: 0.75rem;
                    padding-bottom: 3.5rem;
                    --itp-depth-card: 0 10px 26px -14px rgba(15, 23, 42, 0.14), 0 4px 12px -6px rgba(16, 185, 129, 0.16), inset 0 1px 0 #ffffff;
                    --itp-depth-inset-lg: inset 0 4px 10px rgba(16, 185, 129, 0.1), inset 0 -1px 0 rgba(255, 255, 255, 0.88);
                    --itp-depth-inset-sm: inset 0 2px 5px rgba(16, 185, 129, 0.08);
                }

                .itp-header {
                    position: sticky; top: 0; z-index: 40; display: flex; align-items: center; justify-content: space-between;
                    gap: 0.75rem; padding: 0.45rem 0 0.75rem; margin-bottom: 0.85rem;
                    background: linear-gradient(180deg, rgba(248, 250, 252, 0.96) 72%, rgba(248, 250, 252, 0) 100%);
                    backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
                }
                .itp-header-left { display: flex; align-items: center; gap: 0.5rem; min-width: 0; }
                .itp-bare-back-btn {
                    width: 30px; height: 30px; padding: 0; border: none; border-radius: 999px; background: transparent;
                    color: #334155; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
                    flex-shrink: 0; transition: transform 0.16s ease, color 0.16s ease;
                }
                .itp-bare-back-btn:hover { color: #10b981; transform: translateX(-1px); }
                .itp-header-brand { display: inline-flex; align-items: center; gap: 0.45rem; min-width: 0; }
                .itp-brand-icon { color: #10b981; flex-shrink: 0; }
                .itp-title { font-size: 1.05rem; font-weight: 550; color: #0f172a; margin: 0; line-height: 1.2; letter-spacing: -0.015em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .itp-bare-clear-btn {
                    display: inline-flex; align-items: center; gap: 0.28rem; padding: 0.25rem 0.2rem; border: none;
                    background: transparent; color: #10b981; font-size: 0.78rem; font-weight: 500; cursor: pointer;
                    flex-shrink: 0; transition: opacity 0.16s ease, transform 0.16s ease;
                }
                .itp-bare-clear-btn:hover { opacity: 0.8; transform: translateY(-1px); }

                /* Empty State Dropzone */
                .itp-empty-wrap { width: 100%; max-width: 660px; margin: auto; display: flex; flex-direction: column; gap: 1rem; }
                .itp-dropzone {
                    position: relative; height: 164px; border: 1.5px dashed rgba(16, 185, 129, 0.34); border-radius: 22px;
                    background: linear-gradient(135deg, rgb(236, 253, 245) 0%, rgb(209, 250, 229) 52%, rgb(225, 250, 239) 100%);
                    display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center;
                    padding: 1.15rem 1.25rem; cursor: pointer;
                    box-shadow: var(--itp-depth-inset-lg), 0 12px 26px -16px rgba(16, 185, 129, 0.26);
                    transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.2s ease, box-shadow 0.2s ease;
                    overflow: hidden;
                }
                .itp-dropzone::before { content: ''; position: absolute; inset: 8px; border-radius: 16px; border: 1px dashed rgba(16, 185, 129, 0.16); pointer-events: none; }
                .itp-dropzone:hover, .itp-dropzone.is-dragging { transform: translateY(-2px); border-color: #10b981; box-shadow: var(--itp-depth-inset-lg), 0 18px 34px -14px rgba(16, 185, 129, 0.32); }
                .itp-hero-emblem { position: relative; width: 82px; height: 50px; display: flex; align-items: center; justify-content: center; margin-bottom: 0.65rem; }
                .itp-paper-card {
                    position: absolute; width: 32px; height: 38px; border-radius: 6px; background: #ffffff;
                    border: 1px solid rgba(16, 185, 129, 0.22); box-shadow: 0 6px 14px -6px rgba(15, 23, 42, 0.16);
                    padding: 4px; display: flex; flex-direction: column; gap: 3px;
                    transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
                }
                .itp-paper-back { transform: translate(-18px, 3px) rotate(-13deg); opacity: 0.9; }
                .itp-paper-front { transform: translate(18px, 3px) rotate(13deg); opacity: 0.94; }
                .itp-mini-num { font-size: 0.48rem; font-weight: 600; color: #10b981; line-height: 1; }
                .itp-mini-line { display: block; height: 3px; width: 100%; border-radius: 2px; background: #e2e8f0; }
                .itp-mini-line.short { width: 65%; }
                .itp-dropzone:hover .itp-paper-back, .itp-dropzone.is-dragging .itp-paper-back { transform: translate(-22px, 0) rotate(-17deg); }
                .itp-dropzone:hover .itp-paper-front, .itp-dropzone.is-dragging .itp-paper-front { transform: translate(22px, 0) rotate(17deg); }
                .itp-dropzone-icon {
                    position: relative; z-index: 2; width: 44px; height: 44px; border-radius: 13px;
                    background: linear-gradient(135deg, #34d399 0%, #10b981 100%); color: #ffffff;
                    border: 1px solid rgba(255, 255, 255, 0.35);
                    box-shadow: 0 8px 18px -6px rgba(16, 185, 129, 0.38), inset 0 1px 0 rgba(255, 255, 255, 0.32);
                    display: flex; align-items: center; justify-content: center;
                    transition: transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1);
                }
                .itp-dropzone:hover .itp-dropzone-icon, .itp-dropzone.is-dragging .itp-dropzone-icon { transform: translateY(-3px) scale(1.05); }
                .itp-dropzone-title { font-size: 1rem; font-weight: 550; color: #0f172a; margin: 0 0 0.2rem; line-height: 1.3; position: relative; z-index: 2; }
                .itp-dropzone-title span { color: #059669; }
                .itp-dropzone-sub { font-size: 0.78rem; font-weight: 450; color: #475569; margin: 0; line-height: 1.4; position: relative; z-index: 2; }

                .itp-capabilities { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.5rem; width: 100%; }
                .itp-cap-item {
                    display: inline-flex; align-items: center; justify-content: center; gap: 0.38rem; padding: 0.42rem 0.55rem;
                    background: linear-gradient(180deg, #ffffff 0%, rgb(242, 253, 248) 100%);
                    border: 1px solid rgba(16, 185, 129, 0.16); border-radius: 999px;
                    box-shadow: 0 4px 10px -6px rgba(16, 185, 129, 0.14), inset 0 1px 0 #ffffff; min-width: 0;
                }
                .itp-cap-bare-icon { flex-shrink: 0; }
                .itp-cap-bare-icon.is-green { color: #059669; }
                .itp-cap-bare-icon.is-emerald { color: #10b981; }
                .itp-cap-bare-icon.is-amber { color: #f59e0b; }
                .itp-cap-text { min-width: 0; }
                .itp-cap-text h3 { font-size: 0.72rem; font-weight: 500; color: #334155; margin: 0; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

                /* Section Bar & Pills */
                .itp-preview-section { margin-top: 0.15rem; }
                .itp-section-bar { display: flex; align-items: center; justify-content: space-between; gap: 0.65rem; margin-bottom: 0.6rem; }
                .itp-section-title-group { display: flex; align-items: center; gap: 0.45rem; min-width: 0; }
                .itp-section-title { margin: 0; font-size: 0.86rem; font-weight: 550; color: #0f172a; }
                .itp-count-badge { font-size: 0.68rem; font-weight: 550; color: #059669; background: rgba(16, 185, 129, 0.12); padding: 0.15rem 0.52rem; border-radius: 999px; }
                .itp-bar-actions { display: flex; align-items: center; gap: 0.35rem; }
                .itp-undo-inline-btn {
                    display: inline-flex; align-items: center; gap: 0.28rem; padding: 0.28rem 0.65rem; border-radius: 999px;
                    border: 1px solid rgba(16, 185, 129, 0.24); background: #ffffff; color: #059669; font-size: 0.7rem; font-weight: 550;
                    cursor: pointer; box-shadow: 0 3px 8px -4px rgba(16, 185, 129, 0.2);
                }
                .itp-add-pill-btn {
                    display: inline-flex; align-items: center; gap: 0.3rem; padding: 0.35rem 0.78rem; border-radius: 999px;
                    border: 1px solid rgba(16, 185, 129, 0.24);
                    background: linear-gradient(135deg, rgba(16, 185, 129, 0.1) 0%, rgba(16, 185, 129, 0.2) 100%);
                    color: #059669; font-size: 0.72rem; font-weight: 550; cursor: pointer;
                    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.72), 0 2px 6px rgba(16, 185, 129, 0.08);
                    transition: transform 0.15s ease, box-shadow 0.15s ease;
                }
                .itp-add-pill-btn:hover { transform: translateY(-1px); box-shadow: 0 4px 10px rgba(16, 185, 129, 0.16); }

                @keyframes itpPageEnter { 0% { opacity: 0; transform: translateY(10px) scale(0.96); } 100% { opacity: 1; transform: translateY(0) scale(1); } }
                @keyframes itpProgressFlow { 0% { transform: translateX(-100%); } 100% { transform: translateX(180%); } }

                /* Horizontal Single-Row Swipeable Images Well */
                .itp-preview-well {
                    background: linear-gradient(135deg, rgb(236, 253, 245) 0%, rgb(209, 250, 229) 52%, rgb(225, 250, 239) 100%);
                    border: 1.5px solid rgba(16, 185, 129, 0.18); border-radius: 18px; padding: 0.78rem;
                    box-shadow: var(--itp-depth-inset-lg); overflow-x: auto; overflow-y: hidden;
                    -webkit-overflow-scrolling: touch; scroll-snap-type: x proximity;
                    scrollbar-width: thin; scrollbar-color: rgba(16, 185, 129, 0.28) transparent;
                }
                .itp-preview-well.is-sorting { scroll-snap-type: none; }
                .itp-preview-well::-webkit-scrollbar { height: 6px; }
                .itp-preview-well::-webkit-scrollbar-track { background: rgba(255, 255, 255, 0.55); border-radius: 999px; }
                .itp-preview-well::-webkit-scrollbar-thumb { background: rgba(16, 185, 129, 0.28); border-radius: 999px; }
                .itp-preview-well::-webkit-scrollbar-thumb:hover { background: #10b981; }

                .itp-images-track {
                    display: flex; flex-direction: row; flex-wrap: nowrap; gap: 0.75rem;
                    width: max-content; min-width: 100%; align-items: stretch; touch-action: pan-x;
                }

                .itp-image-card {
                    flex: 0 0 132px; width: 132px; scroll-snap-align: start; background: #ffffff;
                    border: 1px solid rgba(15, 23, 42, 0.09); border-radius: 0;
                    display: flex; flex-direction: column; position: relative;
                    transition: box-shadow 0.2s ease, border-color 0.2s ease;
                    box-shadow: 0 6px 16px -8px rgba(15, 23, 42, 0.12), inset 0 1px 0 #ffffff;
                    overflow: hidden; cursor: grab;
                    animation: itpPageEnter 0.26s cubic-bezier(0.22, 1, 0.36, 1);
                }
                .itp-image-card:hover { box-shadow: 0 10px 22px -10px rgba(16, 185, 129, 0.24); border-color: rgba(16, 185, 129, 0.36); }
                .itp-image-card.dragging { box-shadow: 0 16px 32px -8px rgba(16, 185, 129, 0.28); border-color: #34d399; opacity: 0.96; cursor: grabbing; }

                .itp-shift-btn {
                    position: absolute; top: 50%; transform: translateY(-50%); width: 24px; height: 24px;
                    background: rgba(255, 255, 255, 0.94); color: #475569; border: 1px solid rgba(15, 23, 42, 0.1);
                    border-radius: 999px; display: flex; align-items: center; justify-content: center;
                    box-shadow: 0 3px 8px rgba(15, 23, 42, 0.12); cursor: pointer; z-index: 25; transition: all 0.18s ease;
                }
                .itp-shift-btn.left { left: 4px; }
                .itp-shift-btn.right { right: 4px; }
                .itp-shift-btn:hover:not(:disabled) { background: linear-gradient(135deg, #34d399 0%, #10b981 100%); color: #ffffff; border-color: transparent; transform: translateY(-50%) scale(1.06); }
                .itp-shift-btn:disabled { display: none; }

                .itp-card-delete-btn {
                    position: absolute; top: 6px; right: 6px; z-index: 20; width: 21px; height: 21px;
                    border-radius: 6px; border: 1px solid rgba(16, 185, 129, 0.22);
                    background: rgba(255, 255, 255, 0.96); color: #059669;
                    box-shadow: 0 2px 6px rgba(15, 23, 42, 0.14);
                    display: flex; align-items: center; justify-content: center; padding: 0; cursor: pointer;
                    transition: all 0.16s ease;
                }
                .itp-card-delete-btn:hover { background: linear-gradient(135deg, #34d399 0%, #10b981 100%); color: #ffffff; border-color: transparent; }

                .itp-thumb-box {
                    flex: 1; display: flex; align-items: center; justify-content: center;
                    background: #f8fafc; padding: 0.2rem; aspect-ratio: 1 / 1.16;
                    position: relative; overflow: hidden;
                }
                .itp-thumb-box img { max-width: 100%; max-height: 100%; box-shadow: 0 3px 10px rgba(15, 23, 42, 0.08); display: block; transition: transform 0.2s ease; }

                .itp-card-footer {
                    padding: 0.3rem 0.42rem; background: #ffffff; border-top: 1px solid rgba(15, 23, 42, 0.06);
                    display: flex; align-items: center; justify-content: space-between; gap: 0.25rem;
                }
                .itp-page-num { color: #475569; font-weight: 600; font-size: 0.66rem; white-space: nowrap; }
                .itp-rotate-icon-btn {
                    width: 24px; height: 24px; padding: 0; border-radius: 7px;
                    border: 1px solid rgba(16, 185, 129, 0.2); background: rgba(236, 253, 245, 0.94); color: #059669;
                    display: inline-flex; align-items: center; justify-content: center; cursor: pointer; transition: all 0.16s ease;
                }
                .itp-rotate-icon-btn:hover { background: linear-gradient(135deg, #34d399 0%, #10b981 100%); color: #ffffff; border-color: transparent; }

                /* Export Sidebar & Responsive 2-Col Grid */
                .img2pdf-layout-grid { display: grid; grid-template-columns: 1fr; gap: 1.2rem; align-items: start; max-width: 100%; overflow: hidden; }
                .img2pdf-main { max-width: 100%; overflow: hidden; min-width: 0; }
                .img2pdf-sidebar { min-width: 0; width: 100%; }
                @media (min-width: 960px) {
                    .img2pdf-layout-grid.has-files { grid-template-columns: minmax(0, 1fr) 295px; }
                }

                .itp-summary-card {
                    background: linear-gradient(180deg, #ffffff 0%, rgb(245, 253, 249) 100%);
                    border: 1px solid rgba(16, 185, 129, 0.18); border-radius: 20px; padding: 1.1rem;
                    box-shadow: var(--itp-depth-card); position: sticky; top: 3.4rem; width: 100%; box-sizing: border-box;
                }
                .itp-summary-head { display: flex; align-items: baseline; justify-content: space-between; gap: 0.5rem; margin-bottom: 0.72rem; }
                .itp-summary-title { font-size: 0.92rem; font-weight: 550; margin: 0; color: #0f172a; }
                .itp-summary-count { font-size: 0.7rem; font-weight: 500; color: #64748b; }

                .itp-summary-grid {
                    display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.45rem;
                    padding: 0.58rem; border-radius: 14px;
                    background: linear-gradient(135deg, rgb(236, 253, 245) 0%, rgb(209, 250, 229) 100%);
                    box-shadow: var(--itp-depth-inset-sm); margin-bottom: 0.9rem;
                }
                .itp-summary-stat { display: flex; flex-direction: column; align-items: center; gap: 0.1rem; min-width: 0; }
                .itp-summary-stat span { font-size: 0.62rem; font-weight: 500; color: #64748b; }
                .itp-summary-stat strong { font-size: 0.8rem; font-weight: 600; color: #0f172a; }

                .itp-field-group { margin-bottom: 0.82rem; }
                .itp-field-label { display: block; font-size: 0.7rem; font-weight: 500; color: #475569; margin-bottom: 0.32rem; }
                .itp-option-row { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.35rem; }
                .itp-option-pill {
                    background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.1); border-radius: 11px;
                    padding: 0.4rem 0.25rem; font-size: 0.7rem; font-weight: 500; color: #475569; cursor: pointer;
                    transition: all 0.16s ease; white-space: nowrap;
                }
                .itp-option-pill:hover { border-color: rgba(16, 185, 129, 0.34); color: #059669; }
                .itp-option-pill.active {
                    background: linear-gradient(135deg, #34d399 0%, #10b981 100%); color: #ffffff; border-color: transparent; font-weight: 550;
                }

                .itp-filename-row { display: flex; align-items: center; gap: 0.4rem; }
                .itp-filename-input {
                    flex: 1; min-width: 0; padding: 0.5rem 0.68rem; font-size: 0.78rem; font-weight: 500;
                    border: 1px solid rgba(15, 23, 42, 0.12); border-radius: 11px; outline: none; color: #0f172a;
                    background: #ffffff; box-sizing: border-box; transition: border-color 0.16s ease, box-shadow 0.16s ease;
                }
                .itp-filename-input:focus { border-color: #10b981; box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.14); }
                .itp-ext-badge {
                    font-size: 0.68rem; font-weight: 550; color: #059669; background: rgba(16, 185, 129, 0.12);
                    padding: 0.4rem 0.55rem; border-radius: 10px; flex-shrink: 0;
                }

                .itp-export-btn {
                    width: 100%; border: none; padding: 0.74rem 1rem; font-weight: 550;
                    display: flex; align-items: center; justify-content: center; gap: 7px;
                    cursor: pointer; transition: all 0.2s ease; font-size: 0.82rem; border-radius: 999px; color: #ffffff;
                    background: linear-gradient(135deg, #34d399 0%, #10b981 100%);
                    box-shadow: 0 8px 18px -6px rgba(16, 185, 129, 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.32);
                }
                .itp-export-btn:hover:not(:disabled) {
                    transform: translateY(-1px);
                    box-shadow: 0 10px 22px -6px rgba(16, 185, 129, 0.44), inset 0 1px 0 rgba(255, 255, 255, 0.32);
                }
                .itp-export-btn:disabled { opacity: 0.45; cursor: not-allowed; background: #cbd5e1 !important; box-shadow: none !important; color: #64748b !important; }
                .itp-export-btn.is-processing { opacity: 0.96 !important; background: linear-gradient(135deg, #34d399 0%, #10b981 100%) !important; color: #ffffff !important; position: relative; overflow: hidden; cursor: wait; }
                .itp-export-btn.is-processing::after {
                    content: ''; position: absolute; inset: 0;
                    background: linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.36) 50%, transparent 100%);
                    transform: translateX(-100%); animation: itpProgressFlow 1.1s ease-in-out infinite;
                }

                /* Floating Undo Dock */
                .itp-undo-dock {
                    position: fixed; left: 50%; bottom: 1.35rem; transform: translateX(-50%); z-index: 1200;
                    display: flex; align-items: center; justify-content: space-between; gap: 0.8rem;
                    max-width: calc(100vw - 1.5rem); padding: 0.5rem 0.55rem 0.5rem 0.78rem; border-radius: 999px;
                    background: rgba(255, 255, 255, 0.96); backdrop-filter: blur(14px);
                    border: 1px solid rgba(16, 185, 129, 0.24);
                    box-shadow: 0 14px 32px -10px rgba(15, 23, 42, 0.22), 0 6px 16px -8px rgba(16, 185, 129, 0.22), inset 0 1px 0 #ffffff;
                    animation: itpPageEnter 0.22s cubic-bezier(0.22, 1, 0.36, 1);
                }
                .itp-undo-dock-info { display: flex; align-items: center; gap: 0.45rem; min-width: 0; }
                .itp-undo-dock-icon { width: 24px; height: 24px; border-radius: 999px; background: rgba(16, 185, 129, 0.12); color: #059669; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
                .itp-undo-dock-text { font-size: 0.76rem; font-weight: 550; color: #0f172a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 165px; }
                .itp-undo-dock-actions { display: flex; align-items: center; gap: 0.32rem; flex-shrink: 0; }
                .itp-undo-dock-btn { border: none; border-radius: 999px; padding: 0.34rem 0.72rem; font-size: 0.72rem; font-weight: 550; cursor: pointer; white-space: nowrap; transition: transform 0.15s ease; }
                .itp-undo-dock-btn.primary { background: linear-gradient(135deg, #34d399 0%, #10b981 100%); color: #ffffff; box-shadow: 0 4px 10px -4px rgba(16, 185, 129, 0.4); }
                .itp-undo-dock-btn.subtle { background: rgba(16, 185, 129, 0.12); color: #059669; }
                .itp-undo-dock-btn:hover { transform: translateY(-1px); }
                .itp-undo-dock-close { width: 24px; height: 24px; border-radius: 999px; border: none; background: transparent; color: #64748b; display: flex; align-items: center; justify-content: center; cursor: pointer; padding: 0; }

                /* Post-Download Completion Showcase & Other Tools */
                .itp-complete-wrap { width: 100%; max-width: 720px; margin: 0.75rem auto 0; display: flex; flex-direction: column; gap: 1.5rem; animation: itpPageEnter 0.28s cubic-bezier(0.22, 1, 0.36, 1); }
                .itp-complete-card {
                    background: linear-gradient(180deg, #ffffff 0%, rgb(245, 253, 249) 100%);
                    border: 1px solid rgba(16, 185, 129, 0.18); border-radius: 22px; padding: 1.35rem;
                    box-shadow: var(--itp-depth-card); display: flex; flex-direction: column; gap: 1rem;
                }
                .itp-complete-top { display: flex; flex-direction: column; align-items: flex-start; gap: 0.45rem; }
                .itp-complete-badge {
                    display: inline-flex; align-items: center; gap: 0.35rem; padding: 0.28rem 0.72rem; border-radius: 999px;
                    background: #ecfdf5; border: 1px solid rgba(16, 185, 129, 0.22); color: #059669; font-size: 0.72rem; font-weight: 550;
                }
                .itp-complete-heading { margin: 0; font-size: 1.12rem; font-weight: 600; color: #0f172a; letter-spacing: -0.015em; }
                .itp-final-file-well {
                    background: linear-gradient(135deg, rgb(236, 253, 245) 0%, rgb(209, 250, 229) 52%, rgb(225, 250, 239) 100%);
                    border: 1px solid rgba(16, 185, 129, 0.18); border-radius: 16px; padding: 0.85rem; box-shadow: var(--itp-depth-inset-lg);
                }
                .itp-final-file-row {
                    background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.08); border-radius: 0; padding: 0.7rem 0.85rem;
                    display: flex; align-items: center; gap: 0.85rem; box-shadow: 0 6px 14px -8px rgba(15, 23, 42, 0.12);
                }
                .itp-final-thumb {
                    width: 44px; height: 58px; border: 1px solid rgba(15, 23, 42, 0.1); border-radius: 0; background: #f8fafc;
                    display: flex; align-items: center; justify-content: center; overflow: hidden; flex-shrink: 0;
                }
                .itp-final-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
                .itp-final-meta-col { min-width: 0; flex: 1; }
                .itp-final-filename { margin: 0 0 0.22rem; font-size: 0.92rem; font-weight: 600; color: #0f172a; word-break: break-word; }
                .itp-final-specs { margin: 0; font-size: 0.74rem; font-weight: 450; color: #64748b; }
                .itp-complete-actions { display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap; }
                .itp-download-again-btn { flex: 1; min-width: 170px; }
                .itp-secondary-pill-btn {
                    display: inline-flex; align-items: center; justify-content: center; gap: 0.32rem; padding: 0.72rem 1.05rem;
                    border-radius: 999px; border: 1px solid rgba(15, 23, 42, 0.12); background: #ffffff; color: #334155;
                    font-size: 0.8rem; font-weight: 550; cursor: pointer; transition: all 0.18s ease;
                }
                .itp-secondary-pill-btn:hover { border-color: rgba(16, 185, 129, 0.35); color: #059669; }

                .itp-other-tools-section { display: flex; flex-direction: column; gap: 0.72rem; }
                .itp-other-tools-header { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
                .itp-other-tools-header h3 { margin: 0; font-size: 0.9rem; font-weight: 550; color: #0f172a; }
                .itp-all-tools-link { display: inline-flex; align-items: center; gap: 0.28rem; border: none; background: transparent; color: #059669; font-size: 0.76rem; font-weight: 550; cursor: pointer; padding: 0.2rem 0.1rem; }
                .itp-other-tools-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(195px, 1fr)); gap: 0.65rem; }
                .itp-other-tool-card {
                    display: flex; align-items: center; gap: 0.65rem; padding: 0.72rem 0.85rem; background: #ffffff;
                    border: 1px solid rgba(15, 23, 42, 0.08); border-radius: 16px;
                    box-shadow: 0 6px 16px -10px rgba(15, 23, 42, 0.12), inset 0 1px 0 #ffffff; cursor: pointer; text-align: left;
                    transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
                }
                .itp-other-tool-card:hover:not(:disabled) { transform: translateY(-2px); border-color: rgba(16, 185, 129, 0.32); box-shadow: 0 10px 22px -10px rgba(16, 185, 129, 0.22); }
                .itp-other-tool-card:disabled { opacity: 0.6; cursor: wait; }
                .itp-other-tool-icon { width: 34px; height: 34px; border-radius: 10px; background: rgba(16, 185, 129, 0.12); color: #059669; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
                .itp-other-tool-text { display: flex; flex-direction: column; min-width: 0; flex: 1; }
                .itp-other-tool-text strong { font-size: 0.78rem; font-weight: 550; color: #0f172a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .itp-other-tool-text span { font-size: 0.67rem; font-weight: 450; color: #64748b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .itp-other-tool-arrow { color: #94a3b8; flex-shrink: 0; }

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
                    .img-to-pdf-container { padding-top: 0 !important; padding-bottom: 5.5rem !important; }
                    .itp-header { margin: 0 -0.75rem 0.85rem; padding: calc(env(safe-area-inset-top, 0px) + 0.65rem) 0.75rem 0.65rem; }
                    .itp-title { font-size: 0.94rem; }
                    .itp-dropzone { height: 148px; }
                    .itp-cap-item { padding: 0.38rem 0.42rem; gap: 0.3rem; }
                    .itp-cap-text h3 { font-size: 0.66rem; }
                    .itp-preview-well { padding: 0.65rem; border-radius: 16px; }
                    .itp-image-card { flex: 0 0 120px; width: 120px; border-radius: 0; }
                    .itp-summary-card { position: static; margin-top: 0.25rem; padding: 1rem; }
                    .itp-complete-card { padding: 1rem; border-radius: 18px; }
                    .itp-other-tools-grid { grid-template-columns: 1fr; }
                    .itp-undo-dock { bottom: calc(env(safe-area-inset-bottom, 0px) + 4.9rem); width: max-content; padding: 0.45rem 0.5rem 0.45rem 0.7rem; gap: 0.55rem; }
                }
            `}</style>
        </main>
    );
};

export default ImgToPdf;
