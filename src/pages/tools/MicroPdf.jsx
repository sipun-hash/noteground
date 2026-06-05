import SEO from '../../components/SEO';
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { 
    LayoutGrid, ChevronLeft, ChevronRight, Upload, Scissors, 
    Printer, Sliders, AlertCircle, Check, 
    X, RotateCw, Plus, Columns, Settings, ZoomIn
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument } from 'pdf-lib';

// Set up PDF.js worker
pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://unpkg.com/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';

const MicroPdf = () => {
    const navigate = useNavigate();
    const [file, setFile] = useState(null);
    const [pages, setPages] = useState([]);
    const [totalPages, setTotalPages] = useState(0);
    const [selectedPages, setSelectedPages] = useState(new Set());
    
    // Core Grid & Layout states
    const [gridPreset, setGridPreset] = useState('2x2'); // '2x2', '3x3', '4x4', 'custom'
    const [customRows, setCustomRows] = useState(3);
    const [customCols, setCustomCols] = useState(2);
    
    const [orientation, setOrientation] = useState('auto'); // portrait, landscape, auto
    const [flowSequence, setFlowSequence] = useState('horizontal'); // horizontal (Z), vertical (N)
    
    // Zero-margin crop inputs in mm/cm
    const [cropUnit, setCropUnit] = useState('mm'); // 'mm' or 'cm'
    const [leftCropVal, setLeftCropVal] = useState(20); // default in unit (20 mm)
    const [rightCropVal, setRightCropVal] = useState(20);
    const [topCropVal, setTopCropVal] = useState(30);
    const [bottomCropVal, setBottomCropVal] = useState(30);
    const [pageWidthPoints, setPageWidthPoints] = useState(595.28); // default A4 width in points
    const [pageHeightPoints, setPageHeightPoints] = useState(841.89); // default A4 height in points

    // Compute max input values to prevent cropping more than 35% of the page
    const maxLeftRight = useMemo(() => {
        const limitPoints = pageWidthPoints * 0.35;
        const limit = cropUnit === 'mm' ? limitPoints * (25.4 / 72) : limitPoints * (2.54 / 72);
        return cropUnit === 'mm' ? Math.floor(limit) : parseFloat(limit.toFixed(1));
    }, [cropUnit, pageWidthPoints]);

    const maxTopBottom = useMemo(() => {
        const limitPoints = pageHeightPoints * 0.35;
        const limit = cropUnit === 'mm' ? limitPoints * (25.4 / 72) : limitPoints * (2.54 / 72);
        return cropUnit === 'mm' ? Math.floor(limit) : parseFloat(limit.toFixed(1));
    }, [cropUnit, pageHeightPoints]);

    const cropPercentages = useMemo(() => {
        const factor = cropUnit === 'mm' ? (72 / 25.4) : (72 / 2.54);
        const leftPts = leftCropVal * factor;
        const rightPts = rightCropVal * factor;
        const topPts = topCropVal * factor;
        const bottomPts = bottomCropVal * factor;

        return {
            left: Math.max(0, Math.min(35, (leftPts / pageWidthPoints) * 100)),
            right: Math.max(0, Math.min(35, (rightPts / pageWidthPoints) * 100)),
            top: Math.max(0, Math.min(35, (topPts / pageHeightPoints) * 100)),
            bottom: Math.max(0, Math.min(35, (bottomPts / pageHeightPoints) * 100)),
        };
    }, [cropUnit, leftCropVal, rightCropVal, topCropVal, bottomCropVal, pageWidthPoints, pageHeightPoints]);

    const handleUnitChange = (newUnit) => {
        if (newUnit === cropUnit) return;
        if (newUnit === 'cm') {
            setLeftCropVal(parseFloat((leftCropVal / 10).toFixed(1)));
            setRightCropVal(parseFloat((rightCropVal / 10).toFixed(1)));
            setTopCropVal(parseFloat((topCropVal / 10).toFixed(1)));
            setBottomCropVal(parseFloat((bottomCropVal / 10).toFixed(1)));
        } else {
            setLeftCropVal(Math.round(leftCropVal * 10));
            setRightCropVal(Math.round(rightCropVal * 10));
            setTopCropVal(Math.round(topCropVal * 10));
            setBottomCropVal(Math.round(bottomCropVal * 10));
        }
        setCropUnit(newUnit);
    };
    
    const [gutter, setGutter] = useState(6); // gutter spacing in points
    const [drawGuides, setDrawGuides] = useState(true); // dotted folding guides
    const [contrastBoost, setContrastBoost] = useState(false); // contrast & bold boost filters

    const [loading, setLoading] = useState(false);
    const [activeTab, setActiveTab] = useState('preview'); // 'preview' or 'selector'
    const [processing, setProcessing] = useState(false);
    const [error, setError] = useState(null);
    
    // Drag & Drop / Fullscreen / Swap states
    const [draggingIdx, setDraggingIdx] = useState(null);
    const [dragOverIdx, setDragOverIdx] = useState(null);
    const [fullscreenPage, setFullscreenPage] = useState(null);
    const [dragEnabledIdx, setDragEnabledIdx] = useState(null);
    const pressTimerRef = useRef(null);
    const startCoordsRef = useRef({ x: 0, y: 0 });
    const [success, setSuccess] = useState(null);
    const [outputName, setOutputName] = useState('');

    // Modal states for loading/processing progress matching mockup
    const [loadingStage, setLoadingStage] = useState('metadata'); // 'metadata', 'previews', 'workspace'
    const [renderedCount, setRenderedCount] = useState(0);
    const [compileStage, setCompileStage] = useState('analyze'); // 'analyze', 'compile', 'save'
    const [compiledCount, setCompiledCount] = useState(0);
    const [totalSheets, setTotalSheets] = useState(0);

    const fileInputRef = useRef(null);

    // Compute active grid rows and columns
    const gridConfig = useMemo(() => {
        if (gridPreset === '2x2') return { rows: 2, cols: 2 };
        if (gridPreset === '3x3') return { rows: 3, cols: 3 };
        if (gridPreset === '4x4') return { rows: 4, cols: 4 };
        return { rows: parseInt(customRows) || 2, cols: parseInt(customCols) || 2 };
    }, [gridPreset, customRows, customCols]);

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
        setOutputName('');

        try {
            const arrayBuffer = await selectedFile.arrayBuffer();
            const data = new Uint8Array(arrayBuffer);
            const loadingTask = pdfjsLib.getDocument({ data });
            const pdf = await loadingTask.promise;

            setTotalPages(pdf.numPages);
            setSelectedPages(new Set(Array.from({ length: pdf.numPages }, (_, i) => i + 1)));
            setLoadingStage('previews');

            // Retrieve page dimensions in points to scale cm/mm measurements accurately
            if (pdf.numPages > 0) {
                const firstPage = await pdf.getPage(1);
                const viewport = firstPage.getViewport({ scale: 1 });
                setPageWidthPoints(viewport.width);
                setPageHeightPoints(viewport.height);
            }

            const sessionPrefix = Math.random().toString(36).substring(2, 9);

            // Render lightweight thumbnails for preview
            for (let i = 1; i <= pdf.numPages; i++) {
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
                    thumbnail: canvas.toDataURL('image/webp', 0.8)
                };
                setPages(prev => [...prev, pageObj]);
                setRenderedCount(i);
            }
            setLoadingStage('workspace');
            // Small transition delay for visual completeness
            await new Promise(resolve => setTimeout(resolve, 400));
        } catch (err) {
            console.error("PDF.js Load Error:", err);
            setError(`Failed to load PDF: ${err.message || "Unknown error"}`);
        } finally {
            setLoading(false);
        }
    };

    const togglePageSelection = (pageNum) => {
        setSelectedPages(prev => {
            const next = new Set(prev);
            if (next.has(pageNum)) {
                next.delete(pageNum);
            } else {
                next.add(pageNum);
            }
            return next;
        });
    };

    const selectAll = () => {
        setSelectedPages(new Set(Array.from({ length: totalPages }, (_, i) => i + 1)));
    };

    const deselectAll = () => {
        setSelectedPages(new Set());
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

    // Press and hold logic for Drag and Drop activation with mouse jitter protection
    const handleMouseDown = (e, idx) => {
        if (pressTimerRef.current) clearTimeout(pressTimerRef.current);
        
        const clientX = e.clientX || (e.touches && e.touches[0] && e.touches[0].clientX) || 0;
        const clientY = e.clientY || (e.touches && e.touches[0] && e.touches[0].clientY) || 0;
        startCoordsRef.current = { x: clientX, y: clientY };
        
        pressTimerRef.current = setTimeout(() => {
            setDragEnabledIdx(idx);
        }, 300); // 300ms hold to enable dragging
    };

    const handleMouseMove = (e) => {
        // Calculate pointer movement distance to filter out normal hand tremors
        if (dragEnabledIdx === null && pressTimerRef.current) {
            const clientX = e.clientX || (e.touches && e.touches[0] && e.touches[0].clientX) || 0;
            const clientY = e.clientY || (e.touches && e.touches[0] && e.touches[0].clientY) || 0;
            
            const dx = clientX - startCoordsRef.current.x;
            const dy = clientY - startCoordsRef.current.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            
            // Allow up to 10px of micro-movements during hold
            if (distance > 10) {
                clearTimeout(pressTimerRef.current);
                pressTimerRef.current = null;
            }
        }
    };

    const handleMouseUp = () => {
        if (pressTimerRef.current) {
            clearTimeout(pressTimerRef.current);
            pressTimerRef.current = null;
        }
        setDragEnabledIdx(null);
    };

    const handleMouseLeave = () => {
        if (pressTimerRef.current) {
            clearTimeout(pressTimerRef.current);
            pressTimerRef.current = null;
        }
        setDragEnabledIdx(null);
    };

    // HTML5 Drag and Drop handlers
    const handleDragStart = (e, index) => {
        if (dragEnabledIdx !== index) {
            e.preventDefault();
            return;
        }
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
        
        setDraggingIdx(null);
        setDragOverIdx(null);
        setDragEnabledIdx(null);
    };

    const handleDragEnd = () => {
        setDraggingIdx(null);
        setDragOverIdx(null);
        setDragEnabledIdx(null);
    };

    // Core vector compilation engine using native pdf-lib
    const generateMicroPdf = async () => {
        const targets = pages.filter(p => selectedPages.has(p.pageNumber)).map(p => p.pageNumber);
        if (targets.length === 0) {
            setError("Please select at least one page to print.");
            return;
        }

        setProcessing(true);
        setCompileStage('analyze');
        setCompiledCount(0);
        setError(null);
        setSuccess(null);

        try {
            // Load source document
            const fileBytes = await file.arrayBuffer();
            const sourceDoc = await PDFDocument.load(fileBytes);
            const compiledDoc = await PDFDocument.create();

            const { rows, cols } = gridConfig;
            const itemsPerPage = rows * cols;
            const totalOutputSheets = Math.ceil(targets.length / itemsPerPage);
            setTotalSheets(totalOutputSheets);

            // Standard dimensions of target page (A4 in points = 595.28 x 841.89)
            const standardWidth = 595.28;
            const standardHeight = 841.89;

            for (let sheetIdx = 0; sheetIdx < totalOutputSheets; sheetIdx++) {
                setCompileStage('compile');
                // Determine orientation based on layout parameters
                let outputWidth = standardWidth;
                let outputHeight = standardHeight;

                if (orientation === 'landscape' || (orientation === 'auto' && cols > rows)) {
                    outputWidth = standardHeight;
                    outputHeight = standardWidth;
                }

                const outputPage = compiledDoc.addPage([outputWidth, outputHeight]);

                // Draw cutting guides if checked
                if (drawGuides) {
                    const rowGap = outputHeight / rows;
                    const colGap = outputWidth / cols;

                    // Draw vertical guide lines
                    for (let c = 1; c < cols; c++) {
                        outputPage.drawLine({
                            start: { x: c * colGap, y: 0 },
                            end: { x: c * colGap, y: outputHeight },
                            thickness: 0.5,
                            color: { type: 'RGB', red: 0.7, green: 0.7, blue: 0.7 },
                            dashArray: [3, 3]
                        });
                    }

                    // Draw horizontal guide lines
                    for (let r = 1; r < rows; r++) {
                        outputPage.drawLine({
                            start: { x: 0, y: r * rowGap },
                            end: { x: outputWidth, y: r * rowGap },
                            thickness: 0.5,
                            color: { type: 'RGB', red: 0.7, green: 0.7, blue: 0.7 },
                            dashArray: [3, 3]
                        });
                    }
                }

                // Compile items on this page
                for (let cellIdx = 0; cellIdx < itemsPerPage; cellIdx++) {
                    const targetIdx = (sheetIdx * itemsPerPage) + cellIdx;
                    if (targetIdx >= targets.length) break;

                    const sourcePageNumber = targets[targetIdx];
                    
                    const sourcePage = sourceDoc.getPage(sourcePageNumber - 1);
                    
                    // Apply visual zero-margin cropping vectors
                    const { x: origX, y: origY, width: origW, height: origH } = sourcePage.getCropBox();
                    
                    const leftCropVal = origW * (cropPercentages.left / 100);
                    const rightCropVal = origW * (cropPercentages.right / 100);
                    const topCropVal = origH * (cropPercentages.top / 100);
                    const bottomCropVal = origH * (cropPercentages.bottom / 100);

                    // Re-dimension source crop boxes
                    sourcePage.setCropBox(
                        origX + leftCropVal,
                        origY + bottomCropVal,
                        origW - leftCropVal - rightCropVal,
                        origH - topCropVal - bottomCropVal
                    );

                    // Embed cropped vector page
                    const [embeddedPage] = await compiledDoc.embedPages([sourcePage]);

                    // Calculate Grid Cell coordinates
                    let gridRow = Math.floor(cellIdx / cols);
                    let gridCol = cellIdx % cols;

                    // If vertical order flow sequence selected
                    if (flowSequence === 'vertical') {
                        gridCol = Math.floor(cellIdx / rows);
                        gridRow = cellIdx % rows;
                    }

                    // (Duplex back-alignment removed)

                    // Calculate bounding limits inside cell
                    const cellW = outputWidth / cols;
                    const cellH = outputHeight / rows;

                    // Apply layout gutters
                    const paddedW = cellW - (2 * gutter);
                    const paddedH = cellH - (2 * gutter);

                    // Fit embedded page aspect ratios into cell sizes
                    const scale = Math.min(paddedW / embeddedPage.width, paddedH / embeddedPage.height);
                    const drawW = embeddedPage.width * scale;
                    const drawH = embeddedPage.height * scale;

                    // Compute drawing offsets
                    const xOffset = gutter + (paddedW - drawW) / 2;
                    const yOffset = gutter + (paddedH - drawH) / 2;

                    // Compute absolute coordinate points
                    // pdf-lib's origin coordinate (0, 0) is at the bottom-left corner of the page
                    const cellLeftX = gridCol * cellW;
                    const cellBottomY = (rows - 1 - gridRow) * cellH;

                    outputPage.drawPage(embeddedPage, {
                        x: cellLeftX + xOffset,
                        y: cellBottomY + yOffset,
                        width: drawW,
                        height: drawH
                    });
                }
                setCompiledCount(sheetIdx + 1);
                // Tiny delay to make compiling visual to user
                await new Promise(resolve => setTimeout(resolve, 300));
            }

            setCompileStage('save');
            await new Promise(resolve => setTimeout(resolve, 400));
            const pdfBytes = await compiledDoc.save();
            const blob = new Blob([pdfBytes], { type: 'application/pdf' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `${outputName.trim() || 'micro_print_document'}.pdf`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);

            setSuccess(`Successfully compressed ${targets.length} pages into ${totalOutputSheets} Xerox sheets!`);
            setTimeout(() => setSuccess(null), 3000);
        } catch (err) {
            console.error("Micro Printing Error:", err);
            setError("Failed to compile Micro PDF. Check that input document is not encrypted.");
        } finally {
            setProcessing(false);
        }
    };

    const reset = () => {
        setFile(null);
        setPages([]);
        setTotalPages(0);
        setSelectedPages(new Set());
        setError(null);
        setSuccess(null);
        setOutputName('');
        setFullscreenPage(null);
        setLeftCropVal(20);
        setRightCropVal(20);
        setTopCropVal(30);
        setBottomCropVal(30);
        setCropUnit('mm');
    };

    // Calculate shrunken grid cells for real-time visual output sheets mockup
    const sheetGrids = useMemo(() => {
        if (!pages.length || !selectedPages.size) return [];
        const { rows, cols } = gridConfig;
        const itemsPerPage = rows * cols;
        const targets = pages.filter(p => selectedPages.has(p.pageNumber)).map(p => p.pageNumber);
        const totalSheets = Math.ceil(targets.length / itemsPerPage);
        
        const list = [];
        for (let s = 0; s < totalSheets; s++) {
            const gridCells = Array(itemsPerPage).fill(null);
            for (let cellIdx = 0; cellIdx < itemsPerPage; cellIdx++) {
                const targetIdx = (s * itemsPerPage) + cellIdx;
                if (targetIdx < targets.length) {
                    const pageNum = targets[targetIdx];
                    const pageObj = pages.find(p => p.pageNumber === pageNum);
                    
                    if (pageObj) {
                        let r = Math.floor(cellIdx / cols);
                        let c = cellIdx % cols;
                        if (flowSequence === 'vertical') {
                            c = Math.floor(cellIdx / rows);
                            r = cellIdx % rows;
                        }
                        
                        const gridSlotIdx = r * cols + c;
                        gridCells[gridSlotIdx] = pageObj;
                    }
                }
            }
            list.push({ sheetIndex: s + 1, cells: gridCells });
        }
        return list;
    }, [pages, selectedPages, gridConfig, flowSequence]);

    // Compute dynamic loading/compiling modal properties matching user mockup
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
            const progressVal = totalSheets > 0 ? Math.round(10 + (compiledCount / totalSheets) * 80) : 10;
            const finalProgressVal = compileStage === 'save' ? 100 : Math.min(progressVal, 99);
            let subtitle = 'Analyzing layout parameters...';
            let statusText = 'Preparing layout...';
            if (compileStage === 'compile') {
                subtitle = `Compiling sheet ${compiledCount} of ${totalSheets}...`;
                statusText = 'Positioning cells...';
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
                    { id: 2, label: 'Compiling zero-margin grid layouts', status: compileStage === 'analyze' ? 'pending' : (compileStage === 'compile' ? 'active' : 'completed') },
                    { id: 3, label: 'Generating download file', status: compileStage === 'save' ? 'active' : 'pending' }
                ]
            };
        }
        return null;
    }, [loading, loadingStage, renderedCount, totalPages, processing, compileStage, compiledCount, totalSheets]);

    return (
        <main className="container pop-in" style={{ paddingBottom: '3rem', paddingTop: '1rem' }}>
            <SEO title="Micro PDF Xerox Generator – Fit Multiple Pages" description="Micro PDF Xerox Generator – Fit Multiple Pages quickly and securely right in your browser. No installation required. Free tools by Noteground." />
            <div className="compact-header-row" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1.25rem', background: 'white', padding: '0.75rem 1.25rem', border: '1px solid #e2e8f0', borderInlineStart: '4px solid #f43f5e', boxShadow: '0 4px 12px rgba(0,0,0,0.02)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <button onClick={() => navigate('/workspace')} style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#475569', fontWeight: '800', fontSize: '0.75rem', background: '#f1f5f9', border: 'none', padding: '0.45rem 0.85rem', borderRadius: 0, cursor: 'pointer', transition: 'all 0.2s' }} className="btn-back-compact">
                        <ChevronLeft size={14} /> Back
                    </button>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div style={{ background: '#ffe4e6', color: '#f43f5e', padding: '0.35rem', borderRadius: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <LayoutGrid size={16} />
                        </div>
                        <h1 style={{ fontSize: '1.05rem', fontWeight: '900', color: '#1e293b', margin: 0 }}>Micro PDF Generator</h1>
                    </div>
                </div>
                {file && (
                    <button onClick={reset} style={{ color: '#ef4444', fontSize: '0.75rem', fontWeight: '800', background: 'none', border: 'none', cursor: 'pointer' }}>
                        Start Over
                    </button>
                )}
            </div>

            <div className={`merge-layout-grid ${file ? 'has-files' : ''}`}>
                <div className="merge-main">
                    {!file ? (
                        <div 
                            onClick={() => fileInputRef.current.click()}
                            className="dropzone"
                        >
                            <input type="file" ref={fileInputRef} onChange={handleFileChange} accept="application/pdf" style={{ display: 'none' }} />
                            <div className="upload-icon-box">
                                <Plus size={24} />
                            </div>
                            <h3>Add PDF File</h3>
                            <p>Click to browse or drag & drop a PDF document</p>
                        </div>
                    ) : (
                        <div className="split-workspace-container">
                            
                            {/* Interactive viewfinder for zero-margin cropping */}
                            <div className="viewfinder-section">
                                <div className="split-grid-toolbar scan-toolbar">
                                    <div className="toolbar-details">
                                        <h3>Zero-Margin Crop Viewfinder</h3>
                                        <p>Adjust margin vectors to strip white borders, maximizing text readability.</p>
                                    </div>
                                </div>

                                <div className="viewfinder-workspace">
                                    <div className="viewfinder-canvas-box">
                                        {pages.length > 0 && (
                                            <div className="canvas-crop-relative">
                                                <img 
                                                    src={pages[0].thumbnail} 
                                                    alt="Viewfinder Target Page" 
                                                    className="viewfinder-target-img"
                                                />
                                                {/* Dashed Red overlay showing crop limits */}
                                                <div 
                                                    className="viewfinder-crop-overlay-rect"
                                                    style={{
                                                        top: `${cropPercentages.top}%`,
                                                        bottom: `${cropPercentages.bottom}%`,
                                                        left: `${cropPercentages.left}%`,
                                                        right: `${cropPercentages.right}%`
                                                    }}
                                                />
                                            </div>
                                        )}
                                    </div>

                                    <div className="viewfinder-controls-inputs">
                                        <div className="crop-unit-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                                            <span style={{ fontSize: '0.72rem', fontWeight: '800', color: '#64748b', textTransform: 'uppercase' }}>Crop Unit</span>
                                            <div className="unit-toggle-group" style={{ display: 'flex', background: '#e2e8f0', padding: '2px', borderRadius: 0 }}>
                                                <button 
                                                    type="button"
                                                    onClick={() => handleUnitChange('mm')}
                                                    className={`unit-btn ${cropUnit === 'mm' ? 'active' : ''}`}
                                                    style={{
                                                        border: 'none',
                                                        background: cropUnit === 'mm' ? '#ffffff' : 'transparent',
                                                        color: cropUnit === 'mm' ? '#f43f5e' : '#64748b',
                                                        padding: '0.25rem 0.65rem',
                                                        fontSize: '0.72rem',
                                                        fontWeight: '800',
                                                        cursor: 'pointer',
                                                        transition: 'all 0.15s',
                                                        borderRadius: 0
                                                    }}
                                                >
                                                    mm
                                                </button>
                                                <button 
                                                    type="button"
                                                    onClick={() => handleUnitChange('cm')}
                                                    className={`unit-btn ${cropUnit === 'cm' ? 'active' : ''}`}
                                                    style={{
                                                        border: 'none',
                                                        background: cropUnit === 'cm' ? '#ffffff' : 'transparent',
                                                        color: cropUnit === 'cm' ? '#f43f5e' : '#64748b',
                                                        padding: '0.25rem 0.65rem',
                                                        fontSize: '0.72rem',
                                                        fontWeight: '800',
                                                        cursor: 'pointer',
                                                        transition: 'all 0.15s',
                                                        borderRadius: 0
                                                    }}
                                                >
                                                    cm
                                                </button>
                                            </div>
                                        </div>

                                        <div className="crop-inputs-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem', width: '100%' }}>
                                            <div className="crop-input-item">
                                                <label className="crop-input-label">Top Margin</label>
                                                <div className="crop-input-wrapper">
                                                    <input 
                                                        type="number" 
                                                        min="0" 
                                                        max={maxTopBottom}
                                                        step={cropUnit === 'mm' ? '1' : '0.1'}
                                                        value={topCropVal} 
                                                        onChange={(e) => setTopCropVal(Math.max(0, Math.min(maxTopBottom, parseFloat(e.target.value) || 0)))}
                                                        className="soft-input-studio"
                                                    />
                                                    <span className="unit-suffix">{cropUnit}</span>
                                                </div>
                                            </div>

                                            <div className="crop-input-item">
                                                <label className="crop-input-label">Bottom Margin</label>
                                                <div className="crop-input-wrapper">
                                                    <input 
                                                        type="number" 
                                                        min="0" 
                                                        max={maxTopBottom}
                                                        step={cropUnit === 'mm' ? '1' : '0.1'}
                                                        value={bottomCropVal} 
                                                        onChange={(e) => setBottomCropVal(Math.max(0, Math.min(maxTopBottom, parseFloat(e.target.value) || 0)))}
                                                        className="soft-input-studio"
                                                    />
                                                    <span className="unit-suffix">{cropUnit}</span>
                                                </div>
                                            </div>

                                            <div className="crop-input-item">
                                                <label className="crop-input-label">Left Margin</label>
                                                <div className="crop-input-wrapper">
                                                    <input 
                                                        type="number" 
                                                        min="0" 
                                                        max={maxLeftRight}
                                                        step={cropUnit === 'mm' ? '1' : '0.1'}
                                                        value={leftCropVal} 
                                                        onChange={(e) => setLeftCropVal(Math.max(0, Math.min(maxLeftRight, parseFloat(e.target.value) || 0)))}
                                                        className="soft-input-studio"
                                                    />
                                                    <span className="unit-suffix">{cropUnit}</span>
                                                </div>
                                            </div>

                                            <div className="crop-input-item">
                                                <label className="crop-input-label">Right Margin</label>
                                                <div className="crop-input-wrapper">
                                                    <input 
                                                        type="number" 
                                                        min="0" 
                                                        max={maxLeftRight}
                                                        step={cropUnit === 'mm' ? '1' : '0.1'}
                                                        value={rightCropVal} 
                                                        onChange={(e) => setRightCropVal(Math.max(0, Math.min(maxLeftRight, parseFloat(e.target.value) || 0)))}
                                                        className="soft-input-studio"
                                                    />
                                                    <span className="unit-suffix">{cropUnit}</span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Tab Switcher */}
                            <div className="tab-switcher-nav" style={{ display: 'flex', gap: '0.5rem', marginTop: '2.5rem', marginBottom: '1.25rem', borderBottom: '2px solid #e2e8f0', paddingBottom: '0.5rem' }}>
                                <button 
                                    onClick={() => setActiveTab('preview')}
                                    className={`studio-tab-btn ${activeTab === 'preview' ? 'active' : ''}`}
                                    style={{
                                        background: activeTab === 'preview' ? '#fff1f2' : 'none',
                                        color: activeTab === 'preview' ? '#f43f5e' : '#64748b',
                                        border: 'none',
                                        padding: '0.6rem 1.25rem',
                                        fontWeight: '800',
                                        fontSize: '0.85rem',
                                        cursor: 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '6px',
                                        borderBottom: activeTab === 'preview' ? '2.5px solid #f43f5e' : 'none',
                                        transition: 'all 0.2s'
                                    }}
                                >
                                    🖥️ Live Output Sheets
                                </button>
                                <button 
                                    onClick={() => setActiveTab('selector')}
                                    className={`studio-tab-btn ${activeTab === 'selector' ? 'active' : ''}`}
                                    style={{
                                        background: activeTab === 'selector' ? '#fff1f2' : 'none',
                                        color: activeTab === 'selector' ? '#f43f5e' : '#64748b',
                                        border: 'none',
                                        padding: '0.6rem 1.25rem',
                                        fontWeight: '800',
                                        fontSize: '0.85rem',
                                        cursor: 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '6px',
                                        borderBottom: activeTab === 'selector' ? '2.5px solid #f43f5e' : 'none',
                                        transition: 'all 0.2s'
                                    }}
                                >
                                    📑 Source Pages & Selector
                                </button>
                            </div>

                            {activeTab === 'preview' ? (
                                /* 🖥️ Live Output Sheet Grid Previewer */
                                <div className="live-grid-preview-pane">
                                    <div className="split-grid-toolbar" style={{ margin: '0 0 1.5rem 0' }}>
                                        <div className="toolbar-details">
                                            <h3>Real-Time Xerox Page Output Preview</h3>
                                            <p>Showing arrangement on output sheet of paper with current grid configurations.</p>
                                        </div>
                                    </div>

                                    {selectedPages.size === 0 ? (
                                        <div className="empty-tasks-state" style={{ background: '#f8fafc', padding: '3rem', borderRadius: '12px' }}>
                                            <AlertCircle size={40} style={{ color: '#cbd5e1', marginBottom: '0.75rem' }} />
                                            <h3>No Pages Selected</h3>
                                            <p>Go to the "Source Pages & Selector" tab to select pages for printing.</p>
                                        </div>
                                    ) : (
                                        <div className="mockup-sheets-container">
                                            {sheetGrids.map((sheet) => (
                                                <div key={sheet.sheetIndex} className="mockup-sheet-wrapper" style={{ width: '100%' }}>
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', color: '#94a3b8', fontSize: '0.72rem', fontWeight: '800', textTransform: 'uppercase', marginBottom: '0.5rem', letterSpacing: '0.5px' }}>
                                                        <span>Sheet {sheet.sheetIndex} of {sheetGrids.length}</span>
                                                        <span>{gridConfig.rows} x {gridConfig.cols} Grid</span>
                                                    </div>
                                                    
                                                    {/* Outer paper mockup representing dynamic orientation */}
                                                    <div 
                                                        className="sheet-mockup-paper"
                                                        style={{
                                                            background: 'white',
                                                            boxShadow: '0 20px 50px rgba(0,0,0,0.5)',
                                                            border: '1px solid #1e293b',
                                                            width: '100%',
                                                            maxWidth: '100%',
                                                            aspectRatio: (orientation === 'landscape' || (orientation === 'auto' && gridConfig.cols > gridConfig.rows)) ? '1.414 / 1' : '1 / 1.414',
                                                            display: 'grid',
                                                            gridTemplateRows: `repeat(${gridConfig.rows}, 1fr)`,
                                                            gridTemplateColumns: `repeat(${gridConfig.cols}, 1fr)`,
                                                            gap: `${gutter * 0.75}px`,
                                                            padding: `${gutter * 0.75}px`,
                                                            boxSizing: 'border-box',
                                                            position: 'relative',
                                                            overflow: 'hidden'
                                                            }}
                                                        >
                                                            {sheet.cells.map((cellPage, cIdx) => {
                                                                const totalCrop = Math.max(cropPercentages.left + cropPercentages.right, cropPercentages.top + cropPercentages.bottom);
                                                                const scaleFactor = totalCrop >= 90 ? 10 : 1 / (1 - totalCrop / 100);

                                                                return (
                                                                    <div 
                                                                        key={cIdx} 
                                                                        style={{
                                                                            width: '100%',
                                                                            height: '100%',
                                                                            background: '#f8fafc',
                                                                            position: 'relative',
                                                                            overflow: 'hidden',
                                                                            display: 'flex',
                                                                            alignItems: 'center',
                                                                            justifyContent: 'center',
                                                                            boxSizing: 'border-box',
                                                                        border: drawGuides ? '1px dashed rgba(244, 63, 94, 0.35)' : '1px solid #f1f5f9'
                                                                        }}
                                                                    >
                                                                        {cellPage ? (
                                                                            <>
                                                                                <div style={{ width: '100%', height: '100%', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                                                                    <img 
                                                                                        src={cellPage.thumbnail} 
                                                                                        alt={`Cell Page ${cellPage.pageNumber}`}
                                                                                        style={{
                                                                                            maxWidth: '100%',
                                                                                            maxHeight: '100%',
                                                                                            objectFit: 'contain',
                                                                                            clipPath: `inset(${cropPercentages.top}% ${cropPercentages.right}% ${cropPercentages.bottom}% ${cropPercentages.left}%)`,
                                                                                            transform: `scale(${scaleFactor})`,
                                                                                            transition: 'all 0.15s ease-out'
                                                                                        }}
                                                                                    />
                                                                                </div>
                                                                                <span style={{ position: 'absolute', bottom: '4px', right: '4px', background: 'rgba(15,23,42,0.85)', color: '#f8fafc', fontSize: '8px', fontFamily: 'monospace', padding: '1px 4px', fontWeight: '800', zIndex: 10 }}>
                                                                                    p.{cellPage.pageNumber}
                                                                                </span>
                                                                            </>
                                                                        ) : (
                                                                            <span style={{ fontSize: '0.62rem', fontWeight: '800', color: '#cbd5e1', textTransform: 'uppercase' }}>Empty Cell</span>
                                                                        )}
                                                                    </div>
                                                                );
                                                            })}
                                                        </div>
                                                    </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            ) : (
                                /* 📑 Source Pages Selector original panel */
                                <div className="source-selector-pane">
                                    <div className="split-grid-toolbar" style={{ margin: '0 0 0.75rem 0' }}>
                                        <div className="toolbar-details">
                                            <p style={{ margin: 0, fontWeight: 600, color: '#334155' }}>Select pages to compress (selected {selectedPages.size} of {pages.length})</p>
                                        </div>
                                        <div className="toolbar-actions">
                                            <button onClick={selectAll} className="btn-toolbar-sec">Select All</button>
                                            <button onClick={deselectAll} className="btn-toolbar-sec">Deselect All</button>
                                        </div>
                                    </div>

                                    <div className="split-workspace">
                                        <div className="split-grid">
                                            {pages.map((page, idx) => (
                                                <motion.div 
                                                    layout
                                                    key={page.id} 
                                                    draggable={true}
                                                    onDragStart={(e) => handleDragStart(e, idx)}
                                                    onDragOver={(e) => handleDragOver(e, idx)}
                                                    onDrop={(e) => handleDrop(e, idx)}
                                                    onDragEnd={handleDragEnd}
                                                    onMouseDown={(e) => handleMouseDown(e, idx)}
                                                    onMouseMove={(e) => handleMouseMove(e)}
                                                    onMouseUp={handleMouseUp}
                                                    onMouseLeave={handleMouseLeave}
                                                    onTouchStart={(e) => handleMouseDown(e, idx)}
                                                    onTouchMove={(e) => handleMouseMove(e)}
                                                    onTouchEnd={handleMouseUp}
                                                    className={`pdf-page-card ${selectedPages.has(page.pageNumber) ? 'selected' : ''} ${draggingIdx === idx ? 'dragging' : ''} ${dragOverIdx === idx ? 'drag-over' : ''} ${dragEnabledIdx === idx ? 'drag-ready' : ''}`}
                                                    onClick={() => setFullscreenPage(page)}
                                                >
                                                    <div className="card-header">
                                                        <div className="page-badge">{String(page.pageNumber).padStart(2, '0')}</div>
                                                        <div 
                                                            className={`page-checkbox ${selectedPages.has(page.pageNumber) ? 'checked' : ''}`}
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                togglePageSelection(page.pageNumber);
                                                            }}
                                                        >
                                                            {selectedPages.has(page.pageNumber) && <Check size={12} strokeWidth={3} />}
                                                        </div>
                                                    </div>
                                                    <div className="thumbnail-container">
                                                        <img 
                                                            src={page.thumbnail} 
                                                            alt={`Page ${page.pageNumber}`} 
                                                            className="page-thumbnail-img" 
                                                            loading="lazy"
                                                        />
                                                    </div>
                                                    
                                                    {/* Swap controls always visible on left and right edges */}
                                                    <button 
                                                        type="button"
                                                        title="Swap Left"
                                                        disabled={idx === 0}
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            swapLeft(idx);
                                                        }}
                                                        className="card-swap-btn left"
                                                    >
                                                        <ChevronLeft size={12} />
                                                    </button>
                                                    <button 
                                                        type="button"
                                                        title="Swap Right"
                                                        disabled={idx === pages.length - 1}
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            swapRight(idx);
                                                        }}
                                                        className="card-swap-btn right"
                                                    >
                                                        <ChevronRight size={12} />
                                                    </button>
                                                </motion.div>
                                            ))}
                                            {pages.length < totalPages && Array.from({ length: totalPages - pages.length }).map((_, idx) => (
                                                 <div key={`skeleton-${idx}`} className="skeleton-pulse-card">
                                                     <div className="skeleton-thumbnail-shimmer">
                                                         <RotateCw className="spin" size={16} />
                                                         <span>Rendering ({pages.length + idx + 1}/{totalPages})</span>
                                                     </div>
                                                 </div>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {file && pages.length > 0 && (
                    <aside className="merge-sidebar">
                        <div className="status-card">
                            <h4>Layout & Grid</h4>
                            
                            {/* Row 1: Grid Preset + Page Orientation side by side */}
                            <div className="sidebar-controls-row" style={{ marginBottom: '0.85rem' }}>
                                <div className="sidebar-control-half">
                                    <label className="control-label-header">Grid Preset</label>
                                    <div className="sidebar-select-wrapper">
                                        <select
                                            className="sidebar-select-control"
                                            value={gridPreset}
                                            onChange={(e) => setGridPreset(e.target.value)}
                                        >
                                            <option value="2x2">2×2 (4-up)</option>
                                            <option value="3x3">3×3 (9-up)</option>
                                            <option value="4x4">4×4 (16-up)</option>
                                            <option value="custom">Custom…</option>
                                        </select>
                                        <span className="sidebar-select-arrow">▾</span>
                                    </div>
                                </div>
                                <div className="sidebar-control-half">
                                    <label className="control-label-header">Orientation</label>
                                    <div className="sidebar-select-wrapper">
                                        <select
                                            className="sidebar-select-control"
                                            value={orientation}
                                            onChange={(e) => setOrientation(e.target.value)}
                                        >
                                            <option value="auto">⚡ Auto</option>
                                            <option value="portrait">↕ Portrait</option>
                                            <option value="landscape">↔ Landscape</option>
                                        </select>
                                        <span className="sidebar-select-arrow">▾</span>
                                    </div>
                                </div>
                            </div>

                            {/* Custom Rows / Cols (shown only when custom selected) */}
                            {gridPreset === 'custom' && (
                                <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.85rem' }}>
                                    <div style={{ flex: 1 }}>
                                        <label style={{ fontSize: '0.62rem', fontWeight: '800', color: '#64748b', textTransform: 'uppercase', marginBottom: '0.25rem', display: 'block' }}>Rows</label>
                                        <input type="number" min="1" max="10" value={customRows} onChange={(e) => setCustomRows(parseInt(e.target.value) || 1)} className="soft-input-studio" />
                                    </div>
                                    <div style={{ flex: 1 }}>
                                        <label style={{ fontSize: '0.62rem', fontWeight: '800', color: '#64748b', textTransform: 'uppercase', marginBottom: '0.25rem', display: 'block' }}>Columns</label>
                                        <input type="number" min="1" max="10" value={customCols} onChange={(e) => setCustomCols(parseInt(e.target.value) || 1)} className="soft-input-studio" />
                                    </div>
                                </div>
                            )}

                            {/* Row 2: Page Sequence Order — full-width dropdown */}
                            <div className="control-group" style={{ marginBottom: '0.85rem' }}>
                                <label className="control-label-header">Page Sequence Order</label>
                                <div className="sidebar-select-wrapper">
                                    <select
                                        className="sidebar-select-control"
                                        value={flowSequence}
                                        onChange={(e) => setFlowSequence(e.target.value)}
                                    >
                                        <option value="horizontal">↔ Z-pattern (Horizontal)</option>
                                        <option value="vertical">↕ N-pattern (Vertical)</option>
                                    </select>
                                    <span className="sidebar-select-arrow">▾</span>
                                </div>
                            </div>

                            {/* Gutter + Folding Guides — no section label */}
                            <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '0.85rem', marginBottom: '0.85rem' }}>
                                <div className="slider-item">
                                    <div className="slider-label"><span>Grid Gutter Spacing</span><span>{gutter}pt</span></div>
                                    <input type="range" min="0" max="20" value={gutter} onChange={(e) => setGutter(parseInt(e.target.value))} className="range-slider-sub" />
                                </div>
                                <div style={{ marginTop: '0.75rem' }}>
                                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.75rem', fontWeight: '700', color: '#475569' }}>
                                        <input type="checkbox" checked={drawGuides} onChange={(e) => setDrawGuides(e.target.checked)} style={{ accentColor: '#f43f5e' }} />
                                        <span>Dotted Folding Guides</span>
                                    </label>
                                </div>
                            </div>

                            {/* Output Filename — compact inline row */}
                            <div style={{ marginTop: '0.85rem', marginBottom: '0.5rem' }}>
                                <label className="control-label-header">Output Filename</label>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                                    <input
                                        type="text"
                                        value={outputName}
                                        onChange={(e) => setOutputName(e.target.value)}
                                        className="soft-input-studio"
                                        style={{ flex: 1, padding: '0.45rem 0.6rem', fontSize: '0.78rem', fontWeight: '700', minWidth: 0 }}
                                    />
                                    <span style={{ fontSize: '0.75rem', color: '#94a3b8', fontWeight: '800', flexShrink: 0 }}>.pdf</span>
                                </div>
                            </div>

                            <div className="split-actions-container" style={{ marginTop: '0.5rem' }}>
                                <button 
                                    className="btn-split-primary"
                                    onClick={generateMicroPdf}
                                    disabled={processing || selectedPages.size === 0}
                                    style={{ background: '#f43f5e' }}
                                >
                                    {processing ? (
                                        <RotateCw className="spin" size={16} />
                                    ) : (
                                        <><Printer size={16} /> Print Micro Xerox PDF</>
                                    )}
                                </button>
                            </div>
                        </div>
                    </aside>
                )}
            </div>

            {error && createPortal(
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="error-toast">
                    <AlertCircle color="#ef4444" size={20} />
                    <span>{error}</span>
                    <button onClick={() => setError(null)}><X size={18} /></button>
                </motion.div>,
                document.body
            )}

            {success && createPortal(
                <motion.div 
                    initial={{ opacity: 0, y: 10 }} 
                    animate={{ opacity: 1, y: 0 }} 
                    className="success-toast"
                >
                    <div className="toast-icon">✓</div>
                    <span>{success}</span>
                </motion.div>,
                document.body
            )}

            {createPortal(
                <AnimatePresence>
                    {modalProps && (
                        <motion.div 
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="pdf-modal-backdrop"
                        >
                            <motion.div
                                initial={{ scale: 0.95, opacity: 0, y: 15 }}
                                animate={{ scale: 1, opacity: 1, y: 0 }}
                                exit={{ scale: 0.95, opacity: 0, y: 15 }}
                                transition={{ type: "spring", duration: 0.4 }}
                                className="pdf-modal-card"
                            >
                                {/* Blurry pink decorative spot in top-left */}
                                <div className="pink-gradient-spot" />

                                {/* Center progress ring */}
                                <div className="progress-ring-outer">
                                    <svg className="progress-ring-svg" width="96" height="96" viewBox="0 0 96 96">
                                        <circle 
                                            className="progress-ring-track" 
                                            cx="48" 
                                            cy="48" 
                                            r="42" 
                                        />
                                        <motion.circle 
                                            className="progress-ring-indicator" 
                                            cx="48" 
                                            cy="48" 
                                            r="42" 
                                            strokeDasharray={263.89}
                                            animate={{ strokeDashoffset: 263.89 - (263.89 * modalProps.progress) / 100 }}
                                            transition={{ ease: "easeOut", duration: 0.3 }}
                                        />
                                    </svg>
                                    <div className="progress-ring-center">
                                        <Upload size={28} />
                                    </div>
                                </div>

                                {/* Title & Subtitle */}
                                <h3 className="pdf-modal-title">{modalProps.title}</h3>
                                <p className="pdf-modal-subtitle">{modalProps.subtitle}</p>

                                {/* Progress Info Row */}
                                <div className="progress-info-container">
                                    <div className="progress-info-row">
                                        <span className="progress-percentage">{modalProps.progress}%</span>
                                        <span className="progress-status-text">{modalProps.statusText}</span>
                                    </div>
                                </div>

                                {/* Steps Checklist */}
                                <div className="steps-list">
                                    {modalProps.steps.map((step) => (
                                        <div key={step.id} className={`step-row status-${step.status}`}>
                                            <div className="step-indicator">
                                                {step.status === 'completed' ? (
                                                    <Check size={11} strokeWidth={4} />
                                                ) : step.status === 'active' ? (
                                                    <div className="step-dot-active-inner" />
                                                ) : (
                                                    <div className="step-dot-pending-inner" />
                                                )}
                                            </div>
                                            <span className="step-label">{step.label}</span>
                                        </div>
                                    ))}
                                </div>
                            </motion.div>
                        </motion.div>
                    )}
                </AnimatePresence>,
                document.body
            )}

            {createPortal(
                <AnimatePresence>
                    {fullscreenPage && (
                        <motion.div 
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="fullscreen-overlay"
                            onClick={() => setFullscreenPage(null)}
                        >
                            <motion.div 
                                initial={{ scale: 0.95, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                exit={{ scale: 0.95, opacity: 0 }}
                                transition={{ type: "spring", duration: 0.35 }}
                                className="fullscreen-content" 
                                onClick={(e) => e.stopPropagation()}
                            >
                                <button 
                                    className="fullscreen-close-btn"
                                    onClick={() => setFullscreenPage(null)}
                                >
                                    <X size={20} />
                                </button>
                                <img 
                                    src={fullscreenPage.thumbnail} 
                                    alt={`Page ${fullscreenPage.pageNumber}`} 
                                    className="fullscreen-img"
                                />
                                <div className="fullscreen-footer">
                                    <span>Page {fullscreenPage.pageNumber}</span>
                                </div>
                            </motion.div>
                        </motion.div>
                    )}
                </AnimatePresence>,
                document.body
            )}

            <style>{`
                .studio-top-nav {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    margin-bottom: 1.5rem;
                }

                .studio-header {
                    margin-bottom: 2rem;
                }

                .studio-header-title-container {
                    display: flex;
                    align-items: center;
                    gap: 0.75rem;
                    margin-bottom: 0.5rem;
                }

                .studio-header-icon-wrapper {
                    background: #ffe4e6;
                    color: #f43f5e;
                    padding: 0.5rem;
                    border-radius: 12px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                }

                .studio-header-title {
                    font-size: 1.5rem;
                    font-weight: 900;
                    margin: 0;
                    color: #1e293b;
                }

                .studio-header-subtitle {
                    color: var(--text-muted);
                    font-size: 0.9rem;
                    margin: 0;
                }

                .dropzone {
                    height: 120px;
                    border: 2px dashed #f43f5e;
                    border-radius: 16px;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    background: white;
                    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
                }
                .dropzone:hover {
                    border-color: #e11d48;
                    background: rgba(244, 63, 94, 0.02);
                    transform: scale(0.995);
                }
                .upload-icon-box {
                    width: 48px;
                    height: 48px;
                    background: #fff1f2;
                    color: #f43f5e;
                    border-radius: 12px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    margin-bottom: 0.75rem;
                }
                .dropzone h3 { font-size: 1rem; font-weight: 800; margin-bottom: 0.25rem; color: #1e293b; }
                .dropzone p { font-size: 0.8rem; color: var(--text-muted); }

                /* Viewfinder Workspace */
                .viewfinder-section {
                    background: white;
                    border: 1px solid #e2e8f0;
                    box-shadow: 0 4px 12px rgba(0,0,0,0.02);
                    margin-bottom: 2rem;
                }
                .split-grid-toolbar.scan-toolbar {
                    border-bottom: 1px solid #f1f5f9;
                    border-top: none;
                    border-left: none;
                    border-right: none;
                    margin-bottom: 0;
                }
                .viewfinder-workspace {
                    display: grid;
                    grid-template-columns: 1fr 340px;
                    background: #f8fafc;
                }
                @media (max-width: 768px) {
                    .viewfinder-workspace {
                        grid-template-columns: 1fr;
                    }
                }
                .viewfinder-canvas-box {
                    padding: 1rem;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    background: #1e293b;
                    background-image: radial-gradient(#334155 1.5px, transparent 1.5px);
                    background-size: 16px 16px;
                }
                .canvas-crop-relative {
                    position: relative;
                    box-shadow: 0 10px 30px rgba(0,0,0,0.3);
                    border: 1px solid rgba(255,255,255,0.1);
                    line-height: 0;
                }
                .viewfinder-target-img {
                    max-width: 100%;
                    max-height: 190px;
                    display: block;
                }
                
                /* Red dotted viewfinder overlay rectangle */
                .viewfinder-crop-overlay-rect {
                    position: absolute;
                    border: 2px dashed #f43f5e;
                    background: rgba(244, 63, 94, 0.12);
                    box-shadow: none; /* Dark shadow overlay is completely removed here */
                    overflow: hidden;
                    transition: all 0.15s ease-out;
                }

                .viewfinder-controls-inputs {
                    padding: 1.25rem;
                    background: white;
                    border-left: 1px solid #e2e8f0;
                    display: flex;
                    flex-direction: column;
                    gap: 1.25rem;
                    justify-content: center;
                }
                .crop-input-item {
                    display: flex;
                    flex-direction: column;
                    gap: 0.35rem;
                }
                .crop-input-label {
                    font-size: 0.65rem;
                    font-weight: 800;
                    color: #64748b;
                    text-transform: uppercase;
                }
                .crop-input-wrapper {
                    position: relative;
                    width: 100%;
                }
                .crop-input-wrapper .soft-input-studio {
                    padding-right: 2.2rem;
                    padding-left: 0.75rem;
                    width: 100%;
                    box-sizing: border-box;
                }
                .unit-suffix {
                    position: absolute;
                    right: 0.75rem;
                    top: 50%;
                    transform: translateY(-50%);
                    font-size: 0.78rem;
                    font-weight: 800;
                    color: #94a3b8;
                    pointer-events: none;
                    text-transform: lowercase;
                }
                @media (max-width: 768px) {
                    .viewfinder-controls-inputs {
                        border-left: none;
                        border-top: 1px solid #e2e8f0;
                    }
                }

                /* Sidebar Details */
                .control-label-header {
                    font-size: 0.72rem;
                    text-transform: uppercase;
                    color: #64748b;
                    font-weight: 800;
                    margin-bottom: 0.5rem;
                    display: block;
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
                .soft-input-studio:focus {
                    border-color: #f43f5e;
                    background: white;
                    box-shadow: 0 0 0 3px rgba(244, 63, 94, 0.1);
                }

                /* Layout details */
                .merge-layout-grid {
                    display: grid;
                    grid-template-columns: 1fr;
                    gap: 1.25rem;
                }
                .merge-main {
                    min-width: 0; /* Prevents grid cell overflow on narrow screens */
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
                }
                .btn-toolbar-sec:hover {
                    background: #fff1f2;
                    border-color: #f43f5e;
                    color: #f43f5e;
                }

                /* Grid pages selector */
                .split-workspace {
                    background: #0f172a;
                    background-image: radial-gradient(#1e293b 2px, transparent 2px);
                    background-size: 24px 24px;
                    padding: 0.75rem;
                    height: 500px;
                    overflow-y: auto;
                    overflow-x: hidden;
                    border: 1px solid rgba(255, 255, 255, 0.05);
                    border-radius: 0;
                    box-sizing: border-box;
                }
                @media (max-width: 768px) {
                    .split-workspace {
                        height: auto;
                        min-height: 280px;
                        max-height: 420px;
                    }
                }

                /* Live Preview Mockup sheets container */
                .mockup-sheets-container {
                    background: #0f172a;
                    background-image: radial-gradient(#1e293b 2px, transparent 2px);
                    background-size: 24px 24px;
                    padding: 1.25rem;
                    min-height: 300px;
                    max-height: 600px;
                    overflow-y: auto;
                    overflow-x: hidden;
                    display: grid;
                    grid-template-columns: repeat(3, 1fr); /* Three sheets side-by-side on desktop! */
                    gap: 1.25rem;
                    align-content: start;
                    border: 1px solid rgba(255, 255, 255, 0.05);
                    border-radius: 0;
                    box-sizing: border-box;
                }
                @media (max-width: 1200px) {
                    .mockup-sheets-container {
                        grid-template-columns: repeat(2, 1fr); /* Two sheets side-by-side on medium screens/laptops */
                    }
                }
                @media (max-width: 768px) {
                    .mockup-sheets-container {
                        grid-template-columns: 1fr; /* Single column on tablet & mobile */
                        max-height: none;           /* Let height grow naturally so landscape sheets fully show */
                        min-height: 220px;
                        padding: 1rem;
                        gap: 1rem;
                    }
                }
                @media (max-width: 480px) {
                    .mockup-sheets-container {
                        padding: 0.75rem;
                        gap: 0.75rem;
                    }
                }
                .mockup-sheet-wrapper {
                    display: flex;
                    flex-direction: column;
                }

                /* Custom Scrollbar Styles for Dark Containers */
                .split-workspace::-webkit-scrollbar,
                .mockup-sheets-container::-webkit-scrollbar {
                    width: 8px;
                }
                .split-workspace::-webkit-scrollbar-track,
                .mockup-sheets-container::-webkit-scrollbar-track {
                    background: #090d16;
                    border-radius: 0;
                }
                .split-workspace::-webkit-scrollbar-thumb,
                .mockup-sheets-container::-webkit-scrollbar-thumb {
                    background: #334155;
                    border-radius: 0;
                    border: 2px solid #090d16;
                }
                .split-workspace::-webkit-scrollbar-thumb:hover,
                .mockup-sheets-container::-webkit-scrollbar-thumb:hover {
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

                .split-grid {
                    display: grid;
                    grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
                    gap: 0.75rem;
                }

                  .pdf-page-card {
                    background: white;
                    cursor: zoom-in;
                    border: 1px solid rgba(0, 0, 0, 0.08);
                    border-radius: 0;
                    display: flex;
                    flex-direction: column;
                    position: relative;
                    transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
                    box-shadow: 0 4px 12px rgba(0,0,0,0.05);
                    overflow: hidden;
                }
                .pdf-page-card.drag-ready {
                    transform: translateY(-6px) scale(1.04);
                    border: 2px solid #f43f5e;
                    box-shadow: 0 20px 40px rgba(244, 63, 94, 0.3);
                    cursor: grabbing;
                    z-index: 30;
                    transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1), border-color 0.2s ease, box-shadow 0.2s ease;
                }
                .pdf-page-card.dragging {
                    opacity: 0.2;
                    border: 2px dashed rgba(244, 63, 94, 0.4);
                    background: #f8fafc;
                    transform: scale(0.95);
                    box-shadow: none;
                }
                .pdf-page-card.dragging:hover {
                    transform: scale(0.95);
                    box-shadow: none;
                }
                .pdf-page-card.drag-over {
                    border: 2px solid #f43f5e;
                    transform: scale(1.02) translateY(-2px);
                    box-shadow: 0 20px 50px rgba(244, 63, 94, 0.2);
                    z-index: 25;
                }
                .pdf-page-card:hover {
                    transform: translateY(-4px);
                    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.35);
                    border-color: #cbd5e1;
                }
                .pdf-page-card.selected {
                    box-shadow: 0 20px 50px rgba(244, 63, 94, 0.25);
                    border: 1px solid #f43f5e;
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
                    font-size: 0.58rem;
                    font-weight: 700;
                    padding: 1px 4px;
                }
                .page-checkbox {
                    width: 24px;
                    height: 24px;
                    border-radius: 0;
                    border: 1.5px solid white;
                    background: rgba(15, 23, 42, 0.4);
                    backdrop-filter: blur(4px);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    color: white;
                    transition: all 0.2s;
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
                    background: white;
                    padding: 0.25rem;
                }
                .page-thumbnail-img {
                    max-width: 100%;
                    max-height: 140px;
                    box-shadow: 0 4px 10px rgba(0,0,0,0.05);
                    display: block;
                }

                /* Always visible swap arrows on left/right edges */
                .card-swap-btn {
                    position: absolute;
                    top: 50%;
                    transform: translateY(-50%);
                    background: rgba(15, 23, 42, 0.7);
                    backdrop-filter: blur(8px);
                    border: 1px solid rgba(255, 255, 255, 0.15);
                    color: white;
                    width: 22px;
                    height: 22px;
                    border-radius: 0;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
                    z-index: 20;
                }
                .card-swap-btn.left {
                    left: 0.35rem;
                }
                .card-swap-btn.right {
                    right: 0.35rem;
                }
                .card-swap-btn:hover:not(:disabled) {
                    background: #f43f5e;
                    border-color: #f43f5e;
                    transform: translateY(-50%) scale(1.15);
                }
                .card-swap-btn:disabled {
                    opacity: 0;
                    pointer-events: none;
                }

                /* Fullscreen View overlay */
                .fullscreen-overlay {
                    position: fixed;
                    inset: 0;
                    background: rgba(15, 23, 42, 0.9);
                    backdrop-filter: blur(12px);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    z-index: 1100;
                    padding: 2rem;
                }
                .fullscreen-content {
                    position: relative;
                    max-width: 90%;
                    max-height: 90%;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                }
                .fullscreen-img {
                    max-width: 100%;
                    max-height: 80vh;
                    object-fit: contain;
                    box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5);
                    border: 1px solid rgba(255, 255, 255, 0.1);
                }
                .fullscreen-close-btn {
                    position: absolute;
                    top: -3rem;
                    right: 0;
                    background: rgba(255, 255, 255, 0.1);
                    border: none;
                    color: white;
                    width: 40px;
                    height: 40px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    transition: all 0.2s;
                }
                .fullscreen-close-btn:hover {
                    background: #f43f5e;
                    color: white;
                }
                .fullscreen-footer {
                    margin-top: 1rem;
                    color: white;
                    font-size: 0.95rem;
                    font-weight: 800;
                    letter-spacing: 0.5px;
                }

                /* Sidebar panel */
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
                .status-card h4 { font-size: 0.95rem; font-weight: 900; margin: 0 0 1rem 0; color: #1e293b; }

                /* Side-by-side control row */
                .sidebar-controls-row {
                    display: flex;
                    gap: 0.5rem;
                    align-items: flex-start;
                }
                .sidebar-control-half {
                    flex: 1;
                    min-width: 0;
                }

                /* Compact sidebar select dropdown */
                .sidebar-select-wrapper {
                    position: relative;
                    width: 100%;
                }
                .sidebar-select-control {
                    width: 100%;
                    padding: 0.5rem 2rem 0.5rem 0.75rem;
                    font-size: 0.78rem;
                    font-weight: 700;
                    font-family: inherit;
                    color: #1e293b;
                    background: #f8fafc;
                    border: 1px solid #e2e8f0;
                    border-radius: 0;
                    outline: none;
                    appearance: none;
                    -webkit-appearance: none;
                    cursor: pointer;
                    transition: border-color 0.15s, box-shadow 0.15s;
                    box-sizing: border-box;
                }
                .sidebar-select-control:focus {
                    border-color: #f43f5e;
                    box-shadow: 0 0 0 3px rgba(244, 63, 94, 0.1);
                    background: white;
                }
                .sidebar-select-arrow {
                    position: absolute;
                    right: 0.6rem;
                    top: 50%;
                    transform: translateY(-50%);
                    font-size: 0.7rem;
                    color: #f43f5e;
                    pointer-events: none;
                    font-weight: 900;
                }

                .btn-toggle-option {
                    background: #f8fafc;
                    border: 1px solid #e2e8f0;
                    padding: 0.5rem;
                    font-size: 0.72rem;
                    font-weight: 700;
                    color: #475569;
                    cursor: pointer;
                    border-radius: 0;
                    transition: all 0.2s;
                    text-align: center;
                    flex: 1;
                }
                .btn-toggle-option.active {
                    background: #f43f5e;
                    color: white;
                    border-color: #f43f5e;
                    box-shadow: 0 4px 12px rgba(244, 63, 94, 0.2);
                }

                .slider-item { display: flex; flex-direction: column; gap: 0.25rem; }
                .slider-label { display: flex; justify-content: space-between; font-size: 0.7rem; font-weight: 750; color: #475569; }
                .range-slider-sub {
                    width: 100%;
                    height: 5px;
                    background: #e2e8f0;
                    border-radius: 0;
                    outline: none;
                    cursor: pointer;
                    accent-color: #f43f5e;
                }

                .split-actions-container {
                    margin-top: 1.5rem;
                    display: flex;
                    flex-direction: column;
                    gap: 0.75rem;
                }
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


                .spin { animation: spin 1s linear infinite; }
                @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }

                /* Back button hover */
                .btn-back-compact:hover {
                    background: #e2e8f0 !important;
                    color: #1e293b !important;
                }

                /* Skeleton loading cards for pages not yet rendered */
                .skeleton-pulse-card {
                    background: white;
                    border: 1px solid rgba(0,0,0,0.08);
                    display: flex;
                    flex-direction: column;
                    overflow: hidden;
                    min-height: 140px;
                    box-shadow: 0 4px 12px rgba(0,0,0,0.04);
                }
                .skeleton-thumbnail-shimmer {
                    flex: 1;
                    background: linear-gradient(90deg, #f1f5f9 0%, #e2e8f0 50%, #f1f5f9 100%);
                    background-size: 200% 100%;
                    animation: shimmer-skeleton 1.5s ease-in-out infinite;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    gap: 0.5rem;
                    color: #94a3b8;
                    font-size: 0.7rem;
                    font-weight: 700;
                    padding: 1rem;
                }
                @keyframes shimmer-skeleton {
                    0% { background-position: -200% 0; }
                    100% { background-position: 200% 0; }
                }

                /* Tab switcher mobile margin fix */
                @media (max-width: 768px) {
                    .tab-switcher-nav {
                        margin-top: 1.25rem !important;
                    }
                }

                @media (min-width: 769px) {
                    .merge-layout-grid.has-files {
                        grid-template-columns: 1fr 310px;
                    }
                }

                @media (max-width: 768px) {
                    .studio-top-nav {
                        margin-bottom: 0.75rem;
                    }
                    .studio-header {
                        margin-bottom: 1rem;
                        display: flex;
                        align-items: center;
                        gap: 0.5rem;
                    }
                    .studio-header-title-container {
                        margin-bottom: 0;
                    }
                    .studio-header-icon-wrapper {
                        padding: 0.35rem;
                        border-radius: 0;
                    }
                    .studio-header-icon-wrapper svg {
                        width: 16px;
                        height: 16px;
                    }
                    .studio-header-title {
                        font-size: 1.1rem;
                    }
                    .studio-header-subtitle {
                        display: none;
                    }
                    
                    .viewfinder-workspace {
                        grid-template-columns: 1fr;
                    }
                    /* .viewfinder-controls-sliders rule removed — correct rule applied at 768px above */
                    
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
                        padding: 1.5rem 1rem;
                    }
                    .split-grid {
                        grid-template-columns: repeat(auto-fill, minmax(90px, 1fr));
                        gap: 0.75rem;
                    }
                }

                /* Processing/Upload Modal mockup styling */
                .pdf-modal-backdrop {
                    position: fixed;
                    inset: 0;
                    background: rgba(15, 23, 42, 0.65);
                    backdrop-filter: blur(8px);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    z-index: 1000;
                }
                .pdf-modal-card {
                    position: relative;
                    background: #ffffff;
                    width: 100%;
                    max-width: 440px;
                    border-radius: 0;
                    padding: 2.5rem;
                    box-shadow: 0 25px 50px -12px rgba(15, 23, 42, 0.25), 0 0 1px rgba(15, 23, 42, 0.1);
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    overflow: hidden;
                    box-sizing: border-box;
                }
                .pink-gradient-spot {
                    position: absolute;
                    top: 0;
                    left: 0;
                    width: 150px;
                    height: 150px;
                    background: radial-gradient(circle at 0% 0%, rgba(244, 63, 94, 0.16) 0%, transparent 70%);
                    pointer-events: none;
                }
                .progress-ring-outer {
                    position: relative;
                    width: 96px;
                    height: 96px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    margin-bottom: 1.5rem;
                }
                .progress-ring-svg {
                    transform: rotate(-90deg);
                    position: absolute;
                    top: 0;
                    left: 0;
                }
                .progress-ring-track {
                    fill: none;
                    stroke: rgba(244, 63, 94, 0.08);
                    stroke-width: 3.5px;
                }
                .progress-ring-indicator {
                    fill: none;
                    stroke: #f43f5e;
                    stroke-width: 3.5px;
                    stroke-linecap: round;
                }
                .progress-ring-center {
                    width: 68px;
                    height: 68px;
                    border-radius: 50%;
                    background: #fff1f2;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    color: #f43f5e;
                    box-shadow: inset 0 2px 4px rgba(244, 63, 94, 0.04);
                }
                .pdf-modal-title {
                    font-size: 1.35rem;
                    font-weight: 800;
                    color: #0f172a;
                    margin: 0 0 0.4rem 0;
                    letter-spacing: -0.02em;
                }
                .pdf-modal-subtitle {
                    font-size: 0.85rem;
                    color: #64748b;
                    margin: 0 0 1.75rem 0;
                    font-weight: 500;
                }
                .progress-info-container {
                    width: 100%;
                    margin-bottom: 2rem;
                }
                .progress-info-row {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    font-size: 0.85rem;
                }
                .progress-percentage {
                    color: #f43f5e;
                    font-size: 0.95rem;
                    font-weight: 900;
                }
                .progress-status-text {
                    color: #64748b;
                    font-size: 0.78rem;
                    font-weight: 600;
                }
                .steps-list {
                    width: 100%;
                    display: flex;
                    flex-direction: column;
                    gap: 0.85rem;
                    padding-top: 1.5rem;
                    border-top: 1px solid #f1f5f9;
                    align-items: flex-start;
                }
                .step-row {
                    display: flex;
                    align-items: center;
                    gap: 0.75rem;
                    width: 100%;
                }
                .step-indicator {
                    width: 18px;
                    height: 18px;
                    border-radius: 50%;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    flex-shrink: 0;
                    transition: all 0.25s ease;
                }
                .step-label {
                    font-size: 0.82rem;
                    font-weight: 600;
                    transition: all 0.25s ease;
                }
                .status-completed .step-indicator {
                    background: #ffe4e6;
                    color: #f43f5e;
                }
                .status-completed .step-label {
                    color: #f43f5e;
                    font-weight: 700;
                }
                .status-active .step-indicator {
                    background: #ffe4e6;
                    border: 1px solid rgba(244, 63, 94, 0.1);
                    animation: pulse-ring 2s infinite;
                }
                .step-dot-active-inner {
                    width: 6px;
                    height: 6px;
                    border-radius: 50%;
                    background: #f43f5e;
                }
                .status-active .step-label {
                    color: #f43f5e;
                    font-weight: 800;
                }
                .status-pending .step-indicator {
                    background: #f8fafc;
                    border: 1.5px solid #cbd5e1;
                }
                .step-dot-pending-inner {
                    width: 6px;
                    height: 6px;
                    border-radius: 50%;
                    background: #cbd5e1;
                }
                .status-pending .step-label {
                    color: #94a3b8;
                    font-weight: 500;
                }
                @keyframes pulse-ring {
                    0% {
                        box-shadow: 0 0 0 0 rgba(244, 63, 94, 0.4);
                    }
                    70% {
                        box-shadow: 0 0 0 6px rgba(244, 63, 94, 0);
                    }
                    100% {
                        box-shadow: 0 0 0 0 rgba(244, 63, 94, 0);
                    }
                }
            `}</style>
        </main>
    );
};

export default MicroPdf;
