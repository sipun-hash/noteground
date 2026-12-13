import SEO from '../../components/SEO';
import React, { useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { 
    Upload, FileText, Download, 
    X, Trash2, RotateCw, 
    ChevronLeft, ChevronRight, LayoutGrid, AlertCircle,
    Plus, Combine, GripVertical, Check, Maximize2
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PDFDocument, degrees } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';

// Set up PDF.js worker
pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://unpkg.com/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';

// DND Kit Imports
import {
    DndContext, 
    pointerWithin,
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
    verticalListSortingStrategy,
    rectSortingStrategy,
    useSortable
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { restrictToVerticalAxis } from '@dnd-kit/modifiers';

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
        transform: CSS.Translate.toString(transform),
        transition,
        opacity: isDragging ? 0.35 : 1,
        zIndex: isDragging ? 100 : 1,
        cursor: isDragging ? 'grabbing' : 'grab'
    };

    return (
        <div 
            ref={setNodeRef} 
            style={style} 
            className="file-item-card"
            {...attributes}
            {...listeners}
        >
            <div className="drag-handle" style={{ cursor: isDragging ? 'grabbing' : 'grab', color: '#94a3b8', padding: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <GripVertical size={18} />
            </div>
            
            <div className="file-info">
                <div className="file-icon">
                    <FileText size={18} />
                </div>
                <div className="file-details">
                    <p className="file-name">{file.name}</p>
                    <p className="file-meta">{(file.size / 1024 / 1024).toFixed(2)} MB • PDF</p>
                </div>
            </div>

            <button 
                onClick={(e) => {
                    e.stopPropagation();
                    onRemove(file.id);
                }} 
                onPointerDown={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
                className="btn-remove-file"
            >
                <X size={16} />
            </button>
        </div>
    );
};

const SortablePageItem = ({
    page,
    idx,
    files,
    togglePageSelected,
    swapPages,
    rotatePage,
    setFullscreenPage,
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
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.35 : 1,
        zIndex: isDragging ? 100 : 1,
        cursor: isDragging ? 'grabbing' : 'grab'
    };

    const preventDrag = (e) => {
        e.stopPropagation();
    };

    return (
        <div 
            ref={setNodeRef} 
            style={style} 
            className={`pdf-preview-page-card ${!page.selected ? 'skipped' : ''}`}
            {...attributes}
            {...listeners}
        >
            {/* Left shift arrow */}
            <button 
                disabled={idx === 0} 
                onClick={(e) => {
                    e.stopPropagation();
                    swapPages(idx, idx - 1);
                }} 
                onPointerDown={preventDrag}
                onMouseDown={preventDrag}
                onTouchStart={preventDrag}
                className="shift-page-btn left"
                title="Move Page Back"
            >
                <ChevronLeft size={14} />
            </button>

            {/* Right shift arrow */}
            <button 
                disabled={idx === pagesLength - 1} 
                onClick={(e) => {
                    e.stopPropagation();
                    swapPages(idx, idx + 1);
                }} 
                onPointerDown={preventDrag}
                onMouseDown={preventDrag}
                onTouchStart={preventDrag}
                className="shift-page-btn right"
                title="Move Page Forward"
            >
                <ChevronRight size={14} />
            </button>

            {/* Visual indicator badge & checkbox */}
            <div className="card-header">
                <div 
                    className="page-drag-handle" 
                    style={{ 
                        display: 'flex', 
                        alignItems: 'center', 
                        gap: '2px', 
                        flex: 1,
                        minWidth: 0
                    }}
                >
                    <GripVertical size={12} style={{ flexShrink: 0, color: '#94a3b8' }} />
                    <span className="source-file-badge" title={page.fileName} style={{ margin: 0 }}>
                        File {files.findIndex(f => f.id === page.fileId) + 1}
                    </span>
                </div>
                <div 
                    className={`page-checkbox ${page.selected ? 'checked' : ''}`} 
                    onClick={(e) => {
                        e.stopPropagation();
                        togglePageSelected(page.id);
                    }}
                    onPointerDown={preventDrag}
                    onMouseDown={preventDrag}
                    onTouchStart={preventDrag}
                >
                    {page.selected && <Check size={10} strokeWidth={4} />}
                </div>
            </div>

            {/* Render Canvas Image Preview */}
            <div 
                className="thumbnail-container" 
                onClick={(e) => {
                    e.stopPropagation();
                    setFullscreenPage(page);
                }}
                style={{ cursor: 'grab' }}
            >
                <img 
                    src={page.thumbnail} 
                    alt={`Page ${page.pageNumber}`}
                    style={{
                        transform: `rotate(${page.rotation}deg)`,
                        opacity: page.selected ? 1 : 0.35,
                        cursor: 'grab'
                    }} 
                />
                {!page.selected && (
                    <div className="skipped-label">SKIPPED</div>
                )}
            </div>

            {/* Metadata details and rotate action */}
            <div className="card-footer">
                <span className="page-number-label">Page {idx + 1}</span>
                <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center' }}>
                    <button 
                        className="fullscreen-page-btn" 
                        onClick={(e) => {
                            e.stopPropagation();
                            setFullscreenPage(page);
                        }}
                        onPointerDown={preventDrag}
                        onMouseDown={preventDrag}
                        onTouchStart={preventDrag}
                        title="View Fullscreen"
                    >
                        <Maximize2 size={11} />
                    </button>
                    <button 
                        className="rotate-page-btn" 
                        onClick={(e) => {
                            e.stopPropagation();
                            rotatePage(page.id);
                        }}
                        onPointerDown={preventDrag}
                        onMouseDown={preventDrag}
                        onTouchStart={preventDrag}
                        title="Rotate 90°"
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
    const [loadingStatus, setLoadingStatus] = useState('');
    const [loadingPages, setLoadingPages] = useState(false);
    const [processing, setProcessing] = useState(false);
    const [error, setError] = useState(null);
    const [success, setSuccess] = useState(null);
    const [activeId, setActiveId] = useState(null);
    const [activePageId, setActivePageId] = useState(null);
    const [outputName, setOutputName] = useState('');
    const fileInputRef = useRef(null);
    const [fullscreenPage, setFullscreenPage] = useState(null);
    const lastSelectionActionRef = useRef('all');

    // Keyboard navigation helper for Fullscreen preview mode
    React.useEffect(() => {
        const handleKeyDown = (e) => {
            if (!fullscreenPage) return;
            const idx = pages.findIndex(p => p.id === fullscreenPage.id);
            if (idx === -1) return;

            if (e.key === 'Escape') {
                setFullscreenPage(null);
            } else if (e.key === 'ArrowLeft' && idx > 0) {
                setFullscreenPage(pages[idx - 1]);
            } else if (e.key === 'ArrowRight' && idx < pages.length - 1) {
                setFullscreenPage(pages[idx + 1]);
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
                distance: 5,
            },
        }),
        useSensor(TouchSensor, {
            activationConstraint: {
                delay: 250,
                tolerance: 5,
            },
        }),
        useSensor(KeyboardSensor, {
            coordinateGetter: sortableKeyboardCoordinates,
        })
    );

    const handleFileSelect = async (e) => {
        const selectedFiles = Array.from(e.target.files);
        const validFiles = selectedFiles.filter(f => f.type === 'application/pdf');
        
        if (validFiles.length < selectedFiles.length) {
            setError("Some files were skipped. Only PDF files are supported.");
        }

        const newFiles = validFiles.map(file => ({
            id: Math.random().toString(36).substring(2, 11),
            name: file.name,
            size: file.size,
            file: file
        }));

        if (newFiles.length === 0) return;

        setFiles(prev => [...prev, ...newFiles]);
        if (fileInputRef.current) fileInputRef.current.value = '';

        setLoadingPages(true);
        setUploadProgress(0);
        setLoadingStatus('Initializing PDFs...');
        
        try {
            let totalPages = 0;
            const filePdfs = [];
            for (const fileObj of newFiles) {
                setLoadingStatus(`Reading ${fileObj.name} metadata...`);
                const arrayBuffer = await fileObj.file.arrayBuffer();
                const data = new Uint8Array(arrayBuffer);
                const loadingTask = pdfjsLib.getDocument({ data });
                const pdf = await loadingTask.promise;
                totalPages += pdf.numPages;
                filePdfs.push({ fileObj, pdf });
            }

            let renderedPagesCount = 0;
            for (const { fileObj, pdf } of filePdfs) {
                const sessionPrefix = Math.random().toString(36).substring(2, 9);
                let batch = [];
                const BATCH_SIZE = 3;

                for (let i = 1; i <= pdf.numPages; i++) {
                    setLoadingStatus(`Rendering page ${renderedPagesCount + 1} of ${totalPages} (${fileObj.name})...`);
                    const page = await pdf.getPage(i);
                    const viewport = page.getViewport({ scale: 2.5 });
                    const canvas = document.createElement('canvas');
                    const context = canvas.getContext('2d');
                    canvas.height = viewport.height;
                    canvas.width = viewport.width;

                    context.fillStyle = 'white';
                    context.fillRect(0, 0, canvas.width, canvas.height);

                    await page.render({ canvasContext: context, viewport }).promise;

                    const pageData = {
                        id: `page-${sessionPrefix}-${i}`,
                        fileId: fileObj.id,
                        fileName: fileObj.name,
                        pageNumber: i,
                        originalIndex: i - 1,
                        thumbnail: canvas.toDataURL('image/webp', 0.9),
                        width: viewport.width,
                        height: viewport.height,
                        rotation: 0,
                        selected: lastSelectionActionRef.current !== 'none'
                    };

                    batch.push(pageData);
                    renderedPagesCount++;
                    setUploadProgress(Math.round((renderedPagesCount / totalPages) * 100));

                    if (batch.length === BATCH_SIZE) {
                        const currentBatch = [...batch];
                        setPages(prev => [...prev, ...currentBatch]);
                        batch = [];
                    }
                }

                if (batch.length > 0) {
                    const currentBatch = [...batch];
                    setPages(prev => [...prev, ...currentBatch]);
                }
            }
        } catch (err) {
            console.error("Error during sequential PDF load:", err);
            setError(`Failed to extract previews: ${err.message}`);
        } finally {
            setLoadingPages(false);
        }
    };

    const removeFile = (id) => {
        setFiles(prev => prev.filter(f => f.id !== id));
        setPages(prev => prev.filter(p => p.fileId !== id));
    };

    const handleClearAll = () => {
        setFiles([]);
        setPages([]);
    };

    const handleDragStart = (e) => setActiveId(e.active.id);
    const handleDragEnd = (e) => {
        const { active, over } = e;
        if (over && active.id !== over.id) {
            setFiles((prev) => {
                const oldIndex = prev.findIndex((f) => f.id === active.id);
                const newIndex = prev.findIndex((f) => f.id === over.id);
                const reorderedFiles = arrayMove(prev, oldIndex, newIndex);
                
                // Keep pages array sequence perfectly aligned to new file order
                setPages(currentPages => {
                    const sortedPages = [];
                    const pagesByFile = {};
                    currentPages.forEach(p => {
                        if (!pagesByFile[p.fileId]) pagesByFile[p.fileId] = [];
                        pagesByFile[p.fileId].push(p);
                    });
                    
                    reorderedFiles.forEach(fileObj => {
                        if (pagesByFile[fileObj.id]) {
                            sortedPages.push(...pagesByFile[fileObj.id]);
                        }
                    });
                    return sortedPages;
                });
                
                return reorderedFiles;
            });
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

    const togglePageSelected = (pageId) => {
        setPages(prev => {
            const nextPages = prev.map(p =>
                p.id === pageId ? { ...p, selected: !p.selected } : p
            );
            const allSel = nextPages.length > 0 && nextPages.every(p => p.selected);
            const noneSel = nextPages.length > 0 && nextPages.every(p => !p.selected);
            if (allSel) lastSelectionActionRef.current = 'all';
            else if (noneSel) lastSelectionActionRef.current = 'none';
            else lastSelectionActionRef.current = 'custom';
            return nextPages;
        });
    };

    const selectAllPages = (val) => {
        lastSelectionActionRef.current = val ? 'all' : 'none';
        setPages(prev => prev.map(p => ({ ...p, selected: val })));
    };

    const handleMerge = async () => {
        const activePages = pages.filter(p => p.selected);
        if (activePages.length === 0) {
            setError("No pages are selected for merging. Please select at least one page.");
            return;
        }

        setProcessing(true);
        setError(null);

        try {
            const mergedPdf = await PDFDocument.create();
            
            // Map fileIds to pre-loaded pdf-lib documents to avoid reading files multiple times
            const loadedPdfs = {};
            for (const f of files) {
                const arrayBuffer = await f.file.arrayBuffer();
                loadedPdfs[f.id] = await PDFDocument.load(arrayBuffer);
            }

            for (const pageItem of activePages) {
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
            const blob = new Blob([pdfBytes], { type: 'application/pdf' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `${outputName.trim() || 'merged_document'}.pdf`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            setTimeout(() => URL.revokeObjectURL(url), 1000);

            setSuccess("PDF files successfully combined!");
            setTimeout(() => setSuccess(null), 3000);
        } catch (err) {
            console.error("PDF Merge Studio Failure:", err);
            setError("Failed to compile final PDF document. Ensure no source files are password protected.");
        } finally {
            setProcessing(false);
        }
    };

    const activeFile = files.find(f => f.id === activeId);
    const allSelected = pages.length > 0 && pages.every(p => p.selected);
    const noneSelected = pages.length > 0 && pages.every(p => !p.selected);

    return (
        <main className="container pop-in pdf-merge-container" style={{ paddingBottom: '8rem' }}>
            <SEO title="Merge PDF Files Online for Free – PDF Merger" description="Merge PDF Files Online for Free quickly and securely right in your browser. No installation required. Free tools by Noteground." />
            <div className="compact-header-row" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'white', border: '1px solid #e2e8f0', borderInlineStart: '4px solid #f43f5e', boxShadow: '0 4px 12px rgba(0,0,0,0.02)', borderRadius: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <button onClick={() => navigate('/workspace')} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#475569', background: '#f1f5f9', border: 'none', borderRadius: '50%', cursor: 'pointer', transition: 'all 0.2s' }} className="btn-back-compact" title="Back">
                        <ChevronLeft size={16} />
                    </button>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div style={{ background: '#ffe4e6', color: '#f43f5e', borderRadius: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', width: '28px', height: '28px' }}>
                            <Combine size={16} />
                        </div>
                        <h1 className="studio-title">Merge PDF Studio</h1>
                    </div>
                </div>
                {files.length > 0 && (
                    <button 
                        onClick={handleClearAll} 
                        style={{ 
                            color: '#ef4444', 
                            background: '#fee2e2', 
                            border: 'none', 
                            borderRadius: '50%', 
                            display: 'flex', 
                            alignItems: 'center', 
                            justifyContent: 'center', 
                            cursor: 'pointer',
                            transition: 'all 0.2s'
                        }} 
                        className="btn-clear-compact"
                        title="Clear All"
                    >
                        <X size={16} strokeWidth={2.5} />
                    </button>
                )}
            </div>

            <div className={`merge-layout-grid ${files.length > 0 ? 'has-files' : ''}`}>
                <div className="merge-main">
                    <div 
                        onClick={() => fileInputRef.current.click()}
                        className={`dropzone ${files.length > 0 ? 'compact' : ''}`}
                    >
                        <input type="file" ref={fileInputRef} onChange={handleFileSelect} multiple accept="application/pdf" style={{ display: 'none' }} />
                        <div className="upload-icon-box">
                            <Plus size={files.length > 0 ? 16 : 24} />
                        </div>
                        <h3>{files.length > 0 ? 'Add More PDF Files' : 'Add PDF Files'}</h3>
                        <p>Click to browse or drag and drop your PDFs</p>
                    </div>

                    {files.length === 0 && (
                        <div className="studio-info-section">
                            <div className="studio-info-header">
                                <h3>Engineered for Security & Speed</h3>
                                <p>Combine pages locally in seconds without sending your data to any cloud service.</p>
                            </div>
                            <div className="studio-features-grid">
                                <div className="studio-feature-card">
                                    <div className="feature-icon-wrapper" style={{ background: '#ecfdf5', color: '#10b981' }}>
                                        <Check size={18} strokeWidth={3} />
                                    </div>
                                    <h4>Local Processing</h4>
                                    <p>Documents are compiled client-side in your sandbox. 100% private and GDPR-compliant.</p>
                                </div>
                                <div className="studio-feature-card">
                                    <div className="feature-icon-wrapper" style={{ background: '#eff6ff', color: '#3b82f6' }}>
                                        <LayoutGrid size={18} />
                                    </div>
                                    <h4>Page Level Control</h4>
                                    <p>Exclude unwanted pages, rotate orientations, and drag-and-drop file order with ease.</p>
                                </div>
                                <div className="studio-feature-card">
                                    <div className="feature-icon-wrapper" style={{ background: '#fff7ed', color: '#f97316' }}>
                                        <Upload size={18} />
                                    </div>
                                    <h4>No File Limits</h4>
                                    <p>Upload as many PDF files as your device memory can handle. No subscription needed.</p>
                                </div>
                            </div>
                        </div>
                    )}

                    {files.length > 0 && (
                        <div className="queue-section">
                            <div className="section-subtitle-bar" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <label className="control-label-header" style={{ marginBottom: 0 }}>Files Queue Order (Drag to Reorder)</label>
                                <span style={{ fontSize: '0.65rem', color: '#94a3b8', fontWeight: 'bold' }}>{files.length} PDF(s) Uploaded</span>
                            </div>
                            <DndContext 
                                sensors={sensors} 
                                collisionDetection={pointerWithin} 
                                onDragStart={handleDragStart} 
                                onDragEnd={handleDragEnd}
                                modifiers={[restrictToVerticalAxis]}
                            >
                                <div className="file-list">
                                    <SortableContext items={files.map(f => f.id)} strategy={verticalListSortingStrategy}>
                                        {files.map((file, index) => (
                                            <SortableFileItem key={file.id} file={file} index={index} onRemove={removeFile} />
                                        ))}
                                    </SortableContext>
                                </div>
                                <DragOverlay>
                                    {activeId && activeFile ? (
                                        <div className="file-item-card dragging">
                                            <div className="drag-handle" style={{ color: '#94a3b8', padding: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                                <GripVertical size={18} />
                                            </div>
                                            <div className="file-info">
                                                <div className="file-icon"><FileText size={18} /></div>
                                                <div className="file-details">
                                                    <p className="file-name">{activeFile.name}</p>
                                                    <p className="file-meta">{(activeFile.size / 1024 / 1024).toFixed(2)} MB • PDF</p>
                                                </div>
                                            </div>
                                            <div className="btn-remove-file" style={{ opacity: 0.35 }}>
                                                <X size={16} />
                                            </div>
                                        </div>
                                    ) : null}
                                </DragOverlay>
                            </DndContext>
                        </div>
                    )}

                    {(pages.length > 0 || loadingPages) && (
                        <div className="preview-workspace-section">
                            <div className="preview-toolbar-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                                <div style={{ display: 'flex', flexDirection: 'column' }}>
                                    <label className="control-label-header" style={{ marginBottom: '0.15rem' }}>Live Merged Pages & Customizations</label>
                                    <span style={{ color: '#64748b', fontSize: '0.68rem', fontWeight: 600 }}>Uncheck to skip page, rotate with loop icon, or shift positions.</span>
                                </div>
                                <div style={{ display: 'flex', gap: '0.35rem' }}>
                                    <button className={`btn-toggle-option ${allSelected ? 'active' : ''}`} style={{ padding: '0.3rem 0.60rem' }} onClick={() => selectAllPages(true)}>Select All</button>
                                    <button className={`btn-toggle-option ${noneSelected ? 'active' : ''}`} style={{ padding: '0.3rem 0.60rem' }} onClick={() => selectAllPages(false)}>Select None</button>
                                </div>
                            </div>

                            <div className="split-workspace">
                                {pages.length === 0 && loadingPages ? (
                                    <div className="loader-container">
                                        <RotateCw className="spin" size={24} />
                                        <p style={{ fontSize: '0.8rem', color: '#94a3b8', margin: 0 }}>Preparing sheet previews...</p>
                                    </div>
                                ) : (
                                    <DndContext
                                        sensors={sensors}
                                        collisionDetection={pointerWithin}
                                        onDragStart={handlePageDragStart}
                                        onDragEnd={handlePageDragEnd}
                                    >
                                        <SortableContext items={pages.map(p => p.id)} strategy={rectSortingStrategy}>
                                            <div className={`preview-pages-grid ${activePageId ? 'dragging-active' : ''}`}>
                                                {pages.map((page, idx) => (
                                                    <SortablePageItem 
                                                        key={page.id} 
                                                        page={page} 
                                                        idx={idx} 
                                                        files={files}
                                                        togglePageSelected={togglePageSelected}
                                                        swapPages={swapPages}
                                                        rotatePage={rotatePage}
                                                        setFullscreenPage={setFullscreenPage}
                                                        pagesLength={pages.length}
                                                    />
                                                ))}

                                                {loadingPages && (
                                                    <div className="pdf-preview-page-card skeleton-pulse-card">
                                                        <div className="skeleton-thumbnail-shimmer">
                                                            <RotateCw className="spin" size={18} />
                                                            <span>Rendering...</span>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        </SortableContext>
                                        <DragOverlay adjustScale={true} dropAnimation={null}>
                                            {activePageId ? (() => {
                                                const draggedPage = pages.find(p => p.id === activePageId);
                                                if (!draggedPage) return null;
                                                return (
                                                    <div style={{ pointerEvents: 'none' }}>
                                                        <div className="pdf-preview-page-card dragging" style={{ transform: window.innerWidth < 768 ? 'scale(0.82) translateY(60px)' : 'scale(0.82) translateY(170px)', transformOrigin: 'center center', width: window.innerWidth < 768 ? '95px' : '115px', opacity: 0.9 }}>
                                                            <div className="card-header">
                                                                <div style={{ display: 'flex', alignItems: 'center', gap: '2px', color: '#94a3b8' }}>
                                                                    <GripVertical size={12} />
                                                                    <span className="source-file-badge">
                                                                        File {files.findIndex(f => f.id === draggedPage.fileId) + 1}
                                                                    </span>
                                                                </div>
                                                            </div>
                                                            <div className="thumbnail-container">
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
                                                            <div className="card-footer">
                                                                <span className="page-number-label">Page {pages.findIndex(p => p.id === draggedPage.id) + 1}</span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            })() : null}
                                        </DragOverlay>
                                    </DndContext>
                                )}
                            </div>
                        </div>
                    )}
                </div>

                {files.length > 0 && (
                    <aside className="merge-sidebar">
                        <div className="status-card">
                            <h4>Merge Summary</h4>
                            <div className="summary-row">
                                <span>Uploaded Files:</span>
                                <strong>{files.length}</strong>
                            </div>
                            <div className="summary-row">
                                <span>Total Source Pages:</span>
                                <strong>{pages.length}</strong>
                            </div>
                            <div className="summary-row">
                                <span>Pages in Output:</span>
                                <strong>{pages.filter(p => p.selected).length} / {pages.length}</strong>
                            </div>
                            <div className="summary-row" style={{ borderTop: '1px solid #f1f5f9', paddingTop: '0.5rem', marginTop: '0.5rem' }}>
                                <span>Total Payload Size:</span>
                                <strong>{(files.reduce((acc, f) => acc + f.size, 0) / 1024 / 1024).toFixed(2)} MB</strong>
                            </div>

                            <div className="control-group" style={{ marginTop: '1.25rem' }}>
                                <label className="control-label-header" style={{ marginBottom: '0.4rem' }}>Output Filename</label>
                                <div style={{ display: 'flex', alignItems: 'center' }}>
                                    <input 
                                        type="text" 
                                        value={outputName} 
                                        onChange={(e) => setOutputName(e.target.value)} 
                                        placeholder="merged_document" 
                                        className="soft-input-studio"
                                        style={{ padding: '0.55rem 0.75rem', fontSize: '0.8rem', fontWeight: 'bold', borderRadius: 0 }}
                                    />
                                    <span style={{ marginLeft: '0.5rem', fontSize: '0.8rem', color: '#64748b', fontWeight: 'bold' }}>.pdf</span>
                                </div>
                            </div>
                            
                            <button 
                                className="btn-split-primary"
                                onClick={handleMerge}
                                disabled={processing || loadingPages || pages.filter(p => p.selected).length === 0}
                                style={{ background: '#f43f5e', marginTop: '1.25rem' }}
                            >
                                {processing ? (
                                    <RotateCw className="spin" size={16} />
                                ) : (
                                    <><Combine size={16} /> Merge PDFs</>
                                )}
                            </button>
                            {pages.filter(p => p.selected).length === 0 && (
                                <p className="helper-text" style={{ color: '#ef4444', fontSize: '0.68rem', textAlign: 'center', marginTop: '0.5rem', fontWeight: 700 }}>Select at least 1 page to merge</p>
                            )}
                        </div>
                    </aside>
                )}
            </div>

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
                    {fullscreenPage && (() => {
                        const fullscreenIdx = pages.findIndex(p => p.id === fullscreenPage.id);
                        const activePage = pages[fullscreenIdx] || fullscreenPage;
                        return (
                            <motion.div 
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                className="fullscreen-modal-overlay"
                                onClick={() => setFullscreenPage(null)}
                            >
                                <button 
                                    className="fullscreen-modal-close-btn"
                                    onClick={() => setFullscreenPage(null)}
                                    title="Close Preview"
                                >
                                    <X size={20} strokeWidth={2.5} />
                                </button>

                                {/* Main contents container with navigation buttons */}
                                <div className="fullscreen-modal-body" onClick={(e) => e.stopPropagation()}>
                                    {/* Prev Button */}
                                    {fullscreenIdx > 0 && (
                                        <button 
                                            className="modal-nav-btn prev"
                                            onClick={() => setFullscreenPage(pages[fullscreenIdx - 1])}
                                        >
                                            ‹
                                        </button>
                                    )}

                                    {/* Center Preview Frame */}
                                    <div className="modal-preview-frame">
                                        <img 
                                            src={activePage.thumbnail} 
                                            alt={`Page ${activePage.pageNumber}`}
                                            style={{
                                                transform: `rotate(${activePage.rotation}deg)`,
                                                transition: 'transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                                                maxWidth: (activePage.rotation % 180 !== 0) ? 'calc(100vh - 120px)' : '100%',
                                                maxHeight: (activePage.rotation % 180 !== 0) ? '100vw' : 'calc(100vh - 120px)',
                                            }}
                                        />
                                        {!activePage.selected && (
                                            <div className="modal-skipped-watermark">SKIPPED FROM MERGE</div>
                                        )}
                                    </div>

                                    {/* Next Button */}
                                    {fullscreenIdx < pages.length - 1 && (
                                        <button 
                                            className="modal-nav-btn next"
                                            onClick={() => setFullscreenPage(pages[fullscreenIdx + 1])}
                                        >
                                            ›
                                        </button>
                                    )}
                                </div>

                                {/* Bottom helper bar */}
                                <div className="fullscreen-modal-footer" onClick={(e) => e.stopPropagation()}>
                                    <span>Use Left/Right arrow keys to browse, ESC to close</span>
                                </div>
                            </motion.div>
                        );
                    })()}
                </AnimatePresence>,
                document.body
            )}

            {createPortal(
                <AnimatePresence>
                    {loadingPages && (
                        <motion.div 
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="upload-progress-overlay"
                        >
                            <motion.div 
                                initial={{ scale: 0.9, y: 20 }}
                                animate={{ scale: 1, y: 0 }}
                                exit={{ scale: 0.9, y: 20 }}
                                className="upload-progress-card"
                            >
                                <div className="progress-glow-effect"></div>
                                <div className="premium-loader-spinner">
                                    <div className="spinner-outer-ring"></div>
                                    <div className="spinner-inner-ring"></div>
                                    <div className="spinner-pulse-center">
                                        <Upload size={20} className="pulse-icon" />
                                    </div>
                                </div>
                                <h3>Processing Document</h3>
                                <p className="progress-status-msg">{loadingStatus}</p>
                                
                                <div className="premium-progress-wrapper">
                                    <div className="progress-bar-container">
                                        <div 
                                            className="progress-bar-fill" 
                                            style={{ width: `${uploadProgress}%` }}
                                        >
                                            <div className="progress-bar-glow-tip"></div>
                                        </div>
                                    </div>
                                    <div className="progress-metrics-row">
                                        <span className="progress-percentage-label">{uploadProgress}%</span>
                                        <span className="estimated-time-label">
                                            {uploadProgress > 0 ? `Est. remaining: ${Math.ceil((100 - uploadProgress) * 0.15)}s` : 'Analyzing pages...'}
                                        </span>
                                    </div>
                                </div>

                                <div className="progress-steps-list">
                                    <div className={`step-item ${uploadProgress > 0 ? 'completed' : 'active'}`}>
                                        <span className="step-bullet">{uploadProgress > 0 ? '✓' : '●'}</span>
                                        <span className="step-text">Reading PDF files metadata</span>
                                    </div>
                                    <div className={`step-item ${uploadProgress >= 100 ? 'completed' : (uploadProgress > 0 ? 'active' : 'pending')}`}>
                                        <span className="step-bullet">{uploadProgress >= 100 ? '✓' : (uploadProgress > 0 ? '↻' : '●')}</span>
                                        <span className="step-text">Extracting sequential page previews</span>
                                    </div>
                                    <div className={`step-item ${uploadProgress >= 100 ? 'active' : 'pending'}`}>
                                        <span className="step-bullet">●</span>
                                        <span className="step-text">Rendering layout workspace</span>
                                    </div>
                                </div>
                            </motion.div>
                        </motion.div>
                    )}
                </AnimatePresence>,
                document.body
            )}

            <style>{`
                /* Premium 0-100% Uploading Screen Styles */
                .upload-progress-overlay {
                    position: fixed;
                    inset: 0;
                    background: rgba(15, 23, 42, 0.75);
                    backdrop-filter: blur(12px);
                    -webkit-backdrop-filter: blur(12px);
                    z-index: 200000;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    padding: 1.5rem;
                }

                .upload-progress-card {
                    background: rgba(255, 255, 255, 0.98);
                    border: 1px solid rgba(244, 63, 94, 0.15);
                    padding: 2.5rem 2rem;
                    width: 100%;
                    max-width: 400px;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    text-align: center;
                    box-shadow: 0 25px 50px -12px rgba(244, 63, 94, 0.12), 0 0 40px rgba(255, 255, 255, 0.6) inset;
                    border-radius: 0;
                    position: relative;
                    overflow: hidden;
                }

                .progress-glow-effect {
                    position: absolute;
                    top: -50px;
                    left: -50px;
                    width: 150px;
                    height: 150px;
                    background: radial-gradient(circle, rgba(244, 63, 94, 0.1) 0%, transparent 70%);
                    pointer-events: none;
                    z-index: 0;
                }

                .premium-loader-spinner {
                    position: relative;
                    width: 72px;
                    height: 72px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    margin-bottom: 1.5rem;
                    z-index: 1;
                }

                .spinner-outer-ring {
                    position: absolute;
                    inset: 0;
                    border: 3px solid rgba(244, 63, 94, 0.1);
                    border-top: 3px solid #f43f5e;
                    border-radius: 50%;
                    animation: spin 1.2s cubic-bezier(0.5, 0.1, 0.4, 0.9) infinite;
                }

                .spinner-inner-ring {
                    position: absolute;
                    inset: 6px;
                    border: 2px dashed rgba(244, 63, 94, 0.2);
                    border-bottom: 2px solid #fb7185;
                    border-radius: 50%;
                    animation: spin-reverse 2s linear infinite;
                }

                .spinner-pulse-center {
                    width: 44px;
                    height: 44px;
                    background: #ffe4e6;
                    color: #f43f5e;
                    border-radius: 50%;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    box-shadow: 0 0 15px rgba(244, 63, 94, 0.25);
                    animation: pulse-ring 2s cubic-bezier(0.4, 0, 0.6, 1) infinite;
                }

                @keyframes spin {
                    0% { transform: rotate(0deg); }
                    100% { transform: rotate(360deg); }
                }

                @keyframes spin-reverse {
                    0% { transform: rotate(360deg); }
                    100% { transform: rotate(0deg); }
                }

                @keyframes pulse-ring {
                    0%, 100% { transform: scale(1); box-shadow: 0 0 15px rgba(244, 63, 94, 0.25); }
                    50% { transform: scale(1.05); box-shadow: 0 0 25px rgba(244, 63, 94, 0.4); }
                }

                .upload-progress-card h3 {
                    margin: 0 0 0.5rem 0;
                    font-size: 1.25rem;
                    font-weight: 800;
                    color: #0f172a;
                    letter-spacing: -0.02em;
                    z-index: 1;
                }

                .progress-status-msg {
                    font-size: 0.8rem;
                    color: #64748b;
                    font-weight: 500;
                    margin: 0 0 1.75rem 0;
                    height: 1.2rem;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    white-space: nowrap;
                    width: 100%;
                    z-index: 1;
                }

                .premium-progress-wrapper {
                    width: 100%;
                    display: flex;
                    flex-direction: column;
                    gap: 0.5rem;
                    margin-bottom: 1.75rem;
                    z-index: 1;
                }

                .progress-bar-container {
                    width: 100%;
                    height: 8px;
                    background: #f1f5f9;
                    border-radius: 0;
                    overflow: hidden;
                    position: relative;
                }

                .progress-bar-fill {
                    height: 100%;
                    background: linear-gradient(90deg, #f43f5e 0%, #fb7185 100%);
                    transition: width 0.1s linear;
                    border-radius: 0;
                    position: relative;
                }

                .progress-bar-glow-tip {
                    position: absolute;
                    right: 0;
                    top: 0;
                    height: 100%;
                    width: 12px;
                    background: white;
                    filter: blur(2px);
                    opacity: 0.5;
                    animation: glow-pulse 1.5s infinite;
                }

                @keyframes glow-pulse {
                    0%, 100% { opacity: 0.3; }
                    50% { opacity: 0.7; }
                }

                .progress-metrics-row {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    font-size: 0.75rem;
                    font-weight: 600;
                }

                .progress-percentage-label {
                    color: #f43f5e;
                    font-size: 1.1rem;
                    font-weight: 900;
                    font-family: monospace;
                }

                .estimated-time-label {
                    color: #94a3b8;
                }

                .progress-steps-list {
                    width: 100%;
                    border-top: 1px solid #f1f5f9;
                    padding-top: 1.25rem;
                    display: flex;
                    flex-direction: column;
                    gap: 0.75rem;
                    text-align: left;
                    z-index: 1;
                }

                .step-item {
                    display: flex;
                    align-items: center;
                    gap: 0.75rem;
                    font-size: 0.78rem;
                    color: #94a3b8;
                    font-weight: 600;
                    transition: all 0.3s ease;
                }

                .step-item.active {
                    color: #f43f5e;
                }

                .step-item.completed {
                    color: #10b981;
                }

                .step-bullet {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    width: 16px;
                    height: 16px;
                    font-size: 0.7rem;
                    border-radius: 50%;
                }

                .step-item.completed .step-bullet {
                    background: #d1fae5;
                    color: #10b981;
                    font-weight: bold;
                }

                .step-item.active .step-bullet {
                    background: #ffe4e6;
                    color: #f43f5e;
                    animation: rotate-bullet 2s linear infinite;
                }

                .step-item.pending .step-bullet {
                    background: #f1f5f9;
                    color: #94a3b8;
                }

                @keyframes rotate-bullet {
                    0% { transform: rotate(0deg); }
                    100% { transform: rotate(360deg); }
                }


                /* Fullscreen Preview Modal Styles */
                .fullscreen-modal-overlay {
                    position: fixed;
                    inset: 0;
                    height: 100vh;
                    height: 100dvh;
                    width: 100vw;
                    background: #090d16; /* Fully solid, opaque dark color to prevent background from ever bleeding through */
                    z-index: 100000;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: space-between;
                    backdrop-filter: blur(20px);
                    padding: 1rem;
                    box-sizing: border-box;
                    overflow: hidden;
                }

                .fullscreen-modal-close-btn {
                    position: fixed;
                    top: 1.25rem;
                    right: 1.25rem;
                    background: rgba(30, 41, 59, 0.85);
                    border: 1px solid rgba(255, 255, 255, 0.1);
                    color: white;
                    width: 38px;
                    height: 38px;
                    border-radius: 50%;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    z-index: 100100;
                    transition: all 0.2s ease;
                }
                .fullscreen-modal-close-btn:hover {
                    background: #f43f5e;
                    border-color: #f43f5e;
                    transform: scale(1.1);
                }
                @media (max-width: 768px) {
                    .fullscreen-modal-close-btn {
                        top: 0.75rem;
                        right: 0.75rem;
                        width: 32px;
                        height: 32px;
                    }
                }

                .fullscreen-modal-body {
                    flex: 1;
                    width: 100%;
                    max-width: 1000px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    position: relative;
                    padding: 1rem 0;
                    overflow: hidden;
                    box-sizing: border-box;
                }
                .modal-nav-btn {
                    position: absolute;
                    top: 50%;
                    transform: translateY(-50%);
                    width: 48px;
                    height: 48px;
                    background: rgba(30, 41, 59, 0.85);
                    border: 1px solid rgba(255, 255, 255, 0.1);
                    color: white;
                    font-size: 2rem;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    transition: all 0.2s;
                    z-index: 50;
                    border-radius: 50%;
                }
                .modal-nav-btn:hover {
                    background: #f43f5e;
                    border-color: #f43f5e;
                    transform: translateY(-50%) scale(1.1);
                }
                .modal-nav-btn.prev {
                    left: 1.5rem;
                }
                .modal-nav-btn.next {
                    right: 1.5rem;
                }

                .modal-preview-frame {
                    max-width: 100%;
                    max-height: 100%;
                    width: auto;
                    height: auto;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    position: relative;
                    background: #0f172a;
                    padding: 0.5rem;
                    border: 1px solid rgba(255, 255, 255, 0.05);
                    box-sizing: border-box;
                    overflow: visible;
                }
                .modal-preview-frame img {
                    object-fit: contain;
                    box-shadow: 0 20px 50px rgba(0,0,0,0.6);
                    transition: transform 0.3s cubic-bezier(0.4, 0, 0.2, 1);
                    display: block;
                }
                .modal-skipped-watermark {
                    position: absolute;
                    inset: 0;
                    background: rgba(15, 23, 42, 0.65);
                    backdrop-filter: blur(4px);
                    color: white;
                    font-size: 1rem;
                    font-weight: 900;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    letter-spacing: 1.5px;
                    text-transform: uppercase;
                }

                .fullscreen-modal-footer {
                    font-size: 0.68rem;
                    color: #64748b;
                    font-weight: 700;
                    text-transform: uppercase;
                    letter-spacing: 0.5px;
                    flex-shrink: 0;
                    margin-top: 0.5rem;
                }

                @media (max-width: 768px) {
                    .fullscreen-modal-overlay {
                        padding: 0.5rem;
                    }
                    .fullscreen-modal-header {
                        padding: 0.5rem 0.75rem;
                    }
                    .modal-title {
                        font-size: 0.6rem;
                    }
                    .modal-subtitle {
                        font-size: 0.72rem;
                    }
                    .modal-action-btn {
                        padding: 0.35rem 0.6rem;
                        font-size: 0.68rem;
                    }
                    .modal-nav-btn {
                        width: 38px;
                        height: 38px;
                        font-size: 1.5rem;
                    }
                    .modal-nav-btn.prev {
                        left: 0.5rem;
                    }
                    .modal-nav-btn.next {
                        right: 0.5rem;
                    }
                    .modal-preview-frame img {
                        max-height: calc(100vh - 220px);
                    }
                }

                /* Thumbnail Hover Preview Button Styles */
                .thumbnail-container {
                    position: relative;
                }


                .fullscreen-page-btn {
                    background: none;
                    border: none;
                    color: #64748b;
                    cursor: pointer;
                    padding: 3px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    transition: all 0.2s;
                }
                .fullscreen-page-btn:hover {
                    color: #f43f5e;
                    transform: scale(1.15);
                }

                .soft-input-studio {
                    width: 100%;
                    padding: 0.45rem 0.6rem;
                    font-size: 0.8rem;
                    font-weight: 700;
                    border: 1px solid #cbd5e1;
                    border-radius: 0;
                    outline: none;
                    color: #1e293b;
                    background: #f8fafc;
                }

                .control-label-header {
                    font-size: 0.72rem;
                    text-transform: uppercase;
                    color: #64748b;
                    font-weight: 800;
                    margin-bottom: 0.5rem;
                    display: block;
                }

                .split-workspace {
                    background: #0f172a;
                    background-image: radial-gradient(#1e293b 2px, transparent 2px);
                    background-size: 24px 24px;
                    padding: 1.5rem;
                    min-height: 250px;
                    height: auto;
                    max-height: 550px;
                    overflow-y: auto;
                    border: 1px solid rgba(255, 255, 255, 0.05);
                    border-radius: 0;
                    box-sizing: border-box;
                    overscroll-behavior: auto;
                }

                /* Custom Scrollbar Styles for Dark Containers */
                .split-workspace::-webkit-scrollbar {
                    width: 8px;
                }
                .split-workspace::-webkit-scrollbar-track {
                    background: #090d16;
                    border-radius: 0;
                }
                .split-workspace::-webkit-scrollbar-thumb {
                    background: #334155;
                    border-radius: 0;
                    border: 2px solid #090d16;
                }
                .split-workspace::-webkit-scrollbar-thumb:hover {
                    background: #f43f5e;
                }

                .loader-container {
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    color: white;
                    min-height: 30vh;
                    gap: 1rem;
                }

                .preview-pages-grid {
                    display: grid;
                    grid-template-columns: repeat(auto-fit, minmax(115px, 140px));
                    gap: 1.25rem;
                    justify-content: center;
                }

                .pdf-preview-page-card {
                    background: white;
                    border: 1px solid rgba(0, 0, 0, 0.08);
                    border-radius: 0;
                    display: flex;
                    flex-direction: column;
                    position: relative;
                    transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
                    box-shadow: 0 4px 12px rgba(0,0,0,0.03);
                    overflow: visible;
                    cursor: grab;
                }
                .pdf-preview-page-card.skipped {
                    border-color: #cbd5e1;
                    box-shadow: none;
                }
                .pdf-preview-page-card:hover {
                    transform: translateY(-4px);
                    box-shadow: 0 12px 30px rgba(0, 0, 0, 0.2);
                    border-color: #cbd5e1;
                }
                .pdf-preview-page-card.dragging {
                    box-shadow: 0 12px 30px rgba(0, 0, 0, 0.25);
                    border-color: #f43f5e;
                    opacity: 0.9;
                    cursor: grabbing;
                }

                /* Visual shift buttons on hover */
                .shift-page-btn {
                    position: absolute;
                    top: 50%;
                    transform: translateY(-50%);
                    width: 28px;
                    height: 28px;
                    background: white;
                    color: #1e293b;
                    border: 1px solid #e2e8f0;
                    border-radius: 0;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    box-shadow: 0 4px 10px rgba(0, 0, 0, 0.1);
                    cursor: pointer;
                    opacity: 1;
                    transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
                    z-index: 20;
                }
                .shift-page-btn.left {
                    left: 4px;
                }
                .shift-page-btn.right {
                    right: 4px;
                }
                .shift-page-btn:hover:not(:disabled) {
                    background: #f43f5e;
                    color: white;
                    border-color: #f43f5e;
                    transform: translateY(-50%) scale(1.1);
                    box-shadow: 0 4px 12px rgba(244, 63, 94, 0.3);
                }
                .shift-page-btn:disabled {
                    display: none;
                }

                .card-header {
                    padding: 0.35rem 0.5rem;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    background: #f8fafc;
                    border-bottom: 1px solid #e2e8f0;
                    z-index: 10;
                }
                .source-file-badge {
                    background: #e2e8f0;
                    color: #475569;
                    font-size: 0.58rem;
                    font-weight: 800;
                    padding: 1.5px 5px;
                    max-width: 65px;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    white-space: nowrap;
                    text-transform: uppercase;
                    border-radius: 0;
                }
                
                .page-checkbox {
                    width: 15px;
                    height: 15px;
                    border-radius: 0;
                    border: 1.5px solid #94a3b8;
                    background: white;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    color: white;
                    cursor: pointer;
                    transition: all 0.2s;
                }
                .page-checkbox.checked {
                    background: #f43f5e;
                    border-color: #f43f5e;
                }

                .thumbnail-container {
                    flex: 1;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    background: #f1f5f9;
                    padding: 0.2rem;
                    aspect-ratio: 1 / 1.25;
                    position: relative;
                    overflow: hidden;
                    cursor: pointer;
                }
                .thumbnail-container img {
                    max-width: 100%;
                    max-height: 100%;
                    box-shadow: 0 4px 12px rgba(0,0,0,0.08);
                    display: block;
                    transition: transform 0.2s ease, opacity 0.2s ease;
                }
                
                .skipped-label {
                    position: absolute;
                    inset: 0;
                    background: rgba(15, 23, 42, 0.4);
                    backdrop-filter: blur(2px);
                    color: white;
                    font-size: 0.65rem;
                    font-weight: 900;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    letter-spacing: 1px;
                }

                .card-footer {
                    padding: 0.35rem 0.5rem;
                    background: #f8fafc;
                    border-top: 1px solid #e2e8f0;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                }
                .page-number-label {
                    font-size: 0.65rem;
                    font-weight: 800;
                    color: #64748b;
                }
                .rotate-page-btn {
                    background: none;
                    border: none;
                    color: #64748b;
                    cursor: pointer;
                    padding: 3px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    transition: all 0.2s;
                }
                .rotate-page-btn:hover {
                    color: #f43f5e;
                    transform: rotate(90deg);
                }

                .pdf-merge-container {
                    padding-top: 1rem;
                }
                .compact-header-row {
                    padding: 0.70rem 1.25rem;
                    margin-bottom: 1.25rem;
                }
                .btn-back-compact, .btn-clear-compact {
                    width: 32px;
                    height: 32px;
                    padding: 0 !important;
                    margin: 0 !important;
                    border: none;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                }
                .section-subtitle-bar {
                    margin-bottom: 0.75rem;
                }
                .preview-toolbar-row {
                    margin-bottom: 0.75rem;
                }

                .dropzone {
                    height: 120px;
                    border: 2px dashed #f88181ff;
                    border-radius: 0;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    background: white;
                    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
                }
                .dropzone:hover {
                    border-color: #f43f5e;
                    background: rgba(244, 63, 94, 0.02);
                }
                .dropzone.compact {
                    height: 42px;
                    flex-direction: row;
                    gap: 0.3rem;
                    padding: 0.35rem 1rem;
                    border-width: 1.5px;
                }
                .dropzone.compact .upload-icon-box {
                    width: 20px;
                    height: 20px;
                    margin-bottom: 0;
                }
                .dropzone.compact h3 {
                    font-size: 0.78rem;
                    margin: 0;
                }
                .dropzone.compact p {
                    font-size: 0.7rem;
                    color: #64748b;
                    margin: 0;
                }
                .upload-icon-box {
                    width: 40px;
                    height: 40px;
                    background: #fee2e2;
                    color: #f43f5e;
                    border-radius: 0;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    margin-bottom: 0.5rem;
                }
                .dropzone h3 { font-size: 0.95rem; font-weight: 800; margin: 0 0 0.15rem 0; color: #1e293b; }
                .dropzone p { font-size: 0.75rem; color: #64748b; margin: 0; }
                .queue-section {
                    margin-top: 1.5rem;
                }
                .preview-workspace-section {
                    margin-top: 2.5rem;
                }

                .file-list { 
                    display: flex; 
                    flex-direction: column; 
                    gap: 0.5rem; 
                    width: 100%;
                    max-width: 100%;
                    overflow: hidden;
                    box-sizing: border-box;
                }
                
                .file-item-card {
                    background: white;
                    border: 1px solid #e2e8f0;
                    border-left: 4px solid #f43f5e;
                    border-radius: 0;
                    padding: 0.6rem 0.85rem;
                    display: flex;
                    align-items: center;
                    gap: 0.75rem;
                    box-shadow: 0 4px 12px rgba(0,0,0,0.02);
                    transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
                    position: relative;
                    width: 100%;
                    max-width: 100%;
                    min-width: 0;
                    box-sizing: border-box;
                }
                .file-item-card:hover {
                    transform: translateY(-2px);
                    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.05);
                    border-color: #cbd5e1;
                }
                .file-item-card.dragging { 
                    box-shadow: 0 12px 28px rgba(244, 63, 94, 0.12), 0 8px 16px rgba(0, 0, 0, 0.08); 
                    border-color: #f43f5e; 
                    transform: scale(1.02);
                    background: white;
                    cursor: grabbing;
                }
                .drag-handle { 
                    color: #94a3b8; 
                    cursor: grab; 
                    padding: 4px; 
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    touch-action: none;
                }
                .drag-handle:active { cursor: grabbing; }
                .file-info { display: flex; align-items: center; gap: 0.65rem; flex: 1; overflow: hidden; }
                .file-icon { color: #f43f5e; background: #fee2e2; padding: 6px; border-radius: 0; display: flex; align-items: center; justify-content: center; }
                .file-details { min-width: 0; flex: 1; }
                .file-name { font-size: 0.8rem; font-weight: 700; color: #1e293b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin: 0 0 0.1rem 0; }
                .file-meta { font-size: 0.68rem; color: #64748b; margin: 0; }
                .btn-remove-file { color: #94a3b8; background: none; border: none; padding: 6px; cursor: pointer; display: flex; align-items: center; justify-content: center; border-radius: 0; transition: all 0.2s; }
                .btn-remove-file:hover { color: #ef4444; background: #fee2e2; }

                /* Sidebar */
                .status-card {
                    background: white;
                    border-radius: 0;
                    padding: 1.25rem 1.5rem;
                    box-shadow: 0 4px 12px rgba(0,0,0,0.03);
                    border: 1px solid #e2e8f0;
                    border-left: 4px solid #f43f5e; /* Left accent border bar */
                    position: sticky;
                    top: 1rem;
                }
                .status-card h4 { font-size: 0.95rem; font-weight: 900; margin: 0 0 1.25rem 0; color: #1e293b; }
                .summary-row { display: flex; justify-content: space-between; font-size: 0.78rem; margin-bottom: 0.65rem; }
                .summary-row span { color: #64748b; }
                .summary-row strong { color: #1e293b; }
                
                .btn-split-primary {
                    width: 100%;
                    border: none;
                    padding: 0.75rem;
                    font-weight: 800;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 8px;
                    cursor: pointer;
                    transition: all 0.2s ease;
                    font-size: 0.82rem;
                    border-radius: 0;
                    color: white;
                }
                .btn-split-primary:hover:not(:disabled) {
                    background: #e11d48;
                    box-shadow: 0 4px 12px rgba(244, 63, 94, 0.25);
                }
                .btn-split-primary:disabled {
                    opacity: 0.4;
                    cursor: not-allowed;
                    background: #cbd5e1 !important;
                    border-color: #cbd5e1 !important;
                    color: #64748b !important;
                }

                .btn-toggle-option {
                    background: #f8fafc;
                    border: 1px solid #e2e8f0;
                    padding: 0.4rem;
                    font-size: 0.7rem;
                    font-weight: 700;
                    color: #475569;
                    cursor: pointer;
                    border-radius: 0;
                    transition: all 0.2s;
                    text-align: center;
                }
                .btn-toggle-option.active {
                    background: #f43f5e;
                    color: white;
                    border-color: #f43f5e;
                }


                .spin { animation: spin 1s linear infinite; }
                @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }

                .studio-title {
                    font-size: 1.05rem;
                    font-weight: 900;
                    color: #1e293b;
                    margin: 0;
                    line-height: 1;
                    display: inline-flex;
                    align-items: center;
                }

                .merge-layout-grid {
                    display: grid;
                    grid-template-columns: 1fr;
                    gap: 1.5rem;
                    align-items: start;
                    max-width: 100%;
                    overflow: hidden;
                }

                .merge-main {
                    max-width: 100%;
                    overflow: hidden;
                    min-width: 0;
                }
                
                @media (min-width: 769px) {
                    .merge-layout-grid.has-files {
                        grid-template-columns: minmax(0, 1fr) 310px;
                    }
                }

                @media (max-width: 768px) {
                    .pdf-merge-container {
                        padding-top: 0 !important;
                    }
                    .compact-header-row {
                        padding: 0.55rem 0.75rem !important;
                        margin-bottom: 0.75rem !important;
                        margin-left: -1rem;
                        margin-right: -1rem;
                        width: auto;
                        border-left: none !important;
                        border-right: none !important;
                        border-top: none !important;
                        border-inline-start: none !important;
                    }
                    .btn-back-compact, .btn-clear-compact {
                        width: 28px !important;
                        height: 28px !important;
                    }
                    .btn-back-compact svg, .btn-clear-compact svg {
                        width: 14px;
                        height: 14px;
                    }
                    .studio-title {
                        font-size: 0.88rem;
                    }
                    .dropzone {
                        height: 120px;
                    }
                    .dropzone.compact p {
                        display: none;
                    }
                    .section-subtitle-bar {
                        margin-bottom: 0.35rem !important;
                    }
                    .preview-toolbar-row {
                        margin-bottom: 0.4rem !important;
                    }
                    .preview-toolbar-row span {
                        display: none !important;
                    }
                    .queue-section {
                        margin-top: 0.85rem;
                    }
                    .preview-workspace-section {
                        margin-top: 1rem;
                    }
                    .file-list {
                        max-height: 115px;
                        overflow-y: auto;
                        border: 1px solid #f1f5f9;
                        padding: 4px;
                        gap: 4px;
                        background: #fafafb;
                    }
                    .file-item-card {
                        padding: 0.35rem 0.5rem;
                        gap: 0.4rem;
                    }
                    .file-icon {
                        padding: 3px !important;
                    }
                    .file-icon svg {
                        width: 14px;
                        height: 14px;
                    }
                    .drag-handle svg {
                        width: 14px;
                        height: 14px;
                    }
                    .btn-remove-file svg {
                        width: 14px;
                        height: 14px;
                    }
                    .file-name {
                        font-size: 0.72rem;
                    }
                    .file-meta {
                        font-size: 0.58rem;
                    }
                    .merge-layout-grid {
                        gap: 1.25rem;
                    }
                    .merge-sidebar {
                        width: 100%;
                    }
                    .status-card {
                        position: static;
                        margin-top: 1rem;
                    }
                    .split-workspace {
                        padding: 0.45rem;
                    }
                    .preview-pages-grid {
                        grid-template-columns: repeat(3, 1fr);
                        gap: 0.4rem;
                    }
                    .pdf-preview-page-card {
                        width: 100%;
                        margin: 0 auto;
                    }
                    .card-header {
                        padding: 0.15rem 0.25rem;
                    }
                    .source-file-badge {
                        max-width: 50px;
                        padding: 1px 3px;
                        font-size: 0.55rem;
                    }
                    .page-checkbox {
                        width: 13px;
                        height: 13px;
                    }
                    .thumbnail-container {
                        padding: 0.1rem;
                    }
                    .card-footer {
                        padding: 0.15rem 0.25rem;
                    }
                    .shift-page-btn {
                        opacity: 1 !important; /* Always visible on mobile touchscreens */
                        width: 22px;
                        height: 22px;
                    }
                    .shift-page-btn.left {
                        left: -2px;
                    }
                    .shift-page-btn.right {
                        right: -2px;
                    }
                }

                @media (max-width: 640px) {
                    .compact-header-row {
                        margin-left: -0.75rem;
                        margin-right: -0.75rem;
                    }
                }
            `}</style>
        </main>
    );
};

export default PdfMerge;
