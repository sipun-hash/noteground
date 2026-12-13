import SEO from '../../components/SEO';
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { 
    Upload, FileText, Download, 
    X, Trash2, RotateCw, 
    ChevronLeft, LayoutGrid, AlertCircle,
    Plus, Scissors, Check, Copy, Split,
    Search, Crop, ZoomIn, ZoomOut, FlipHorizontal, FlipVertical, Shield
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PDFDocument, degrees } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import JSZip from 'jszip';
import { throttle } from '../../utils/throttle';
import { useDebouncedCallback } from '../../hooks/useDebouncedCallback';

// Set up PDF.js worker
pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://unpkg.com/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';

const PageSelectionCard = ({ page, index, totalPages, isSelected, onToggle, onPreview, onSwap, dragEnabled, draggingIdx, dragOverIdx, onDragStart, onDragOver, onDrop, onDragEnd, onPointerDown, onPointerMove, onPointerUp, onPointerLeave }) => {
    const formattedIndex = String(page.pageNumber).padStart(2, '0');
    const isDraggingThis = draggingIdx === index;
    const isDragOver = dragOverIdx === index;

    return (
        <motion.div 
            layout
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            transition={{ type: "spring", stiffness: 350, damping: 25 }}
            className={`pdf-page-card ${isSelected ? 'selected' : ''} ${isDraggingThis ? 'dragging' : ''} ${isDragOver ? 'drag-over' : ''} ${dragEnabled ? 'draggable' : ''}`}
            onClick={(e) => {
                if (!e.target.closest('.btn-edit-split-page') && !e.target.closest('.floating-arrow')) {
                    onToggle(page.pageNumber);
                }
            }}
            onContextMenu={(e) => e.preventDefault()}
            draggable={dragEnabled}
            onDragStart={(e) => onDragStart(e, index)}
            onDragOver={(e) => onDragOver(e, index)}
            onDrop={(e) => onDrop(e, index)}
            onDragEnd={onDragEnd}
            onPointerDown={(e) => onPointerDown(e, index)}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerLeave={onPointerLeave}
        >
            <div className="card-header">
                <div className={`page-checkbox ${isSelected ? 'checked' : ''}`}>
                    {isSelected && <Check size={10} strokeWidth={4} />}
                </div>
            </div>

            <button
                disabled={index === 0}
                onClick={(e) => { e.stopPropagation(); onSwap(index, index - 1); }}
                className="floating-arrow left"
            >
                <ChevronLeft size={20} />
            </button>
            <button
                disabled={index === totalPages - 1}
                onClick={(e) => { e.stopPropagation(); onSwap(index, index + 1); }}
                className="floating-arrow right"
            >
                <ChevronLeft size={20} style={{ transform: 'rotate(180deg)' }} />
            </button>

            <div className="thumbnail-container">
                <img 
                    src={page.thumbnail} 
                    alt={`Page ${page.pageNumber}`} 
                    className="page-thumbnail-img" 
                    loading="lazy"
                    draggable="false"
                    style={{
                        transform: `rotate(${page.rotation || 0}deg) scaleX(${page.flipH ? -1 : 1}) scaleY(${page.flipV ? -1 : 1})`,
                        clipPath: page.crop ? `inset(${page.crop.y}% ${100 - (page.crop.x + page.crop.w)}% ${100 - (page.crop.y + page.crop.h)}% ${page.crop.x}%)` : 'none',
                        transition: 'all 0.3s ease'
                    }}
                />
            </div>

            <div className="card-footer">
                <p className="page-label"><span className="hide-on-mobile">Page </span>{formattedIndex}</p>
                <button 
                    className="btn-edit-split-page"
                    onClick={(e) => { e.stopPropagation(); onPreview(page); }}
                >
                    <LayoutGrid size={14} /> Edit Page
                </button>
            </div>
        </motion.div>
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
    const [loading, setLoading] = useState(false);
    const [processing, setProcessing] = useState(false);
    const [error, setError] = useState(null);
    const [success, setSuccess] = useState(null);
    const fileInputRef = useRef(null);

    // Modal states for loading/processing progress
    const [loadingStage, setLoadingStage] = useState('metadata');
    const [renderedCount, setRenderedCount] = useState(0);
    const [compileStage, setCompileStage] = useState('analyze');
    const [compiledCount, setCompiledCount] = useState(0);
    const [totalSheets, setTotalSheets] = useState(0);

    // Drag & Drop / Swap states
    const [draggingIdx, setDraggingIdx] = useState(null);
    const [dragOverIdx, setDragOverIdx] = useState(null);
    const [dragEnabledIdx, setDragEnabledIdx] = useState(null);
    const pressTimerRef = useRef(null);
    const startCoordsRef = useRef({ x: 0, y: 0 });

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

    // Swap Left / Swap Right handlers
    const swapLeft = (idx) => {
        if (idx <= 0) return;
        setPages(prev => {
            const next = [...prev];
            const temp = next[idx];
            next[idx] = next[idx - 1];
            next[idx - 1] = temp;
            return next;
        });
    };

    const swapRight = (idx) => {
        if (idx >= pages.length - 1) return;
        setPages(prev => {
            const next = [...prev];
            const temp = next[idx];
            next[idx] = next[idx + 1];
            next[idx + 1] = temp;
            return next;
        });
    };

    // Press and hold logic for Drag and Drop activation
    const handleMouseDown = (e, idx) => {
        if (pressTimerRef.current) clearTimeout(pressTimerRef.current);
        const clientX = e.clientX || (e.touches && e.touches[0] && e.touches[0].clientX) || 0;
        const clientY = e.clientY || (e.touches && e.touches[0] && e.touches[0].clientY) || 0;
        startCoordsRef.current = { x: clientX, y: clientY };
        pressTimerRef.current = setTimeout(() => { setDragEnabledIdx(idx); }, 300);
    };

    const handleMouseMoveRaw = (e) => {
        if (dragEnabledIdx === null && pressTimerRef.current) {
            const clientX = e.clientX || (e.touches && e.touches[0] && e.touches[0].clientX) || 0;
            const clientY = e.clientY || (e.touches && e.touches[0] && e.touches[0].clientY) || 0;
            const dx = clientX - startCoordsRef.current.x;
            const dy = clientY - startCoordsRef.current.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            if (distance > 10) { clearTimeout(pressTimerRef.current); pressTimerRef.current = null; }
        }
    };

    const handleMouseMove = useMemo(() => throttle(handleMouseMoveRaw, 20), [dragEnabledIdx]);

    const handleMouseUp = () => {
        if (pressTimerRef.current) { clearTimeout(pressTimerRef.current); pressTimerRef.current = null; }
        setDragEnabledIdx(null);
    };

    const handleMouseLeave = () => {
        if (pressTimerRef.current) { clearTimeout(pressTimerRef.current); pressTimerRef.current = null; }
        setDragEnabledIdx(null);
    };

    // HTML5 Drag and Drop handlers
    const handleDragStart = (e, index) => {
        if (dragEnabledIdx !== index) { e.preventDefault(); return; }
        setDraggingIdx(index);
        e.dataTransfer.effectAllowed = 'move';
    };

    const handleDragOver = (e, index) => {
        e.preventDefault();
        if (draggingIdx === null || draggingIdx === index) return;
        setDragOverIdx(index);
    };

    const handleDrop = (e, targetIndex) => {
        e.preventDefault();
        if (draggingIdx === null || draggingIdx === targetIndex) return;
        setPages(prev => {
            const next = [...prev];
            const dragItem = next[draggingIdx];
            next.splice(draggingIdx, 1);
            next.splice(targetIndex, 0, dragItem);
            return next;
        });
        setDraggingIdx(null); setDragOverIdx(null); setDragEnabledIdx(null);
    };

    const handleDragEnd = () => {
        setDraggingIdx(null); setDragOverIdx(null); setDragEnabledIdx(null);
    };

    const handleFileChange = async (e) => {
        const selectedFile = e.target.files[0];
        if (!selectedFile || selectedFile.type !== 'application/pdf') {
            setError("Please select a valid PDF file.");
            return;
        }
        await loadPdf(selectedFile);
    };

    const loadPdf = async (selectedFile) => {
        setLoading(true);
        setLoadingStage('metadata');
        setRenderedCount(0);
        setError(null);
        setSuccess(null);
        setFile(selectedFile);
        setPages([]);
        setTotalPages(0);
        setSelectedPages(new Set());
        setRangeInput('');
        setOutputName(selectedFile.name.replace('.pdf', '') + '_split');

        try {
            const arrayBuffer = await selectedFile.arrayBuffer();
            const data = new Uint8Array(arrayBuffer);
            const loadingTask = pdfjsLib.getDocument({ data });
            const pdf = await loadingTask.promise;

            setTotalPages(pdf.numPages);
            setLoadingStage('previews');

            const sessionPrefix = Math.random().toString(36).substring(2, 9);

            for (let i = 1; i <= pdf.numPages; i++) {
                try {
                    const page = await pdf.getPage(i);
                    const viewport = page.getViewport({ scale: 2.5 });
                    const canvas = document.createElement('canvas');
                    const context = canvas.getContext('2d');
                    canvas.height = viewport.height;
                    canvas.width = viewport.width;

                    context.fillStyle = '#ffffff';
                    context.fillRect(0, 0, canvas.width, canvas.height);

                    await page.render({ canvasContext: context, viewport }).promise;
                    
                    const pageObj = {
                        id: `page-${sessionPrefix}-${i}`,
                        pageNumber: i,
                        thumbnail: canvas.toDataURL('image/webp', 0.9),
                        width: viewport.width,
                        height: viewport.height,
                        rotation: 0,
                        flipH: false,
                        flipV: false,
                        crop: { x: 0, y: 0, w: 100, h: 100 }
                    };

                    setPages(prev => [...prev, pageObj]);
                    setRenderedCount(i);
                } catch (pageErr) {
                    console.error(`Error rendering page ${i}:`, pageErr);
                }
            }
            setLoadingStage('workspace');
            await new Promise(resolve => setTimeout(resolve, 400));
        } catch (err) {
            console.error("PDF.js Load Error:", err);
            setError(`Failed to load PDF: ${err.message || "Unknown error"}`);
        } finally {
            setLoading(false);
        }
    };

    const parseRange = (text, maxPages) => {
        const activePages = new Set();
        const segments = text.replace(/\s+/g, '').split(',');
        
        for (const segment of segments) {
            if (!segment) continue;
            if (segment.includes('-')) {
                const [startStr, endStr] = segment.split('-');
                const start = parseInt(startStr, 10);
                const end = parseInt(endStr, 10);
                if (!isNaN(start) && !isNaN(end)) {
                    const s = Math.max(1, Math.min(start, end));
                    const e = Math.min(maxPages, Math.max(start, end));
                    for (let i = s; i <= e; i++) {
                        activePages.add(i);
                    }
                }
            } else {
                const val = parseInt(segment, 10);
                if (!isNaN(val) && val >= 1 && val <= maxPages) {
                    activePages.add(val);
                }
            }
        }
        return activePages;
    };

    const generateRangeString = (pagesSet) => {
        const sortedPages = Array.from(pagesSet).sort((a, b) => a - b);
        if (sortedPages.length === 0) return '';
        
        const ranges = [];
        let start = sortedPages[0];
        let end = sortedPages[0];
        
        for (let i = 1; i <= sortedPages.length; i++) {
            if (i < sortedPages.length && sortedPages[i] === end + 1) {
                end = sortedPages[i];
            } else {
                if (start === end) {
                    ranges.push(`${start}`);
                } else {
                    ranges.push(`${start}-${end}`);
                }
                if (i < sortedPages.length) {
                    start = sortedPages[i];
                    end = sortedPages[i];
                }
            }
        }
        return ranges.join(', ');
    };

    const togglePageSelection = (pageNum) => {
        setSelectedPages(prev => {
            const next = new Set(prev);
            if (next.has(pageNum)) {
                next.delete(pageNum);
            } else {
                next.add(pageNum);
            }
            setRangeInput(generateRangeString(next));
            return next;
        });
    };

    const debouncedParseRange = useDebouncedCallback((val, total) => {
        const parsed = parseRange(val, total);
        setSelectedPages(parsed);
    }, 180);

    const handleRangeInputChange = (e) => {
        const val = e.target.value;
        setRangeInput(val);
        debouncedParseRange(val, pages.length);
    };

    const selectAll = () => {
        const next = new Set(Array.from({ length: pages.length }, (_, i) => i + 1));
        setSelectedPages(next);
        setRangeInput(generateRangeString(next));
    };

    const deselectAll = () => {
        setSelectedPages(new Set());
        setRangeInput('');
    };

    const invertSelection = () => {
        const next = new Set();
        for (let i = 1; i <= pages.length; i++) {
            if (!selectedPages.has(i)) {
                next.add(i);
            }
        }
        setSelectedPages(next);
        setRangeInput(generateRangeString(next));
    };

    const downloadPdfBlob = (pdfBytes, filename) => {
        const blob = new Blob([pdfBytes], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    };

    const handleExtractSelected = async () => {
        if (!file || selectedPages.size === 0) return;
        
        setProcessing(true);
        setError(null);
        setSuccess(null);

        try {
            const arrayBuffer = await file.arrayBuffer();
            const pdfDoc = await PDFDocument.load(arrayBuffer);
            const newPdf = await PDFDocument.create();
            const sortedSelectedIndices = Array.from(selectedPages).sort((a, b) => a - b);
            const indicesToCopy = sortedSelectedIndices.map(pNum => pNum - 1);
            const copiedPages = await newPdf.copyPages(pdfDoc, indicesToCopy);
            
            copiedPages.forEach((p, index) => {
                const pNum = sortedSelectedIndices[index];
                const pageState = pages.find(page => page.pageNumber === pNum);
                if (pageState) {
                    if (pageState.rotation) {
                        p.setRotation(degrees(pageState.rotation));
                    }
                    if (pageState.crop) {
                        const { width, height } = p.getSize();
                        const cropX = (pageState.crop.x / 100) * width;
                        const cropY = (pageState.crop.y / 100) * height;
                        const cropW = (pageState.crop.w / 100) * width;
                        const cropH = (pageState.crop.h / 100) * height;
                        
                        p.setCropBox(
                            cropX,
                            height - cropY - cropH,
                            cropW,
                            cropH
                        );
                    }
                }
                newPdf.addPage(p);
            });
            
            const pdfBytes = await newPdf.save();
            const outName = `${outputName.trim() || 'split_document'}.pdf`;
            downloadPdfBlob(pdfBytes, outName);
            
            setSuccess(`Successfully extracted ${selectedPages.size} pages!`);
            setTimeout(() => setSuccess(null), 3000);
        } catch (err) {
            console.error("Extraction Error:", err);
            setError("Failed to extract pages. The PDF might be corrupted or protected.");
        } finally {
            setProcessing(false);
        }
    };

    const handleSplitAllToZip = async (onlySelected = false) => {
        if (!file || pages.length === 0) return;

        const pagesToSplit = onlySelected 
            ? Array.from(selectedPages).sort((a, b) => a - b)
            : Array.from({ length: pages.length }, (_, i) => i + 1);

        if (pagesToSplit.length === 0) {
            setError("Please select at least one page to split.");
            return;
        }

        setProcessing(true);
        setError(null);
        setSuccess(null);

        try {
            const arrayBuffer = await file.arrayBuffer();
            const zip = new JSZip();
            
            const fileBaseName = outputName.trim() || 'split_page';
            
            for (const pageNum of pagesToSplit) {
                const pdfDoc = await PDFDocument.load(arrayBuffer);
                const singlePdf = await PDFDocument.create();
                const [copiedPage] = await singlePdf.copyPages(pdfDoc, [pageNum - 1]);

                const pageState = pages.find(page => page.pageNumber === pageNum);
                if (pageState) {
                    if (pageState.rotation) {
                        copiedPage.setRotation(degrees(pageState.rotation));
                    }
                    if (pageState.crop) {
                        const { width, height } = copiedPage.getSize();
                        const cropX = (pageState.crop.x / 100) * width;
                        const cropY = (pageState.crop.y / 100) * height;
                        const cropW = (pageState.crop.w / 100) * width;
                        const cropH = (pageState.crop.h / 100) * height;
                        
                        copiedPage.setCropBox(
                            cropX,
                            height - cropY - cropH,
                            cropW,
                            cropH
                        );
                    }
                }
                singlePdf.addPage(copiedPage);
                
                const pdfBytes = await singlePdf.save();
                zip.file(`${fileBaseName}_page_${String(pageNum).padStart(3, '0')}.pdf`, pdfBytes);
            }
            
            const zipContent = await zip.generateAsync({ type: 'blob' });
            const url = URL.createObjectURL(zipContent);
            const link = document.createElement('a');
            link.href = url;
            link.download = `${fileBaseName}_pages.zip`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);

            setSuccess(`Successfully split and zipped ${pagesToSplit.length} pages!`);
            setTimeout(() => setSuccess(null), 3000);
        } catch (err) {
            console.error("ZIP Splitting Error:", err);
            setError("Failed to split and bundle PDF pages. The file might be corrupted or protected.");
        } finally {
            setProcessing(false);
        }
    };

    const reset = () => {
        setFile(null);
        setPages([]);
        setTotalPages(0);
        setSelectedPages(new Set());
        setRangeInput('');
        setOutputName('');
        setError(null);
        setSuccess(null);
    };

    const modalProps = useMemo(() => {
        if (loading) {
            const progressVal = totalPages > 0 ? Math.round(5 + (renderedCount / totalPages) * 90) : 5;
            const finalProgressVal = loadingStage === 'workspace' ? 100 : Math.min(progressVal, 99);
            let subtitle = 'Reading PDF metadata...';
            let statusText = 'Analyzing pages...';
            if (loadingStage === 'previews') {
                subtitle = `Rendering page ${renderedCount} of ${totalPages}...`;
                statusText = 'Extracting previews...';
            } else if (loadingStage === 'workspace') {
                subtitle = 'Rendering layout workspace...';
                statusText = 'Finalizing...';
            }
            return {
                title: 'Processing Document',
                subtitle,
                progress: finalProgressVal,
                statusText,
                steps: [
                    { id: 1, label: 'Reading PDF metadata', status: loadingStage === 'metadata' ? 'active' : 'completed' },
                    { id: 2, label: 'Extracting sequential page previews', status: loadingStage === 'metadata' ? 'pending' : (loadingStage === 'previews' ? 'active' : 'completed') },
                    { id: 3, label: 'Rendering layout workspace', status: loadingStage === 'workspace' ? 'active' : 'pending' }
                ]
            };
        } else if (processing) {
            const progressVal = totalPages > 0 ? Math.round(10 + (compiledCount / totalPages) * 80) : 10;
            const finalProgressVal = compileStage === 'save' ? 100 : Math.min(progressVal, 99);
            let subtitle = 'Analyzing layout parameters...';
            let statusText = 'Preparing layout...';
            if (compileStage === 'compile') {
                subtitle = `Extracting sheet ${compiledCount} of ${totalPages}...`;
                statusText = 'Processing...';
            } else if (compileStage === 'save') {
                subtitle = 'Generating download file...';
                statusText = 'Finalizing PDF...';
            }
            return {
                title: 'Processing Document',
                subtitle,
                progress: finalProgressVal,
                statusText,
                steps: [
                    { id: 1, label: 'Reading selected pages layout', status: compileStage === 'analyze' ? 'active' : 'completed' },
                    { id: 2, label: 'Extracting & compiling pages', status: compileStage === 'analyze' ? 'pending' : (compileStage === 'compile' ? 'active' : 'completed') },
                    { id: 3, label: 'Generating download file', status: compileStage === 'save' ? 'active' : 'pending' }
                ]
            };
        }
        return null;
    }, [loading, loadingStage, renderedCount, totalPages, processing, compileStage, compiledCount, totalSheets]);

    return (
        <main className="container pop-in pdf-split-container" style={{ paddingBottom: '4rem' }}>
            <SEO title="Split PDF Pages Online for Free – PDF Splitter" description="Split PDF pages online for free. Extract pages from PDF files or split a PDF into multiple documents quickly and securely in your browser. Free tools by Noteground." />
            <div className="compact-header-row" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'transparent', border: 'none', boxShadow: 'none', padding: '0.25rem 0', marginBottom: '1.25rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <button onClick={() => navigate('/workspace')} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#475569', background: '#f1f5f9', border: 'none', borderRadius: '50%', cursor: 'pointer', transition: 'all 0.2s' }} className="btn-back-compact" title="Back">
                        <ChevronLeft size={16} />
                    </button>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div style={{ background: '#ffe4e6', color: '#f43f5e', borderRadius: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', width: '28px', height: '28px' }}>
                            <Scissors size={16} />
                        </div>
                        <h2 className="studio-title">Split PDF Studio</h2>
                    </div>
                </div>
                {file && (
                    <button onClick={reset} style={{ color: '#64748b', background: '#f1f5f9', border: 'none', borderRadius: '50%', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.2s' }} className="btn-clear-compact" title="Clear All">
                        <X size={16} />
                    </button>
                )}
            </div>

            <div className={`merge-layout-grid ${file ? 'has-files' : ''}`}>
                <div className="merge-main">
                    {!file ? (
                        <div className="pdf-upload-container">
                            <div 
                                onClick={() => fileInputRef.current.click()}
                                className="dropzone"
                            >
                                <input type="file" ref={fileInputRef} onChange={handleFileChange} accept="application/pdf" style={{ display: 'none' }} />
                                <div className="upload-icon-box">
                                    <Upload size={28} />
                                </div>
                                <h3>Drag & Drop PDF here</h3>
                                <p className="dropzone-sub">or click to browse your local files</p>
                                <span className="file-limit-badge">PDF Format Only • Max 50MB</span>
                            </div>

                            <div className="upload-features-grid">
                                <div className="feature-item">
                                    <div className="feature-icon"><Scissors size={18} /></div>
                                    <div>
                                        <h4>Custom Ranges</h4>
                                        <p>Split specific pages or convert selections into separate files instantly.</p>
                                    </div>
                                </div>
                                <div className="feature-item">
                                    <div className="feature-icon"><LayoutGrid size={18} /></div>
                                    <div>
                                        <h4>Interactive Editor</h4>
                                        <p>Preview pages, crop margins, rotate orientation, or flip sheets on the fly.</p>
                                    </div>
                                </div>
                                <div className="feature-item">
                                    <div className="feature-icon"><Shield size={18} /></div>
                                    <div>
                                        <h4>Secure Processing</h4>
                                        <p>All page processing happens locally in your browser. Complete privacy.</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="split-workspace-container">
                            <div className="uploaded-file-banner" style={{ display: 'flex', alignItems: 'center', background: 'white', padding: '0.75rem 1.25rem', border: '1px solid #e2e8f0', borderLeft: '4px solid #f43f5e', marginBottom: '1rem', gap: '0.75rem' }}>
                                <FileText size={20} color="#f43f5e" />
                                <div style={{ flex: 1, minWidth: 0 }}>
                                    <h3 style={{ margin: 0, fontSize: '0.85rem', fontWeight: '800', color: '#1e293b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                        {file.name}
                                    </h3>
                                    <p style={{ margin: 0, fontSize: '0.7rem', color: '#64748b', fontWeight: '600' }}>
                                        {(file.size / (1024 * 1024)).toFixed(2)} MB • {totalPages} Pages
                                    </p>
                                </div>
                            </div>

                            <div className="split-grid-toolbar">
                                <div className="toolbar-details">
                                    <h3>Page Selection</h3>
                                    <p style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                        <span>Selected {selectedPages.size} of {pages.length} pages</span>
                                        {pages.length < totalPages && (
                                            <span style={{ color: '#f43f5e', fontWeight: '800', fontSize: '0.68rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                                <RotateCw className="spin" size={10} /> Rendering pages ({pages.length}/{totalPages})...
                                            </span>
                                        )}
                                    </p>
                                </div>
                                <div className="toolbar-actions">
                                    <button onClick={selectAll} className="btn-toolbar-sec">Select All</button>
                                    <button onClick={deselectAll} className="btn-toolbar-sec">Deselect All</button>
                                    <button onClick={invertSelection} className="btn-toolbar-sec">Invert</button>
                                </div>
                            </div>

                            <div className="split-workspace">
                                {pages.length === 0 && loading ? (
                                    <div className="loader-container">
                                        <RotateCw className="spin" size={32} />
                                        <p>Rendering high-fidelity thumbnails...</p>
                                    </div>
                                ) : (
                                    <div className="split-grid">
                                        {pages.map((page, index) => (
                                            <PageSelectionCard 
                                                key={page.id} 
                                                page={page} 
                                                index={index}
                                                totalPages={pages.length}
                                                isSelected={selectedPages.has(page.pageNumber)}
                                                onToggle={togglePageSelection}
                                                onPreview={openEditor}
                                                onSwap={(fromIdx, toIdx) => {
                                                    if (toIdx < fromIdx) swapLeft(fromIdx);
                                                    else swapRight(fromIdx);
                                                }}
                                                onDragStart={handleDragStart}
                                                onDragOver={handleDragOver}
                                                onDrop={handleDrop}
                                                onDragEnd={handleDragEnd}
                                                onPointerDown={handleMouseDown}
                                                onPointerMove={handleMouseMove}
                                                onPointerUp={handleMouseUp}
                                                onPointerLeave={handleMouseLeave}
                                                dragEnabled={dragEnabledIdx === index}
                                                draggingIdx={draggingIdx}
                                                dragOverIdx={dragOverIdx}
                                            />
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>

                {file && pages.length > 0 && (
                    <aside className="merge-sidebar">
                        <div className="status-card">
                            <h4>Split Settings</h4>
                            
                            <div className="control-group">
                                <label className="control-label-header">Page Ranges</label>
                                <input 
                                    type="text" 
                                    className="soft-input-studio"
                                    value={rangeInput}
                                    onChange={handleRangeInputChange}
                                    placeholder="e.g. 1-3, 5, 8-10"
                                    style={{ borderRadius: 0 }}
                                />
                                <span className="help-text-sidebar">
                                    Separate page numbers or ranges with commas.
                                </span>
                            </div>

                            <div className="control-group" style={{ marginTop: '1.25rem' }}>
                                <label className="control-label-header">Output Filename</label>
                                <div style={{ display: 'flex', alignItems: 'center' }}>
                                    <input 
                                        type="text" 
                                        className="soft-input-studio"
                                        value={outputName}
                                        onChange={(e) => setOutputName(e.target.value)}
                                        placeholder="Enter name..."
                                        style={{ borderRadius: 0, padding: '0.55rem 0.75rem', fontWeight: 'bold' }}
                                    />
                                    <span style={{ marginLeft: '0.5rem', fontSize: '0.75rem', fontWeight: 'bold', color: '#64748b' }}>.pdf/.zip</span>
                                </div>
                            </div>

                            <div className="split-actions-container">
                                <button 
                                    className="btn-split-primary"
                                    onClick={handleExtractSelected}
                                    disabled={processing || selectedPages.size === 0}
                                    style={{ background: '#f43f5e', border: 'none', color: 'white', borderRadius: 0 }}
                                >
                                    {processing ? (
                                        <RotateCw className="spin" size={16} />
                                    ) : (
                                        <><Download size={16} /> Extract Range as PDF</>
                                    )}
                                </button>

                                <button 
                                    className="btn-split-secondary"
                                    onClick={() => handleSplitAllToZip(true)}
                                    disabled={processing || selectedPages.size === 0}
                                    style={{ borderRadius: 0 }}
                                >
                                    {processing ? (
                                        <RotateCw className="spin" size={16} />
                                    ) : (
                                        <><Split size={16} /> Split Selection into ZIP</>
                                    )}
                                </button>

                                <button 
                                    className="btn-split-tertiary"
                                    onClick={() => handleSplitAllToZip(false)}
                                    disabled={processing}
                                    style={{ borderRadius: 0 }}
                                >
                                    {processing ? (
                                        <RotateCw className="spin" size={16} />
                                    ) : (
                                        <><LayoutGrid size={16} /> Split All Pages into ZIP</>
                                    )}
                                </button>
                            </div>
                        </div>
                    </aside>
                )}
            </div>

            {error && (
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="error-toast">
                    <AlertCircle color="#ef4444" size={20} />
                    <span>{error}</span>
                    <button onClick={() => setError(null)} className="toast-close-btn"><X size={18} /></button>
                </motion.div>
            )}

            {success && (
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="success-toast">
                    <Check color="white" size={20} />
                    <span>{success}</span>
                </motion.div>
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
                                            <button onClick={() => setPreviewPage(null)} className="btn-back-main">
                                                <ChevronLeft size={20} /> <span className="hide-on-mobile">Back</span><span className="show-on-mobile">Cancel</span>
                                            </button>
                                            <span className="page-title">Editing Page {previewPage.pageNumber}</span>
                                            <div className="header-actions">
                                                <button 
                                                    onClick={applyToAllPages} 
                                                    className="btn-apply-all-header"
                                                    title="Apply Current Settings to All Pages"
                                                >
                                                    Apply to All
                                                </button>
                                                <button onClick={saveEdit} className="btn-save-top">Apply <span className="hide-on-mobile">Changes</span></button>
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
                                                    // Calculate dynamic aspect ratio based on rotation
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
                                                        src={previewPage.thumbnail}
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
                                                                {/* Corner Handles */}
                                                                <div className="handle tl" onPointerDown={(e) => handleCropPointerDown(e, 'tl')} />
                                                                <div className="handle tr" onPointerDown={(e) => handleCropPointerDown(e, 'tr')} />
                                                                <div className="handle bl" onPointerDown={(e) => handleCropPointerDown(e, 'bl')} />
                                                                <div className="handle br" onPointerDown={(e) => handleCropPointerDown(e, 'br')} />
                                                                {/* Edge Handles */}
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

                                        {/* Mobile Zoom/Rotation Toolbar (visible only on mobile) */}
                                        <div className="mobile-toolbar">
                                            <button onClick={() => setEditConfig(c => ({ ...c, zoom: Math.max(c.zoom - 0.2, 0.5) }))} title="Zoom Out"><ZoomOut size={18} /></button>
                                            <button onClick={() => setEditConfig(c => ({ ...c, zoom: Math.min(c.zoom + 0.2, 3) }))} title="Zoom In"><ZoomIn size={18} /></button>
                                            <button onClick={() => setEditConfig(c => ({ ...c, rotation: c.rotation + 90 }))} title="Rotate"><RotateCw size={18} /></button>
                                            <button onClick={() => setEditConfig(c => ({ ...c, flipH: !c.flipH }))} title="Flip Horizontal"><FlipHorizontal size={18} /></button>
                                            <button onClick={() => setEditConfig(c => ({ ...c, flipV: !c.flipV }))} title="Flip Vertical"><FlipVertical size={18} /></button>
                                            <button onClick={() => setIsCropping(!isCropping)} className={isCropping ? 'active' : ''} title="Crop"><Crop size={18} /></button>
                                        </div>
                                    </div>

                                    {/* Right Side: Sidebar Controls */}
                                    <aside className="editor-sidebar">
                                        <div className="sidebar-header">
                                            <h3>Page Settings</h3>
                                            <p>Page {previewPage.pageNumber} of {pages.length}</p>
                                        </div>

                                        <div className="sidebar-content">
                                            <div className="control-group">
                                                <label>Transformation</label>
                                                <div className="tool-grid">
                                                    <button onClick={() => setEditConfig(c => ({ ...c, rotation: c.rotation + 90 }))} className="sidebar-tool" title="Rotate Clockwise">
                                                        <RotateCw size={18} />
                                                        <span>Rotate</span>
                                                    </button>
                                                    <button onClick={() => setEditConfig(c => ({ ...c, flipH: !c.flipH }))} className="sidebar-tool" title="Flip Horizontal">
                                                        <FlipHorizontal size={18} />
                                                        <span>Flip H</span>
                                                    </button>
                                                    <button onClick={() => setEditConfig(c => ({ ...c, flipV: !c.flipV }))} className="sidebar-tool" title="Flip Vertical">
                                                        <FlipVertical size={18} />
                                                        <span>Flip V</span>
                                                    </button>
                                                </div>
                                            </div>

                                            <div className="control-group">
                                                <label>View & Zoom</label>
                                                <div className="zoom-row">
                                                    <div className="zoom-controls">
                                                        <button onClick={() => setEditConfig(c => ({ ...c, zoom: Math.max(c.zoom - 0.2, 0.5) }))} className="zoom-btn" title="Zoom Out"><ZoomOut size={14} /></button>
                                                        <div className="zoom-value">{Math.round(editConfig.zoom * 100)}%</div>
                                                        <button onClick={() => setEditConfig(c => ({ ...c, zoom: Math.min(c.zoom + 0.2, 3) }))} className="zoom-btn" title="Zoom In"><ZoomIn size={14} /></button>
                                                    </div>
                                                    <button onClick={() => setEditConfig(c => ({ ...c, zoom: 1 }))} className="btn-reset-view">Reset View</button>
                                                </div>
                                            </div>

                                            <div className="control-group">
                                                <label>Advanced Edits</label>
                                                <div className="crop-row">
                                                    <button
                                                        onClick={() => setIsCropping(!isCropping)}
                                                        className={`btn-sidebar-action ${isCropping ? 'active' : ''}`}
                                                    >
                                                        <Crop size={18} />
                                                        <span>{isCropping ? 'Disable Crop' : 'Crop Page'}</span>
                                                    </button>
                                                    {isCropping && (
                                                        <button 
                                                            onClick={() => setEditConfig(c => ({ ...c, crop: { x: 0, y: 0, w: 100, h: 100 } }))} 
                                                            className="btn-reset-crop"
                                                        >
                                                            Reset Crop
                                                        </button>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="control-group" style={{ marginTop: 'auto', paddingTop: '1rem', borderTop: '1px dashed #e2e8f0' }}>
                                                <button 
                                                    onClick={applyToAllPages}
                                                    className="btn-apply-all"
                                                    title="Apply current rotation, flips, and crop settings to all pages"
                                                >
                                                    <Copy size={16} /> Apply Settings to All Pages
                                                </button>
                                            </div>
                                        </div>

                                        <div className="sidebar-footer">
                                            <button onClick={() => setPreviewPage(null)} className="btn-sidebar-cancel">Cancel</button>
                                            <button onClick={saveEdit} className="btn-sidebar-save">Apply Changes</button>
                                        </div>
                                    </aside>
                                </div>
                            </motion.div>
                        </motion.div>
                    )}
                </AnimatePresence>,
                document.body
            )}

            {createPortal(
                <AnimatePresence>
                    {modalProps && (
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
                                        {loading ? (
                                            <Upload size={20} className="pulse-icon animate-pulse" />
                                        ) : (
                                            <Scissors size={20} className="pulse-icon" />
                                        )}
                                    </div>
                                </div>
                                <h3>{modalProps.title}</h3>
                                <p className="progress-status-msg">{modalProps.subtitle}</p>
                                
                                <div className="premium-progress-wrapper">
                                    <div className="progress-bar-container">
                                        <div 
                                            className="progress-bar-fill" 
                                            style={{ width: `${modalProps.progress}%` }}
                                        >
                                            <div className="progress-bar-glow-tip"></div>
                                        </div>
                                    </div>
                                    <div className="progress-metrics-row">
                                        <span className="progress-percentage-label">{modalProps.progress}%</span>
                                        <span className="estimated-time-label">
                                            {modalProps.progress > 0 ? `Est. remaining: ${Math.ceil((100 - modalProps.progress) * 0.15)}s` : 'Analyzing pages...'}
                                        </span>
                                    </div>
                                </div>

                                <div className="progress-steps-list">
                                    {modalProps.steps.map((step) => (
                                        <div key={step.id} className={`step-item ${step.status}`}>
                                            <span className="step-bullet">
                                                {step.status === 'completed' ? '✓' : step.status === 'active' ? '↻' : '●'}
                                            </span>
                                            <span className="step-text">{step.label}</span>
                                        </div>
                                    ))}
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
                    box-sizing: border-box;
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
                
                .pdf-split-container {
                    padding-top: 1rem;
                }
                .compact-header-row {
                    padding: 0.65rem 1.25rem;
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
                .studio-title {
                    font-size: 1.05rem;
                    font-weight: 900;
                    color: #1e293b;
                    margin: 0;
                    line-height: 1;
                    display: inline-flex;
                    align-items: center;
                }
                .control-label-header {
                    font-size: 0.72rem;
                    text-transform: uppercase;
                    color: #64748b;
                    font-weight: 800;
                    margin-bottom: 0.5rem;
                    display: block;
                }

                /* Editor Overlay & Modal */
                body.body-editor-active .nav-header,
                body.body-editor-active .bottom-nav,
                body.body-editor-active .floating-help-btn {
                    display: none !important;
                }

                .editor-overlay { 
                    position: fixed; 
                    inset: 0; 
                    background: rgba(2, 6, 23, 0.85); 
                    backdrop-filter: blur(12px);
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
                    background: #0f172a;
                    display: flex;
                    flex-direction: column;
                    animation: modalScaleUp 0.25s cubic-bezier(0.16, 1, 0.3, 1);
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

                /* Left Side: Preview */
                .editor-preview-area {
                    flex: 1;
                    display: flex;
                    flex-direction: column;
                    background: #090d16;
                    position: relative;
                    overflow: hidden;
                    min-height: 0;
                }

                .preview-header {
                    display: flex;
                    padding: 0.8rem 1.5rem;
                    background: #0f172a;
                    border-bottom: 1px solid #1e293b;
                    align-items: center;
                    justify-content: space-between;
                    box-shadow: 0 2px 10px rgba(0,0,0,0.2);
                    z-index: 100;
                }

                .btn-back-main {
                    display: flex;
                    align-items: center;
                    gap: 6px;
                    background: transparent;
                    border: 1px solid #334155;
                    border-radius: 0;
                    padding: 0.4rem 0.8rem;
                    color: #94a3b8;
                    font-weight: 700;
                    cursor: pointer;
                    font-size: 0.75rem;
                    transition: all 0.2s;
                }
                .btn-back-main:hover {
                    color: white;
                    border-color: #cbd5e1;
                    background: rgba(255,255,255,0.05);
                }

                .page-title {
                    font-weight: 800;
                    color: white;
                    font-size: 0.85rem;
                    text-transform: uppercase;
                    letter-spacing: 0.05em;
                }

                .header-actions {
                    display: flex;
                    gap: 0.5rem;
                }

                .btn-save-top, .btn-apply-all-header {
                    background: #f43f5e;
                    color: white;
                    border: none;
                    padding: 0.4rem 0.8rem;
                    border-radius: 0;
                    font-weight: 700;
                    cursor: pointer;
                    font-size: 0.75rem;
                    transition: all 0.2s;
                }
                .btn-save-top:hover {
                    background: #e11d48;
                    box-shadow: 0 4px 12px rgba(244, 63, 94, 0.3);
                }
                .btn-apply-all-header {
                    background: transparent;
                    color: #cbd5e1;
                    border: 1px solid #334155;
                }
                .btn-apply-all-header:hover {
                    color: white;
                    border-color: #cbd5e1;
                    background: rgba(255,255,255,0.05);
                }

                .preview-canvas-container {
                    flex: 1;
                    padding: 2rem;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    overflow: hidden;
                    background-color: #090d16;
                    background-image: 
                        radial-gradient(#1e293b 1px, transparent 1px),
                        radial-gradient(#1e293b 1px, transparent 1px);
                    background-size: 20px 20px;
                    background-position: 0 0, 10px 10px;
                    min-height: 0;
                }

                .crop-viewport {
                    max-width: 100%;
                    max-height: 100%;
                    background: transparent;
                    box-shadow: none;
                    border: none;
                }

                .crop-viewport img {
                    background: transparent;
                    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.6);
                    border: 1px solid rgba(255, 255, 255, 0.1);
                    border-radius: 0;
                }

                /* Right Side: Sidebar */
                .editor-sidebar {
                    width: 320px;
                    background: #090d16;
                    border-left: 1px solid #1e293b;
                    display: flex;
                    flex-direction: column;
                    z-index: 10;
                    box-shadow: -5px 0 20px rgba(0,0,0,0.15);
                }

                .sidebar-header {
                    padding: 1rem 1.25rem;
                    border-bottom: 1px solid #1e293b;
                }

                .sidebar-header h3 {
                    margin: 0;
                    font-size: 0.9rem;
                    font-weight: 900;
                    color: white;
                    text-transform: uppercase;
                    letter-spacing: 0.05em;
                }

                .sidebar-header p {
                    margin: 0.25rem 0 0 0;
                    font-size: 0.72rem;
                    color: #64748b;
                    font-weight: 700;
                }

                .sidebar-content {
                    flex: 1;
                    padding: 1.25rem;
                    overflow-y: auto;
                    display: flex;
                    flex-direction: column;
                    gap: 1.5rem;
                }

                .control-group {
                    display: flex;
                    flex-direction: column;
                    gap: 0.6rem;
                }

                .control-group label {
                    font-size: 0.65rem;
                    font-weight: 800;
                    text-transform: uppercase;
                    letter-spacing: 0.08em;
                    color: #64748b;
                }

                .tool-grid {
                    display: grid;
                    grid-template-columns: repeat(3, 1fr);
                    gap: 0.5rem;
                }

                .sidebar-tool {
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    gap: 0.4rem;
                    padding: 0.75rem 0.35rem;
                    background: #0f172a;
                    border: 1px solid #1e293b;
                    border-radius: 0;
                    color: #cbd5e1;
                    cursor: pointer;
                    transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
                }

                .sidebar-tool:hover {
                    background: #1e293b;
                    border-color: #f43f5e;
                    color: #f43f5e;
                }

                .sidebar-tool span {
                    font-size: 0.62rem;
                    font-weight: 800;
                    color: #94a3b8;
                    text-transform: uppercase;
                    letter-spacing: 0.03em;
                }
                
                .zoom-row { display: flex; flex-direction: column; gap: 0.5rem; }
                .crop-row { display: flex; flex-direction: column; gap: 0.5rem; }

                .zoom-controls {
                    display: flex;
                    align-items: center;
                    background: #0f172a;
                    border: 1px solid #1e293b;
                    border-radius: 0;
                    padding: 0.3rem;
                }

                .zoom-btn {
                    width: 32px;
                    height: 32px;
                    border: none;
                    background: #1e293b;
                    border-radius: 0;
                    color: #cbd5e1;
                    cursor: pointer;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    transition: all 0.2s;
                }
                .zoom-btn:hover {
                    background: #f43f5e;
                    color: white;
                }

                .zoom-value {
                    flex: 1;
                    text-align: center;
                    font-size: 0.8rem;
                    font-weight: 900;
                    color: white;
                    font-family: monospace;
                }

                .btn-reset-view {
                    background: transparent;
                    border: none;
                    font-size: 0.65rem;
                    color: #f43f5e;
                    font-weight: 800;
                    cursor: pointer;
                    text-align: left;
                    padding: 0;
                    text-transform: uppercase;
                    letter-spacing: 0.05em;
                    width: max-content;
                    transition: color 0.2s;
                }
                .btn-reset-view:hover {
                    color: #e11d48;
                }

                .btn-sidebar-action {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 0.5rem;
                    padding: 0.65rem;
                    background: #0f172a;
                    border: 1px solid #1e293b;
                    border-radius: 0;
                    font-weight: 800;
                    color: #cbd5e1;
                    cursor: pointer;
                    font-size: 0.75rem;
                    text-transform: uppercase;
                    letter-spacing: 0.05em;
                    transition: all 0.2s;
                }
                .btn-sidebar-action:hover {
                    border-color: #f43f5e;
                    color: #f43f5e;
                    background: rgba(244, 63, 94, 0.02);
                }

                .btn-sidebar-action.active {
                    background: #f43f5e;
                    border-color: #f43f5e;
                    color: white;
                }

                .crop-sidebar-info {
                    padding: 0.75rem;
                    background: #0f172a;
                    border: 1px solid #1e293b;
                    border-radius: 0;
                    font-size: 0.7rem;
                    color: #94a3b8;
                    line-height: 1.45;
                }

                .btn-reset-crop {
                    margin-top: 0.5rem;
                    background: transparent;
                    border: 1px solid #334155;
                    padding: 5px 10px;
                    border-radius: 0;
                    font-size: 0.68rem;
                    color: #cbd5e1;
                    font-weight: 700;
                    cursor: pointer;
                    width: 100%;
                    text-transform: uppercase;
                    letter-spacing: 0.05em;
                    transition: all 0.2s;
                }
                .btn-reset-crop:hover {
                    border-color: #cbd5e1;
                    color: white;
                    background: rgba(255,255,255,0.02);
                }

                .btn-apply-all {
                    background: transparent;
                    border: 1px solid #334155;
                    padding: 0.65rem;
                    border-radius: 0;
                    font-size: 0.72rem;
                    color: #cbd5e1;
                    font-weight: 800;
                    cursor: pointer;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 0.5rem;
                    transition: all 0.2s;
                    text-transform: uppercase;
                    letter-spacing: 0.05em;
                    width: 100%;
                }
                .btn-apply-all:hover {
                    background: rgba(244, 63, 94, 0.05);
                    border-color: #f43f5e;
                    color: #f43f5e;
                }

                .sidebar-footer {
                    padding: 1rem 1.25rem;
                    border-top: 1px solid #1e293b;
                    display: flex;
                    flex-direction: row;
                    gap: 0.75rem;
                    background: #090d16;
                }

                .btn-sidebar-save {
                    flex: 1.3;
                    background: #f43f5e;
                    color: white;
                    border: none;
                    padding: 0.75rem;
                    border-radius: 0;
                    font-weight: 800;
                    cursor: pointer;
                    font-size: 0.78rem;
                    text-transform: uppercase;
                    letter-spacing: 0.05em;
                    transition: all 0.2s;
                }
                .btn-sidebar-save:hover {
                    background: #e11d48;
                    box-shadow: 0 4px 12px rgba(244, 63, 94, 0.3);
                }

                .btn-sidebar-cancel {
                    flex: 1;
                    background: transparent;
                    color: #ef4444;
                    border: 1px solid #ef4444;
                    padding: 0.75rem;
                    border-radius: 0;
                    font-weight: 800;
                    cursor: pointer;
                    font-size: 0.78rem;
                    text-align: center;
                    text-transform: uppercase;
                    letter-spacing: 0.05em;
                    transition: all 0.2s;
                }
                .btn-sidebar-cancel:hover {
                    background: rgba(239, 68, 68, 0.05);
                }

                /* Cropping Styles */
                .crop-mask-overlay { position: absolute; inset: 0; background: rgba(0,0,0,0.55); pointer-events: none; z-index: 10; }
                .crop-selector { position: absolute; border: 1.5px solid #f43f5e; box-shadow: 0 0 0 1px rgba(255,255,255,0.4), inset 0 0 10px rgba(0,0,0,0.3); background: transparent; pointer-events: auto; }
                
                /* Grid Lines */
                .crop-grid-line-h { position: absolute; left: 0; right: 0; height: 1px; border-top: 1px dashed rgba(255,255,255,0.35); pointer-events: none; }
                .crop-grid-line-h.h1 { top: 33.33%; }
                .crop-grid-line-h.h2 { top: 66.66%; }
                .crop-grid-line-v { position: absolute; top: 0; bottom: 0; width: 1px; border-left: 1px dashed rgba(255,255,255,0.35); pointer-events: none; }
                .crop-grid-line-v.v1 { left: 33.33%; }
                .crop-grid-line-v.v2 { left: 66.66%; }

                /* Handles */
                .handle { position: absolute; z-index: 20; touch-action: none; transition: transform 0.1s; }
                
                /* Corner brackets style */
                .handle.tl { top: -3px; left: -3px; width: 18px; height: 18px; border-top: 3px solid #f43f5e; border-left: 3px solid #f43f5e; cursor: nwse-resize; }
                .handle.tr { top: -3px; right: -3px; width: 18px; height: 18px; border-top: 3px solid #f43f5e; border-right: 3px solid #f43f5e; cursor: nesw-resize; }
                .handle.bl { bottom: -3px; left: -3px; width: 18px; height: 18px; border-bottom: 3px solid #f43f5e; border-left: 3px solid #f43f5e; cursor: nesw-resize; }
                .handle.br { bottom: -3px; right: -3px; width: 18px; height: 18px; border-bottom: 3px solid #f43f5e; border-right: 3px solid #f43f5e; cursor: nwse-resize; }
                
                /* Edge pill bars style */
                .handle.t { top: -4px; left: 50%; transform: translateX(-50%); width: 24px; height: 8px; background: #f43f5e; border: 1.5px solid white; border-radius: 4px; cursor: ns-resize; box-shadow: 0 1px 3px rgba(0,0,0,0.3); }
                .handle.b { bottom: -4px; left: 50%; transform: translateX(-50%); width: 24px; height: 8px; background: #f43f5e; border: 1.5px solid white; border-radius: 4px; cursor: ns-resize; box-shadow: 0 1px 3px rgba(0,0,0,0.3); }
                .handle.l { left: -4px; top: 50%; transform: translateY(-50%); width: 8px; height: 24px; background: #f43f5e; border: 1.5px solid white; border-radius: 4px; cursor: ew-resize; box-shadow: 0 1px 3px rgba(0,0,0,0.3); }
                .handle.r { right: -4px; top: 50%; transform: translateY(-50%); width: 8px; height: 24px; background: #f43f5e; border: 1.5px solid white; border-radius: 4px; cursor: ew-resize; box-shadow: 0 1px 3px rgba(0,0,0,0.3); }
                
                /* Active state transformations */
                .handle.tl:active, .handle.tr:active, .handle.bl:active, .handle.br:active { transform: scale(1.25); }
                .handle.t:active, .handle.b:active { transform: translateX(-50%) scale(1.25); }
                .handle.l:active, .handle.r:active { transform: translateY(-50%) scale(1.25); }

                /* Mobile Optimization & Bottom Sheet Flow */
                @media (max-width: 1024px) {
                    .editor-sidebar { width: 280px; }
                }

                @media (max-width: 900px) {
                    .editor-overlay { align-items: flex-start; }
                    .editor-modal { 
                        height: 100dvh; 
                        height: 100%;
                        border-radius: 0;
                        animation: none;
                    }
                    .editor-layout-container { 
                        flex-direction: column; 
                        height: calc(100% - 53px); /* Subtract header height */
                    }
                    .editor-preview-area {
                        flex: 1;
                        min-height: 0;
                    }
                    .editor-sidebar { 
                        display: flex !important;
                        flex-direction: column !important;
                        width: 100% !important;
                        height: auto !important;
                        border-left: none;
                        border-top: 1px solid #1e293b;
                        box-shadow: 0 -5px 25px rgba(0,0,0,0.3);
                        padding: 0.75rem !important;
                        background: #0f172a !important;
                    }
                    .sidebar-header {
                        display: none !important;
                    }
                    .sidebar-content {
                        display: grid !important;
                        grid-template-columns: repeat(2, 1fr) !important;
                        gap: 0.75rem 1rem !important;
                        padding: 0 !important;
                        overflow: visible !important;
                    }
                    .sidebar-content .control-group {
                        margin-bottom: 0 !important;
                        display: flex;
                        flex-direction: column;
                        justify-content: flex-start;
                        gap: 0.35rem;
                    }
                    .sidebar-content .control-group label {
                        margin-bottom: 0.15rem !important;
                        font-size: 0.7rem !important;
                        text-transform: uppercase;
                        letter-spacing: 0.05em;
                        color: #64748b;
                    }
                    /* View & Zoom (Column 1 and 2, Row 1) */
                    .sidebar-content .control-group:nth-child(2) {
                        grid-column: span 2 !important;
                    }
                    .zoom-row {
                        display: flex !important;
                        flex-direction: row !important;
                        align-items: center !important;
                        gap: 0.5rem !important;
                    }
                    .zoom-controls {
                        flex: 1.2 !important;
                        height: 34px !important;
                        margin-bottom: 0 !important;
                    }
                    .btn-reset-view {
                        flex: 0.8 !important;
                        margin-top: 0 !important;
                        height: 34px !important;
                        font-size: 0.7rem !important;
                        padding: 0.35rem !important;
                    }
                    /* Transformation (Column 1, Row 2) */
                    .sidebar-content .control-group:nth-child(1) {
                        grid-column: span 1 !important;
                    }
                    /* Advanced Edits (Column 2, Row 2) */
                    .sidebar-content .control-group:nth-child(3) {
                        grid-column: span 1 !important;
                    }
                    .crop-row {
                        display: flex !important;
                        flex-direction: row !important;
                        align-items: center !important;
                        gap: 0.5rem !important;
                    }
                    .btn-sidebar-action, .btn-reset-crop {
                        flex: 1 !important;
                        height: 34px !important;
                        font-size: 0.7rem !important;
                        padding: 0 0.5rem !important;
                    }
                    /* Apply to All (Column 1 and 2, Row 3) */
                    .sidebar-content .control-group:last-child {
                        grid-column: span 2 !important;
                        margin-top: 0.25rem !important;
                        padding-top: 0.5rem !important;
                        border-top: 1px dashed #334155 !important;
                    }
                    .btn-apply-all {
                        padding: 0.45rem !important;
                        font-size: 0.75rem !important;
                    }
                    .tool-grid {
                        display: flex !important;
                        gap: 0.35rem !important;
                    }
                    .sidebar-tool {
                        flex: 1;
                        padding: 0.4rem !important;
                        height: 34px !important;
                        font-size: 0.65rem !important;
                        flex-direction: row !important;
                        justify-content: center;
                        align-items: center;
                        gap: 4px;
                    }
                    .sidebar-tool span {
                        display: none !important;
                    }
                    .zoom-value {
                        font-size: 0.75rem !important;
                    }
                    .sidebar-footer {
                        margin-top: 0.5rem !important;
                        padding-top: 0.5rem !important;
                        border-top: 1px solid #1e293b !important;
                        display: flex;
                        gap: 0.5rem;
                    }
                    .btn-sidebar-cancel, .btn-sidebar-save {
                        flex: 1;
                        padding: 0.5rem !important;
                        height: 38px !important;
                        font-size: 0.75rem !important;
                    }

                    .preview-header { 
                        padding: 0.6rem 1rem;
                        background: #0f172a;
                    }
                    .show-on-mobile { display: inline; }
                    .hide-on-mobile { display: none; }
                    .page-title { font-size: 0.8rem; }
                    .header-actions { display: none !important; }
                    .mobile-toolbar { 
                        display: none !important;
                    }
                    .preview-canvas-container { padding: 0.5rem; }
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

                .split-workspace {
                    background: radial-gradient(circle at 50% 50%, #0f172a 0%, #020617 100%);
                    background-image: 
                        linear-gradient(rgba(244, 63, 94, 0.04) 1.5px, transparent 1.5px),
                        linear-gradient(90deg, rgba(244, 63, 94, 0.04) 1.5px, transparent 1.5px);
                    background-size: 24px 24px;
                    padding: 1.5rem;
                    height: 500px;
                    overflow-y: auto;
                    border: 1px solid rgba(255, 255, 255, 0.05);
                    border-radius: 0;
                    box-sizing: border-box;
                    box-shadow: inset 0 8px 32px rgba(0, 0, 0, 0.4);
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
                    height: 100%;
                    min-height: 250px;
                    gap: 1rem;
                }

                .split-grid-toolbar {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    background: white;
                    border: 1px solid rgba(0,0,0,0.06);
                    padding: 0.8rem 1.25rem;
                    margin-bottom: 1rem;
                    box-shadow: 0 4px 12px rgba(0,0,0,0.02);
                }
                .toolbar-details h3 { font-size: 0.85rem; font-weight: 900; margin: 0 0 0.15rem 0; color: #1e293b; }
                .toolbar-details p { font-size: 0.72rem; color: #64748b; margin: 0; }
                .toolbar-actions { display: flex; gap: 0.5rem; }
                .btn-toolbar-sec {
                    background: #f8fafc;
                    border: 1px solid #cbd5e1;
                    padding: 0.4rem 0.75rem;
                    font-size: 0.7rem;
                    font-weight: 700;
                    color: #475569;
                    cursor: pointer;
                    transition: all 0.2s;
                    border-radius: 0;
                }
                .btn-toolbar-sec:hover {
                    background: #ffe4e6;
                    border-color: #f43f5e;
                    color: #f43f5e;
                }

                .split-grid {
                    display: grid;
                    grid-template-columns: repeat(auto-fill, minmax(130px, 1fr));
                    gap: 0.65rem;
                }

                .pdf-page-card {
                    background: white;
                    cursor: pointer;
                    border: 1.5px solid #cbd5e1;
                    border-radius: 0;
                    display: flex;
                    flex-direction: column;
                    position: relative;
                    transition: transform 0.25s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.25s cubic-bezier(0.16, 1, 0.3, 1), border-color 0.25s;
                    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05), 0 4px 12px rgba(0,0,0,0.03);
                    overflow: hidden;
                }
                .pdf-page-card:hover {
                    transform: translateY(-6px);
                    box-shadow: 0 16px 36px rgba(0, 0, 0, 0.25);
                    border-color: #f43f5e;
                }
                .pdf-page-card.selected {
                    box-shadow: 0 12px 30px rgba(244, 63, 94, 0.22);
                    border: 2px solid #f43f5e;
                }
                .pdf-page-card.dragging {
                    opacity: 0.7;
                    transform: scale(1.02);
                    z-index: 50;
                    box-shadow: 0 25px 50px rgba(0,0,0,0.35);
                }
                .pdf-page-card.drag-over {
                    border: 2px dashed #f43f5e;
                    background: rgba(244, 63, 94, 0.05);
                }
                .pdf-page-card.draggable {
                    cursor: grab;
                }
                .pdf-page-card.draggable:active {
                    cursor: grabbing;
                }

                .floating-arrow {
                    position: absolute;
                    top: 50%;
                    transform: translateY(-50%);
                    background: rgba(255, 255, 255, 0.96);
                    border: 1px solid #e2e8f0;
                    color: #475569;
                    width: 32px;
                    height: 32px;
                    border-radius: 50%;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
                    box-shadow: 0 4px 10px rgba(0, 0, 0, 0.12);
                    z-index: 20;
                    opacity: 1;
                    pointer-events: auto;
                    padding: 0;
                }
                .floating-arrow.left {
                    left: 8px;
                }
                .floating-arrow.right {
                    right: 8px;
                }
                .floating-arrow:hover:not(:disabled) {
                    background: #f43f5e;
                    color: white;
                    border-color: #f43f5e;
                    transform: translateY(-50%) scale(1.1);
                    box-shadow: 0 4px 12px rgba(244, 63, 94, 0.25);
                }
                .floating-arrow:disabled {
                    opacity: 0 !important;
                    pointer-events: none;
                }
                @media (max-width: 768px) {
                    .floating-arrow {
                        width: 26px;
                        height: 26px;
                    }
                    .floating-arrow.left {
                        left: 4px;
                    }
                    .floating-arrow.right {
                        right: 4px;
                    }
                }

                .card-header {
                    position: absolute;
                    top: 0;
                    left: 0;
                    right: 0;
                    padding: 0.5rem;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    z-index: 10;
                }
                .page-badge {
                    background: rgba(15, 23, 42, 0.85);
                    backdrop-filter: blur(8px);
                    border: 1px solid rgba(255,255,255,0.1);
                    color: white;
                    font-family: monospace;
                    font-size: 0.65rem;
                    font-weight: 700;
                    padding: 2px 6px;
                    border-radius: 0;
                }
                
                .page-checkbox {
                    position: absolute;
                    top: 8px;
                    right: 8px;
                    width: 18px;
                    height: 18px;
                    border-radius: 0;
                    border: 1.5px solid #cbd5e1;
                    background: rgba(255, 255, 255, 0.9);
                    backdrop-filter: blur(4px);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    color: white;
                    transition: all 0.2s;
                    z-index: 25;
                    cursor: pointer;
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
                    background: #f8fafc;
                    padding: 0.4rem;
                    aspect-ratio: 1 / 1.25;
                    position: relative;
                    overflow: hidden;
                    cursor: pointer;
                    border-bottom: 1px solid rgba(0, 0, 0, 0.03);
                }
                .page-thumbnail-img {
                    max-width: 98%;
                    max-height: 98%;
                    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.12);
                    border: 1px solid rgba(0, 0, 0, 0.05);
                    display: block;
                    transition: transform 0.3s cubic-bezier(0.16, 1, 0.3, 1);
                }
                .pdf-page-card:hover .page-thumbnail-img {
                    transform: scale(1.03);
                }

                .card-footer {
                    background: white;
                    padding: 0.25rem 0.4rem;
                    display: flex;
                    flex-direction: row;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.4rem;
                    border-top: 1px solid rgba(0, 0, 0, 0.04);
                    border-radius: 0;
                    z-index: 11;
                }
                .page-label {
                    color: #475569;
                    font-weight: 700;
                    font-size: 0.65rem;
                    margin: 0;
                    text-transform: uppercase;
                    letter-spacing: 0.05em;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    flex-shrink: 0;
                }
                .btn-edit-split-page {
                    border: 1px solid rgba(244, 63, 94, 0.08);
                    border-radius: 0;
                    padding: 0.2rem 0.4rem;
                    font-size: 0.62rem;
                    font-weight: 700;
                    background: rgba(244, 63, 94, 0.04);
                    color: #f43f5e;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 4px;
                    height: 26px;
                    transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
                    cursor: pointer;
                    white-space: nowrap;
                    flex-shrink: 0;
                }
                .btn-edit-split-page:hover {
                    background: #f43f5e;
                    border-color: #f43f5e;
                    color: white;
                    box-shadow: 0 4px 10px rgba(244, 63, 94, 0.15);
                }

                .pdf-upload-container {
                    max-width: 800px;
                    margin: 2rem auto;
                    width: 100%;
                    display: flex;
                    flex-direction: column;
                    gap: 2rem;
                }

                .dropzone {
                    height: 280px;
                    border: 2px dashed #cbd5e1;
                    border-radius: 0;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    background: white;
                    transition: all 0.3s cubic-bezier(0.16, 1, 0.3, 1);
                    position: relative;
                    padding: 2rem;
                    box-shadow: 0 1px 3px rgba(0,0,0,0.05);
                }

                .dropzone:hover {
                    border-color: #f43f5e;
                    background: rgba(244, 63, 94, 0.01);
                    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.04);
                }

                .upload-icon-box {
                    width: 56px;
                    height: 56px;
                    background: #f8fafc;
                    border: 1px solid #cbd5e1;
                    color: #f43f5e;
                    border-radius: 0;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    margin-bottom: 1.25rem;
                    transition: all 0.3s cubic-bezier(0.16, 1, 0.3, 1);
                }

                .dropzone:hover .upload-icon-box {
                    background: #f43f5e;
                    color: white;
                    border-color: #f43f5e;
                    transform: translateY(-4px);
                    box-shadow: 0 10px 20px rgba(244, 63, 94, 0.2);
                }

                .dropzone h3 {
                    font-size: 1.1rem;
                    font-weight: 800;
                    margin: 0 0 0.4rem 0;
                    color: #0f172a;
                }

                .dropzone-sub {
                    font-size: 0.8rem;
                    color: #64748b;
                    margin: 0 0 1.25rem 0;
                    font-weight: 500;
                }

                .file-limit-badge {
                    font-size: 0.65rem;
                    font-weight: 800;
                    color: #f43f5e;
                    background: rgba(244, 63, 94, 0.05);
                    padding: 0.3rem 0.75rem;
                    letter-spacing: 0.05em;
                    text-transform: uppercase;
                }

                .upload-features-grid {
                    display: grid;
                    grid-template-columns: repeat(3, 1fr);
                    gap: 1.5rem;
                    border-top: 1px solid #cbd5e1;
                    padding-top: 2rem;
                }

                .feature-item {
                    display: flex;
                    gap: 1rem;
                }

                .feature-icon {
                    width: 36px;
                    height: 36px;
                    background: #f8fafc;
                    border: 1px solid #cbd5e1;
                    color: #475569;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    flex-shrink: 0;
                }

                .feature-item h4 {
                    font-size: 0.85rem;
                    font-weight: 800;
                    color: #0f172a;
                    margin: 0 0 0.25rem 0;
                }

                .feature-item p {
                    font-size: 0.72rem;
                    color: #64748b;
                    margin: 0;
                    line-height: 1.4;
                }

                /* Sidebar Settings */
                .status-card {
                    background: white;
                    border-radius: 0;
                    padding: 1.25rem 1.5rem;
                    box-shadow: 0 4px 12px rgba(0,0,0,0.03);
                    border: 1px solid #e2e8f0;
                    border-left: 4px solid #f43f5e;
                    position: sticky;
                    top: 1rem;
                }
                .status-card h4 { font-size: 0.95rem; font-weight: 900; margin: 0 0 1.25rem 0; color: #1e293b; }
                .help-text-sidebar { font-size: 0.65rem; color: #64748b; margin-top: 0.35rem; display: block; line-height: 1.4; }

                .split-actions-container {
                    margin-top: 1.5rem;
                    display: flex;
                    flex-direction: column;
                    gap: 0.65rem;
                }

                .btn-split-primary, .btn-split-secondary, .btn-split-tertiary {
                    width: 100%;
                    border: none;
                    padding: 0.7rem;
                    font-weight: 800;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 8px;
                    cursor: pointer;
                    transition: all 0.2s ease;
                    font-size: 0.8rem;
                    border-radius: 0;
                }

                .btn-split-primary {
                    background: #1c1c1eff;
                    color: white;
                }
                .btn-split-primary:hover:not(:disabled) {
                    background: #f43f5e;
                    box-shadow: 0 4px 12px rgba(244, 63, 94, 0.25);
                }

                .btn-split-secondary {
                    background: #ffe4e6;
                    border: 1px solid #ffe4e6;
                    color: #e11d48;
                }
                .btn-split-secondary:hover:not(:disabled) {
                    background: #ffe4e6;
                    border-color: #f43f5e;
                }

                .btn-split-tertiary {
                    background: #f8fafc;
                    border: 1px solid #e2e8f0;
                    color: #475569;
                }
                .btn-split-tertiary:hover:not(:disabled) {
                    background: #f1f5f9;
                    border-color: #cbd5e1;
                    color: #1e293b;
                }

                .btn-split-primary:disabled, .btn-split-secondary:disabled, .btn-split-tertiary:disabled {
                    opacity: 0.4;
                    cursor: not-allowed;
                    background: #cbd5e1 !important;
                    border-color: #cbd5e1 !important;
                    color: #64748b !important;
                    box-shadow: none !important;
                }

                /* Toasts */
                .error-toast { 
                    position: fixed; 
                    bottom: 2rem; 
                    left: 50%; 
                    transform: translateX(-50%); 
                    background: white; 
                    padding: 1rem 2rem; 
                    border-radius: 0; 
                    box-shadow: 0 20px 40px rgba(0,0,0,0.1); 
                    display: flex; 
                    align-items: center; 
                    gap: 12px; 
                    z-index: 10000; 
                    border: 1px solid #fee2e2; 
                    border-left: 4px solid #ef4444; 
                }
                .success-toast {
                    position: fixed;
                    bottom: 2rem;
                    left: 50%;
                    transform: translateX(-50%);
                    color: white;
                    padding: 0.8rem 1.75rem;
                    border-radius: 0;
                    display: flex;
                    align-items: center;
                    gap: 10px;
                    z-index: 10000;
                    font-size: 0.85rem;
                    font-weight: 700;
                    box-shadow: 0 20px 40px rgba(0,0,0,0.15);
                    border-left: 4px solid #10b981;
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

                .merge-layout-grid {
                    display: grid;
                    grid-template-columns: 1fr;
                    gap: 1.5rem;
                    align-items: start;
                }
                
                @media (min-width: 769px) {
                    .merge-layout-grid.has-files {
                        grid-template-columns: 1fr 310px;
                    }
                }

                @media (max-width: 768px) {
                    .pdf-split-container {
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
                    .split-grid-toolbar {
                        flex-direction: column;
                        gap: 0.75rem;
                        align-items: flex-start;
                        padding: 0.8rem 1rem;
                    }
                    .toolbar-actions {
                        width: 100%;
                        justify-content: space-between;
                    }
                    .btn-toolbar-sec {
                        flex: 1;
                        text-align: center;
                    }
                    .split-workspace {
                        padding: 0.5rem !important;
                    }
                    .split-grid {
                        grid-template-columns: repeat(3, 1fr) !important;
                        gap: 0.35rem !important;
                    }
                    .thumbnail-container {
                        padding: 0.25rem !important;
                    }
                    .btn-edit-split-page {
                        padding: 0.15rem 0.3rem !important;
                        font-size: 0.58rem !important;
                        height: 24px !important;
                    }
                    .page-label {
                        font-size: 0.58rem !important;
                    }
                    .upload-features-grid {
                        grid-template-columns: 1fr !important;
                        gap: 1rem !important;
                    }
                    .dropzone {
                        height: 220px !important;
                        padding: 1rem !important;
                    }
                    .dropzone h3 {
                        font-size: 0.95rem !important;
                    }
                    .dropzone-sub {
                        font-size: 0.75rem !important;
                    }
                }
            `}</style>
        </main>
    );
};

export default PdfSplit;
