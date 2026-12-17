import SEO from '../../components/SEO';
import { buildToolStructuredData } from '../../utils/seoSchemas';
import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
    LayoutGrid, ChevronLeft, ChevronRight, FileText, Download,
    RotateCw, RotateCcw, Plus, X, Check, AlertCircle, Trash2,
    GripVertical, ArrowRight, Eye, Minimize2, Droplets, Lock, Unlock,
    Crop, ZoomIn
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import * as pdfjsLib from 'pdfjs-dist';
import { configurePdfWorker } from '../../utils/pdfWorker';
import { PDFDocument } from 'pdf-lib';
import { loadEditablePdfDoc } from '../../utils/pdfLoadSafe';
import {
    DndContext,
    closestCenter,
    PointerSensor,
    TouchSensor,
    useSensor,
    useSensors
} from '@dnd-kit/core';
import {
    arrayMove,
    SortableContext,
    horizontalListSortingStrategy,
    useSortable
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
    isPdfFile,
    computeThumbnailScale,
    formatBytesCompact,
    canvasToThumbnailUrl
} from '../../utils/pdfMergeHelpers';
import { consumeHandoffFiles, getChainTargets, setHandoffFiles } from '../../services/toolHandoffStore';

// Set up bundled local PDF.js worker
configurePdfWorker(pdfjsLib);

const GRID_PRESETS = [
    { id: '1x2', label: '2 / sheet', sub: '1×2', rows: 1, cols: 2 },
    { id: '2x2', label: '4 / sheet', sub: '2×2', rows: 2, cols: 2 },
    { id: '3x3', label: '9 / sheet', sub: '3×3', rows: 3, cols: 3 },
    { id: '4x4', label: '16 / sheet', sub: '4×4', rows: 4, cols: 4 },
    { id: 'custom', label: 'Custom', sub: 'Grid', rows: null, cols: null }
];

const TOOL_CARD_META = {
    'pdf-viewer': { icon: Eye, desc: 'Read & annotate' },
    'pdf-compressor': { icon: Minimize2, desc: 'Reduce file size' },
    'pdf-watermark': { icon: Droplets, desc: 'Add text or stamp' },
    'pdf-protect': { icon: Lock, desc: 'Set password lock' },
    'pdf-unlock': { icon: Unlock, desc: 'Remove security' }
};

const SortableSourcePageCard = ({ page, index, isSelected, onToggle, onDelete }) => {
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
        zIndex: isDragging ? 30 : 1
    };

    return (
        <div
            ref={setNodeRef}
            style={style}
            className={`mp-page-card ${isSelected ? 'is-selected' : ''} ${isDragging ? 'is-dragging' : ''}`}
            onClick={() => onToggle(page.pageNumber)}
        >
            <div className="mp-thumb-box" {...attributes} {...listeners}>
                <button
                    type="button"
                    className={`mp-page-check ${isSelected ? 'checked' : ''}`}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                        e.stopPropagation();
                        onToggle(page.pageNumber);
                    }}
                    aria-label={isSelected ? `Exclude page ${page.pageNumber}` : `Include page ${page.pageNumber}`}
                    title={isSelected ? 'Included in sheets' : 'Excluded'}
                >
                    {isSelected && <Check size={10} strokeWidth={3.5} />}
                </button>
                <img
                    src={page.thumbnail}
                    alt={`Page ${page.pageNumber}`}
                    draggable={false}
                />
                {!isSelected && <div className="mp-glass-blur" aria-hidden="true" />}
            </div>

            <div className="mp-card-footer">
                <div className="mp-footer-left" {...attributes} {...listeners}>
                    <GripVertical size={12} className="mp-drag-grip" />
                    <span className="mp-page-num">P{page.pageNumber}</span>
                </div>
                <button
                    type="button"
                    className="mp-card-delete-btn"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                        e.stopPropagation();
                        onDelete(index);
                    }}
                    aria-label={`Remove page ${page.pageNumber}`}
                    title={`Remove P${page.pageNumber}`}
                >
                    <Trash2 size={12} strokeWidth={2.1} />
                </button>
            </div>
        </div>
    );
};

const MicroPdf = () => {
    const navigate = useNavigate();
    const [file, setFile] = useState(null);
    const [pages, setPages] = useState([]);
    const [totalPages, setTotalPages] = useState(0);
    const [selectedPages, setSelectedPages] = useState(new Set());
    const [deletedHistory, setDeletedHistory] = useState([]);

    // Core layout & grid state
    const [gridPreset, setGridPreset] = useState('2x2'); // '1x2' | '2x2' | '3x3' | '4x4' | 'custom'
    const [customRows, setCustomRows] = useState(3);
    const [customCols, setCustomCols] = useState(2);
    const [orientation, setOrientation] = useState('auto'); // 'auto' | 'portrait' | 'landscape'
    const [flowSequence, setFlowSequence] = useState('horizontal'); // 'horizontal' | 'vertical'

    // Crop margins in mm/cm
    const [cropUnit, setCropUnit] = useState('mm'); // 'mm' | 'cm'
    const [leftCropVal, setLeftCropVal] = useState(12);
    const [rightCropVal, setRightCropVal] = useState(12);
    const [topCropVal, setTopCropVal] = useState(18);
    const [bottomCropVal, setBottomCropVal] = useState(18);
    const [pageWidthPoints, setPageWidthPoints] = useState(595.28);
    const [pageHeightPoints, setPageHeightPoints] = useState(841.89);
    const [samplePageIdx, setSamplePageIdx] = useState(0);

    const [gutter, setGutter] = useState(6);
    const [drawGuides, setDrawGuides] = useState(true);
    const [outputName, setOutputName] = useState('');

    // Workspace view tabs: 'preview' | 'margins' | 'pages'
    const [activeTab, setActiveTab] = useState('preview');
    const [zoomSheet, setZoomSheet] = useState(null);

    // Loading & export progress states
    const [loading, setLoading] = useState(false);
    const [loadProgress, setLoadProgress] = useState(0);
    const [pendingPageCount, setPendingPageCount] = useState(0);
    const [loadingMeta, setLoadingMeta] = useState({ title: '', fileName: '' });
    const [processing, setProcessing] = useState(false);
    const [exportStatusLabel, setExportStatusLabel] = useState('');
    const [isDraggingOver, setIsDraggingOver] = useState(false);
    const [outputResult, setOutputResult] = useState(null);
    const [handoffBusyId, setHandoffBusyId] = useState(null);
    const [error, setError] = useState(null);
    const [success, setSuccess] = useState(null);

    const fileInputRef = useRef(null);
    const loadSessionRef = useRef(0);
    const objectUrlsRef = useRef([]);
    const resultUrlRef = useRef(null);
    const handoffLoadedRef = useRef(false);

    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
        useSensor(TouchSensor, { activationConstraint: { delay: 140, tolerance: 6 } })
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
        };
    }, []);

    // Cap crop inputs cleanly at 35% per edge so source pages cannot collapse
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
            bottom: Math.max(0, Math.min(35, (bottomPts / pageHeightPoints) * 100))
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

    const applyCropPreset = (preset) => {
        const toUnit = (mmVal) => (cropUnit === 'mm' ? mmVal : parseFloat((mmVal / 10).toFixed(1)));
        if (preset === 'none') {
            setTopCropVal(0);
            setBottomCropVal(0);
            setLeftCropVal(0);
            setRightCropVal(0);
        } else if (preset === 'tight') {
            setTopCropVal(Math.min(maxTopBottom, toUnit(10)));
            setBottomCropVal(Math.min(maxTopBottom, toUnit(10)));
            setLeftCropVal(Math.min(maxLeftRight, toUnit(8)));
            setRightCropVal(Math.min(maxLeftRight, toUnit(8)));
        } else {
            setTopCropVal(Math.min(maxTopBottom, toUnit(18)));
            setBottomCropVal(Math.min(maxTopBottom, toUnit(18)));
            setLeftCropVal(Math.min(maxLeftRight, toUnit(12)));
            setRightCropVal(Math.min(maxLeftRight, toUnit(12)));
        }
    };

    const gridConfig = useMemo(() => {
        const found = GRID_PRESETS.find((g) => g.id === gridPreset);
        if (found && found.rows && found.cols) {
            return { rows: found.rows, cols: found.cols };
        }
        return {
            rows: Math.max(1, Math.min(8, parseInt(customRows, 10) || 2)),
            cols: Math.max(1, Math.min(8, parseInt(customCols, 10) || 2))
        };
    }, [gridPreset, customRows, customCols]);

    const isSheetLandscape = useMemo(() => {
        if (orientation === 'landscape') return true;
        if (orientation === 'portrait') return false;
        if (gridConfig.cols > gridConfig.rows) return true;
        if (gridConfig.cols === gridConfig.rows && pageWidthPoints > pageHeightPoints) return true;
        return false;
    }, [orientation, gridConfig, pageWidthPoints, pageHeightPoints]);

    const loadPdf = async (selectedFile) => {
        if (!isPdfFile(selectedFile)) {
            setError('Please select a valid PDF file.');
            return;
        }

        const currentSession = ++loadSessionRef.current;
        revokeTrackedUrls();
        revokeResultUrl();

        setOutputResult(null);
        setZoomSheet(null);
        setDeletedHistory([]);
        setSamplePageIdx(0);
        setLoading(true);
        setLoadProgress(6);
        setPendingPageCount(4);
        setLoadingMeta({ title: 'Preparing page previews...', fileName: selectedFile.name });
        setError(null);
        setSuccess(null);
        setFile(selectedFile);
        setPages([]);
        setTotalPages(0);
        setSelectedPages(new Set());
        setOutputName(`${selectedFile.name.replace(/\.pdf$/i, '')}_sheets`);

        const sharedCanvas = document.createElement('canvas');
        const sharedCtx = sharedCanvas.getContext('2d', { alpha: false });
        let pdf = null;

        try {
            const arrayBuffer = await selectedFile.arrayBuffer();
            pdf = await pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) }).promise;

            if (loadSessionRef.current !== currentSession) {
                pdf.destroy?.();
                return;
            }

            setTotalPages(pdf.numPages);
            setPendingPageCount(pdf.numPages);
            setSelectedPages(new Set(Array.from({ length: pdf.numPages }, (_, idx) => idx + 1)));
            setLoadProgress(14);

            if (pdf.numPages > 0) {
                const firstPage = await pdf.getPage(1);
                const firstViewport = firstPage.getViewport({ scale: 1 });
                setPageWidthPoints(firstViewport.width);
                setPageHeightPoints(firstViewport.height);
            }

            const sessionPrefix = Math.random().toString(36).slice(2, 9);
            const batchBuffer = [];

            for (let i = 1; i <= pdf.numPages; i++) {
                if (loadSessionRef.current !== currentSession) return;

                const page = await pdf.getPage(i);
                const baseViewport = page.getViewport({ scale: 1 });
                const thumbScale = computeThumbnailScale(baseViewport.width, 360);
                const viewport = page.getViewport({ scale: thumbScale });
                sharedCanvas.width = Math.max(1, Math.floor(viewport.width));
                sharedCanvas.height = Math.max(1, Math.floor(viewport.height));

                sharedCtx.fillStyle = '#ffffff';
                sharedCtx.fillRect(0, 0, sharedCanvas.width, sharedCanvas.height);

                await page.render({ canvasContext: sharedCtx, viewport }).promise;
                page.cleanup?.();

                const { url, isObjectUrl } = await canvasToThumbnailUrl(sharedCanvas);
                if (isObjectUrl && url) {
                    objectUrlsRef.current.push(url);
                }

                batchBuffer.push({
                    id: `mp-${sessionPrefix}-${i}`,
                    pageNumber: i,
                    thumbnail: url
                });

                const shouldFlush = batchBuffer.length >= 4 || i === pdf.numPages || i <= 2;
                if (shouldFlush) {
                    const chunk = batchBuffer.splice(0, batchBuffer.length);
                    setPages((prev) => [...prev, ...chunk]);
                }

                setLoadProgress(Math.round(14 + (i / pdf.numPages) * 86));
                setLoadingMeta({
                    title: `Rendering pages ${i} of ${pdf.numPages}...`,
                    fileName: selectedFile.name
                });

                if (i % 4 === 0) {
                    await new Promise((r) => setTimeout(r, 0));
                }
            }
        } catch (err) {
            if (loadSessionRef.current === currentSession) {
                console.error('PDF load error:', err);
                setError(`Failed to load PDF: ${err.message || 'Check that file is not encrypted.'}`);
                setFile(null);
            }
        } finally {
            pdf?.destroy?.();
            if (loadSessionRef.current === currentSession) {
                setLoading(false);
                setPendingPageCount(0);
            }
        }
    };

    // Consume PDF handoff from another Workspace tool (?handoff=1)
    useEffect(() => {
        if (handoffLoadedRef.current) return;
        const params = new URLSearchParams(window.location.search);
        if (!params.get('handoff')) return;
        handoffLoadedRef.current = true;
        const handoff = consumeHandoffFiles();
        if (handoff?.files?.[0]) {
            loadPdf(handoff.files[0]);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const handleFileChange = (e) => {
        const picked = e.target.files?.[0];
        if (picked) loadPdf(picked);
        e.target.value = '';
    };

    const handleDragOver = (e) => {
        e.preventDefault();
        setIsDraggingOver(true);
    };

    const handleDragLeave = () => {
        setIsDraggingOver(false);
    };

    const handleDropFiles = (e) => {
        e.preventDefault();
        setIsDraggingOver(false);
        const dropped = e.dataTransfer?.files?.[0];
        if (dropped) loadPdf(dropped);
    };

    const togglePageSelection = (pageNum) => {
        setSelectedPages((prev) => {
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
        setSelectedPages(new Set(pages.map((p) => p.pageNumber)));
    };

    const deselectAll = () => {
        setSelectedPages(new Set());
    };

    const handleDragEnd = (event) => {
        const { active, over } = event;
        if (!over || active.id === over.id) return;
        setPages((items) => {
            const oldIdx = items.findIndex((p) => p.id === active.id);
            const newIdx = items.findIndex((p) => p.id === over.id);
            if (oldIdx === -1 || newIdx === -1) return items;
            return arrayMove(items, oldIdx, newIdx);
        });
    };

    const handleDeletePage = (index) => {
        const targetPage = pages[index];
        if (!targetPage) return;

        const wasSelected = selectedPages.has(targetPage.pageNumber);
        setPages((prev) => prev.filter((_, i) => i !== index));
        setSelectedPages((prev) => {
            const next = new Set(prev);
            next.delete(targetPage.pageNumber);
            return next;
        });
        setDeletedHistory((prev) => [...prev, { page: targetPage, index, wasSelected }]);
    };

    const handleUndoDelete = useCallback(() => {
        if (!deletedHistory.length) return;
        const latest = deletedHistory[deletedHistory.length - 1];
        setDeletedHistory((prev) => prev.slice(0, -1));
        setPages((cur) => {
            if (cur.some((p) => p.id === latest.page.id)) return cur;
            const copy = [...cur];
            const safeIdx = Math.max(0, Math.min(latest.index, copy.length));
            copy.splice(safeIdx, 0, latest.page);
            return copy;
        });
        if (latest.wasSelected) {
            setSelectedPages((curSel) => {
                const next = new Set(curSel);
                next.add(latest.page.pageNumber);
                return next;
            });
        }
    }, [deletedHistory]);

    const handleRestoreAllDeleted = () => {
        if (!deletedHistory.length) return;
        setPages((cur) => {
            const next = [...cur];
            for (let i = deletedHistory.length - 1; i >= 0; i--) {
                const entry = deletedHistory[i];
                if (!next.some((p) => p.id === entry.page.id)) {
                    const safeIdx = Math.max(0, Math.min(entry.index, next.length));
                    next.splice(safeIdx, 0, entry.page);
                }
            }
            return next;
        });
        setSelectedPages((curSel) => {
            const next = new Set(curSel);
            for (const entry of deletedHistory) {
                if (entry.wasSelected) next.add(entry.page.pageNumber);
            }
            return next;
        });
        setDeletedHistory([]);
    };

    useEffect(() => {
        const onKeyDown = (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
                const tag = document.activeElement?.tagName?.toLowerCase();
                if (tag === 'input' || tag === 'textarea') return;
                if (deletedHistory.length > 0 && !outputResult) {
                    e.preventDefault();
                    handleUndoDelete();
                }
            } else if (e.key === 'Escape' && zoomSheet) {
                setZoomSheet(null);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [deletedHistory.length, outputResult, zoomSheet, handleUndoDelete]);

    const targets = useMemo(
        () => pages.filter((p) => selectedPages.has(p.pageNumber)),
        [pages, selectedPages]
    );

    // Real-time sheet grid arrangement for WYSIWYG preview
    const sheetGrids = useMemo(() => {
        if (!targets.length) return [];
        const { rows, cols } = gridConfig;
        const itemsPerPage = rows * cols;
        const sheetCount = Math.ceil(targets.length / itemsPerPage);
        const list = [];

        for (let s = 0; s < sheetCount; s++) {
            const gridCells = Array(itemsPerPage).fill(null);
            for (let cellIdx = 0; cellIdx < itemsPerPage; cellIdx++) {
                const targetIdx = (s * itemsPerPage) + cellIdx;
                if (targetIdx < targets.length) {
                    const pageObj = targets[targetIdx];
                    let r = Math.floor(cellIdx / cols);
                    let c = cellIdx % cols;
                    if (flowSequence === 'vertical') {
                        c = Math.floor(cellIdx / rows);
                        r = cellIdx % rows;
                    }
                    gridCells[r * cols + c] = pageObj;
                }
            }
            list.push({ sheetIndex: s + 1, cells: gridCells });
        }
        return list;
    }, [targets, gridConfig, flowSequence]);

    const triggerBlobDownload = (url, fileName) => {
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    // Fast vector compilation engine using pdf-lib
    const generatePrintablePdf = async () => {
        if (!file || targets.length === 0) {
            setError('Please include at least one page.');
            return;
        }

        setProcessing(true);
        setExportStatusLabel('Preparing source PDF...');
        setError(null);
        setSuccess(null);

        try {
            const fileBytes = await file.arrayBuffer();
            const sourceDoc = await loadEditablePdfDoc(fileBytes, file?.name || 'this PDF');
            const compiledDoc = await PDFDocument.create();

            const { rows, cols } = gridConfig;
            const itemsPerPage = rows * cols;
            const totalOutputSheets = Math.ceil(targets.length / itemsPerPage);

            const standardWidth = 595.28;
            const standardHeight = 841.89;
            const outputWidth = isSheetLandscape ? standardHeight : standardWidth;
            const outputHeight = isSheetLandscape ? standardWidth : standardHeight;

            for (let sheetIdx = 0; sheetIdx < totalOutputSheets; sheetIdx++) {
                setExportStatusLabel(`Building sheet ${sheetIdx + 1}/${totalOutputSheets}...`);
                const outputPage = compiledDoc.addPage([outputWidth, outputHeight]);

                if (drawGuides) {
                    const rowGap = outputHeight / rows;
                    const colGap = outputWidth / cols;

                    for (let c = 1; c < cols; c++) {
                        outputPage.drawLine({
                            start: { x: c * colGap, y: 0 },
                            end: { x: c * colGap, y: outputHeight },
                            thickness: 0.5,
                            color: { type: 'RGB', red: 0.72, green: 0.72, blue: 0.76 },
                            dashArray: [3, 3]
                        });
                    }

                    for (let r = 1; r < rows; r++) {
                        outputPage.drawLine({
                            start: { x: 0, y: r * rowGap },
                            end: { x: outputWidth, y: r * rowGap },
                            thickness: 0.5,
                            color: { type: 'RGB', red: 0.72, green: 0.72, blue: 0.76 },
                            dashArray: [3, 3]
                        });
                    }
                }

                for (let cellIdx = 0; cellIdx < itemsPerPage; cellIdx++) {
                    const targetIdx = (sheetIdx * itemsPerPage) + cellIdx;
                    if (targetIdx >= targets.length) break;

                    const sourcePageNumber = targets[targetIdx].pageNumber;
                    const sourcePage = sourceDoc.getPage(sourcePageNumber - 1);

                    const { x: origX, y: origY, width: origW, height: origH } = sourcePage.getCropBox();
                    const leftCropPts = origW * (cropPercentages.left / 100);
                    const rightCropPts = origW * (cropPercentages.right / 100);
                    const topCropPts = origH * (cropPercentages.top / 100);
                    const bottomCropPts = origH * (cropPercentages.bottom / 100);

                    const nextW = Math.max(10, origW - leftCropPts - rightCropPts);
                    const nextH = Math.max(10, origH - topCropPts - bottomCropPts);

                    sourcePage.setCropBox(
                        origX + leftCropPts,
                        origY + bottomCropPts,
                        nextW,
                        nextH
                    );

                    const [embeddedPage] = await compiledDoc.embedPages([sourcePage]);

                    let gridRow = Math.floor(cellIdx / cols);
                    let gridCol = cellIdx % cols;
                    if (flowSequence === 'vertical') {
                        gridCol = Math.floor(cellIdx / rows);
                        gridRow = cellIdx % rows;
                    }

                    const cellW = outputWidth / cols;
                    const cellH = outputHeight / rows;
                    const paddedW = Math.max(12, cellW - (2 * gutter));
                    const paddedH = Math.max(12, cellH - (2 * gutter));

                    const scale = Math.min(paddedW / embeddedPage.width, paddedH / embeddedPage.height);
                    const drawW = embeddedPage.width * scale;
                    const drawH = embeddedPage.height * scale;

                    const xOffset = gutter + (paddedW - drawW) / 2;
                    const yOffset = gutter + (paddedH - drawH) / 2;
                    const cellLeftX = gridCol * cellW;
                    const cellBottomY = (rows - 1 - gridRow) * cellH;

                    outputPage.drawPage(embeddedPage, {
                        x: cellLeftX + xOffset,
                        y: cellBottomY + yOffset,
                        width: drawW,
                        height: drawH
                    });
                }

                if (sheetIdx % 4 === 3) {
                    await new Promise((r) => setTimeout(r, 0));
                }
            }

            setExportStatusLabel('Saving PDF...');
            const pdfBytes = await compiledDoc.save();
            const blob = new Blob([pdfBytes], { type: 'application/pdf' });
            const rawBase = (outputName || 'pages_per_sheet').trim().replace(/\.pdf$/i, '') || 'pages_per_sheet';
            const finalFileName = `${rawBase}.pdf`;

            revokeResultUrl();
            const url = URL.createObjectURL(blob);
            resultUrlRef.current = url;
            triggerBlobDownload(url, finalFileName);

            setOutputResult({
                fileName: finalFileName,
                sheetCount: totalOutputSheets,
                sourceCount: targets.length,
                sizeBytes: blob.size,
                blob,
                previewThumb: targets[0]?.thumbnail || null
            });
            setSuccess(`Created ${totalOutputSheets}-sheet PDF from ${targets.length} pages.`);
            setTimeout(() => setSuccess(null), 2800);
        } catch (err) {
            console.error('Pages per Sheet compile error:', err);
            setError('Failed to build PDF. Make sure the file is not encrypted.');
        } finally {
            setProcessing(false);
            setExportStatusLabel('');
        }
    };

    const handleDownloadAgain = () => {
        if (!outputResult || !resultUrlRef.current) return;
        triggerBlobDownload(resultUrlRef.current, outputResult.fileName);
    };

    const chainTools = useMemo(() => getChainTargets('micro-pdf', 1), []);

    const handleSendToTool = async (tool) => {
        if (!outputResult?.blob || handoffBusyId) return;
        setHandoffBusyId(tool.id);
        try {
            const outFile = new File([outputResult.blob], outputResult.fileName, {
                type: 'application/pdf',
                lastModified: Date.now()
            });
            setHandoffFiles([outFile], 'micro-pdf');
            navigate(`${tool.route}?handoff=1`);
        } catch (err) {
            setError(err.message || 'Could not pass file to the selected tool.');
        } finally {
            setHandoffBusyId(null);
        }
    };

    const reset = () => {
        loadSessionRef.current += 1;
        revokeTrackedUrls();
        revokeResultUrl();
        setFile(null);
        setPages([]);
        setTotalPages(0);
        setSelectedPages(new Set());
        setDeletedHistory([]);
        setOutputResult(null);
        setZoomSheet(null);
        setError(null);
        setSuccess(null);
        setOutputName('');
        setSamplePageIdx(0);
        setLeftCropVal(12);
        setRightCropVal(12);
        setTopCropVal(18);
        setBottomCropVal(18);
        setCropUnit('mm');
    };

    const samplePage = pages[Math.min(samplePageIdx, Math.max(0, pages.length - 1))] || null;

    return (
        <main className="container pop-in micro-pdf-container">
            <SEO
                title="Pages per Sheet – Print Multiple PDF Pages on One Sheet Free"
                description="Combine 2, 4, 9, or 16 PDF pages onto a single printable sheet with custom grid layouts, white-margin cropping, and fold guides locally on Noteground."
                canonicalPath="/workspace/micro-pdf"
                structuredData={buildToolStructuredData({
                    name: 'Pages per Sheet – Print Multiple PDF Pages on One Sheet Free',
                    description: 'Combine 2, 4, 9, or 16 PDF pages onto a single printable sheet with custom grid layouts, white-margin cropping, and fold guides locally on Noteground.',
                    path: '/workspace/micro-pdf'
                })}
            />

            <header className="mp-header">
                <div className="mp-header-left">
                    <button
                        type="button"
                        onClick={() => (outputResult ? setOutputResult(null) : navigate('/workspace'))}
                        className="mp-bare-back-btn"
                        aria-label={outputResult ? 'Back to Editor' : 'Back to Workspace'}
                        title="Back"
                    >
                        <ChevronLeft size={20} strokeWidth={2.1} />
                    </button>
                    <div className="mp-header-brand">
                        <LayoutGrid size={17} strokeWidth={2} className="mp-brand-icon" />
                        <h1 className="mp-title">Pages per Sheet</h1>
                    </div>
                </div>

                <div className="mp-header-actions">
                    {!outputResult && deletedHistory.length > 0 && (
                        <button
                            type="button"
                            onClick={handleUndoDelete}
                            className="mp-undo-inline-btn"
                            title="Undo last page removal"
                        >
                            <RotateCcw size={13} strokeWidth={2.2} />
                            <span>Undo</span>
                        </button>
                    )}
                    {file && (
                        <button
                            type="button"
                            onClick={reset}
                            className="mp-bare-clear-btn"
                            title="Clear PDF"
                        >
                            <X size={14} strokeWidth={2.1} />
                            <span>{outputResult ? 'New PDF' : 'Clear'}</span>
                        </button>
                    )}
                </div>
            </header>

            <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                accept="application/pdf"
                style={{ display: 'none' }}
            />

            {outputResult ? (
                <section className="mp-complete-wrap" aria-label="Printable PDF Ready">
                    <div className="mp-complete-card">
                        <div className="mp-complete-top">
                            <span className="mp-complete-badge">
                                <Check size={13} strokeWidth={2.5} />
                                <span>Download Complete</span>
                            </span>
                            <h2 className="mp-complete-heading">Your multi-page sheet PDF is ready</h2>
                        </div>

                        <div className="mp-final-file-well">
                            <div className="mp-final-file-row">
                                <div className="mp-final-thumb">
                                    {outputResult.previewThumb ? (
                                        <img src={outputResult.previewThumb} alt={`${outputResult.fileName} preview`} />
                                    ) : (
                                        <FileText size={20} color="#f43f5e" />
                                    )}
                                </div>
                                <div className="mp-final-meta-col">
                                    <p className="mp-final-filename">{outputResult.fileName}</p>
                                    <p className="mp-final-specs">
                                        {outputResult.sheetCount} {outputResult.sheetCount === 1 ? 'sheet' : 'sheets'} ({outputResult.sourceCount} pages) · {formatBytesCompact(outputResult.sizeBytes)}
                                    </p>
                                </div>
                            </div>
                        </div>

                        <div className="mp-complete-actions">
                            <button
                                type="button"
                                onClick={handleDownloadAgain}
                                className="mp-export-btn mp-download-again-btn"
                            >
                                <Download size={15} />
                                <span>Download Again</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setOutputResult(null)}
                                className="mp-secondary-pill-btn"
                            >
                                <ChevronLeft size={14} />
                                <span>Back to Editor</span>
                            </button>
                        </div>
                    </div>

                    <div className="mp-other-tools-section">
                        <div className="mp-other-tools-header">
                            <h3>Other Tools</h3>
                            <button
                                type="button"
                                onClick={() => navigate('/workspace')}
                                className="mp-all-tools-link"
                            >
                                <span>All Tools</span>
                                <ArrowRight size={13} />
                            </button>
                        </div>

                        <div className="mp-other-tools-grid">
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
                                        className="mp-other-tool-card"
                                    >
                                        <span className="mp-other-tool-icon">
                                            {isBusy ? <RotateCw size={16} className="spin" /> : <ToolIcon size={16} strokeWidth={2} />}
                                        </span>
                                        <span className="mp-other-tool-text">
                                            <strong>{tool.label}</strong>
                                            <span>{meta.desc}</span>
                                        </span>
                                        <ArrowRight size={13} className="mp-other-tool-arrow" />
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </section>
            ) : !file ? (
                <section className="mp-empty-wrap">
                    <div
                        onClick={() => fileInputRef.current?.click()}
                        onDragOver={handleDragOver}
                        onDragLeave={handleDragLeave}
                        onDrop={handleDropFiles}
                        className={`mp-dropzone ${isDraggingOver ? 'is-dragging' : ''}`}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                fileInputRef.current?.click();
                            }
                        }}
                    >
                        <div className="mp-hero-emblem" aria-hidden="true">
                            <div className="mp-paper-card mp-paper-back">
                                <span className="mp-mini-grid-cells">
                                    <span /><span /><span /><span />
                                </span>
                            </div>
                            <div className="mp-paper-card mp-paper-front">
                                <span className="mp-mini-grid-cells">
                                    <span /><span /><span /><span />
                                </span>
                            </div>
                            <div className="mp-dropzone-icon">
                                <LayoutGrid size={20} strokeWidth={2} />
                            </div>
                        </div>

                        <h2 className="mp-dropzone-title">
                            Drop PDF here or <span>browse</span>
                        </h2>
                        <p className="mp-dropzone-sub">
                            Put 2, 4, 9, or 16 pages onto one printable sheet locally
                        </p>
                    </div>

                    <div className="mp-capabilities">
                        <div className="mp-cap-item">
                            <Check size={14} strokeWidth={2.2} className="mp-cap-bare-icon is-green" />
                            <div className="mp-cap-text">
                                <h3>Local Privacy</h3>
                            </div>
                        </div>
                        <div className="mp-cap-item">
                            <LayoutGrid size={14} className="mp-cap-bare-icon is-rose" />
                            <div className="mp-cap-text">
                                <h3>2×2 to 4×4 Grids</h3>
                            </div>
                        </div>
                        <div className="mp-cap-item">
                            <Crop size={14} className="mp-cap-bare-icon is-amber" />
                            <div className="mp-cap-text">
                                <h3>Margin Crop</h3>
                            </div>
                        </div>
                    </div>
                </section>
            ) : (
                <div className="micropdf-layout-grid has-files">
                    <div className="micropdf-main">
                        {/* Selected Source PDF Bar */}
                        <section className="mp-file-section">
                            <div className="mp-section-bar">
                                <div className="mp-section-title-group">
                                    <h2 className="mp-section-title">File</h2>
                                    <span className="mp-count-badge">
                                        {totalPages > 0 ? `${totalPages} pages` : 'Loading'}
                                    </span>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => fileInputRef.current?.click()}
                                    className="mp-add-pill-btn"
                                >
                                    <Plus size={13} /> Change PDF
                                </button>
                            </div>

                            <div className="mp-files-well">
                                <div className="mp-file-card">
                                    <span className="mp-file-icon">
                                        <FileText size={16} strokeWidth={2} />
                                    </span>
                                    <div className="mp-file-details">
                                        <p className="mp-file-name" title={file.name}>{file.name}</p>
                                        <p className="mp-file-meta">
                                            {formatBytesCompact(file.size)}
                                            {totalPages > 0 ? ` · ${totalPages} pages` : ''}
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={reset}
                                        className="mp-file-remove-btn"
                                        aria-label="Remove PDF"
                                        title="Clear"
                                    >
                                        <X size={14} />
                                    </button>
                                </div>
                            </div>
                        </section>

                        {/* Smooth Inline Preview Loading Banner */}
                        {loading && (
                            <div className="mp-inline-progress" role="status" aria-live="polite">
                                <div className="mp-inline-progress-top">
                                    <div className="mp-loader-head">
                                        <div className="mp-loader-emblem" aria-hidden="true">
                                            <LayoutGrid size={14} strokeWidth={2} />
                                            <span className="mp-loader-scan" />
                                        </div>
                                        <div className="mp-loader-copy">
                                            <span className="mp-loader-title">{loadingMeta.title || 'Loading PDF...'}</span>
                                            {loadingMeta.fileName && (
                                                <span className="mp-loader-file">{loadingMeta.fileName}</span>
                                            )}
                                        </div>
                                    </div>
                                    <span className="mp-inline-progress-pct">{loadProgress}%</span>
                                </div>
                                <div className="mp-inline-track">
                                    <div className="mp-inline-fill" style={{ width: `${Math.max(8, loadProgress)}%` }} />
                                </div>
                            </div>
                        )}

                        {/* Workspace 3-Mode Depth Tabs */}
                        <div className="mp-workspace-tabs-wrap">
                            <div className="mp-seg-tabs" role="tablist" aria-label="Sheet workspace views">
                                <button
                                    type="button"
                                    role="tab"
                                    aria-selected={activeTab === 'preview'}
                                    className={`mp-seg-tab ${activeTab === 'preview' ? 'active' : ''}`}
                                    onClick={() => setActiveTab('preview')}
                                >
                                    Sheets ({sheetGrids.length})
                                </button>
                                <button
                                    type="button"
                                    role="tab"
                                    aria-selected={activeTab === 'margins'}
                                    className={`mp-seg-tab ${activeTab === 'margins' ? 'active' : ''}`}
                                    onClick={() => setActiveTab('margins')}
                                >
                                    Crop Margins
                                </button>
                                <button
                                    type="button"
                                    role="tab"
                                    aria-selected={activeTab === 'pages'}
                                    className={`mp-seg-tab ${activeTab === 'pages' ? 'active' : ''}`}
                                    onClick={() => setActiveTab('pages')}
                                >
                                    Pages ({selectedPages.size}/{pages.length})
                                </button>
                            </div>
                        </div>

                        {activeTab === 'preview' && (
                            <section className="mp-preview-section">
                                <div className="mp-section-bar">
                                    <div className="mp-section-title-group">
                                        <h2 className="mp-section-title">Sheet Preview</h2>
                                        <span className="mp-count-badge">
                                            {gridConfig.rows}×{gridConfig.cols} grid · {sheetGrids.length} {sheetGrids.length === 1 ? 'sheet' : 'sheets'}
                                        </span>
                                    </div>
                                    {pages.length > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => setActiveTab('margins')}
                                            className="mp-link-pill-btn"
                                        >
                                            <Crop size={12} /> Crop margins
                                        </button>
                                    )}
                                </div>

                                <div className="mp-sheets-well">
                                    {loading && sheetGrids.length === 0 ? (
                                        <div className="mp-sheets-track">
                                            {Array.from({ length: Math.min(3, Math.ceil((pendingPageCount || 4) / (gridConfig.rows * gridConfig.cols))) }).map((_, idx) => (
                                                <div key={`sheet-skel-${idx}`} className="mp-sheet-card mp-sheet-skeleton">
                                                    <div className="mp-sheet-skel-paper" />
                                                    <div className="mp-sheet-footer">
                                                        <span className="mp-skel-label" />
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    ) : sheetGrids.length === 0 ? (
                                        <div className="mp-empty-inline">
                                            <p>No pages selected. Include pages or restore removed ones in Pages.</p>
                                            <div className="mp-empty-inline-actions">
                                                {pages.length > 0 && (
                                                    <button type="button" onClick={selectAll} className="mp-toggle-btn active">
                                                        Select All Pages
                                                    </button>
                                                )}
                                                {deletedHistory.length > 0 && (
                                                    <button type="button" onClick={handleRestoreAllDeleted} className="mp-toggle-btn">
                                                        Restore Deleted
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="mp-sheets-track">
                                            {sheetGrids.map((sheet) => (
                                                <div
                                                    key={sheet.sheetIndex}
                                                    className={`mp-sheet-card ${isSheetLandscape ? 'is-landscape' : 'is-portrait'}`}
                                                    onClick={() => setZoomSheet(sheet)}
                                                    title="Click to inspect sheet larger"
                                                >
                                                    <div
                                                        className="mp-sheet-paper"
                                                        style={{
                                                            aspectRatio: isSheetLandscape ? '1.414 / 1' : '1 / 1.414',
                                                            gridTemplateRows: `repeat(${gridConfig.rows}, minmax(0, 1fr))`,
                                                            gridTemplateColumns: `repeat(${gridConfig.cols}, minmax(0, 1fr))`,
                                                            gap: `${Math.max(2, gutter * 0.45)}px`,
                                                            padding: `${Math.max(2, gutter * 0.45)}px`
                                                        }}
                                                    >
                                                        {sheet.cells.map((cellPage, cIdx) => {
                                                            const totalCrop = Math.max(
                                                                cropPercentages.left + cropPercentages.right,
                                                                cropPercentages.top + cropPercentages.bottom
                                                            );
                                                            const scaleFactor = totalCrop >= 90 ? 10 : 1 / (1 - totalCrop / 100);
                                                            return (
                                                                <div
                                                                    key={cIdx}
                                                                    className={`mp-sheet-cell ${drawGuides ? 'with-guides' : ''}`}
                                                                >
                                                                    {cellPage ? (
                                                                        <>
                                                                            <img
                                                                                src={cellPage.thumbnail}
                                                                                alt={`Sheet ${sheet.sheetIndex} page ${cellPage.pageNumber}`}
                                                                                draggable={false}
                                                                                style={{
                                                                                    clipPath: `inset(${cropPercentages.top}% ${cropPercentages.right}% ${cropPercentages.bottom}% ${cropPercentages.left}%)`,
                                                                                    transform: `scale(${scaleFactor})`
                                                                                }}
                                                                            />
                                                                            <span className="mp-cell-badge">P{cellPage.pageNumber}</span>
                                                                        </>
                                                                    ) : (
                                                                        <span className="mp-cell-empty">—</span>
                                                                    )}
                                                                </div>
                                                            );
                                                        })}
                                                    </div>

                                                    <div className="mp-sheet-footer">
                                                        <span>Sheet {sheet.sheetIndex}</span>
                                                        <span className="mp-sheet-zoom-hint">
                                                            <ZoomIn size={11} />
                                                        </span>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </section>
                        )}

                        {activeTab === 'margins' && (
                            <section className="mp-crop-section">
                                <div className="mp-crop-card">
                                    <div className="mp-crop-header">
                                        <div>
                                            <h2 className="mp-section-title">Crop White Margins</h2>
                                            <p className="mp-crop-sub">Trim blank borders so small text prints larger on each sheet.</p>
                                        </div>
                                        <div className="mp-crop-unit-row">
                                            <button
                                                type="button"
                                                onClick={() => handleUnitChange('mm')}
                                                className={`mp-toggle-btn ${cropUnit === 'mm' ? 'active' : ''}`}
                                            >
                                                mm
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleUnitChange('cm')}
                                                className={`mp-toggle-btn ${cropUnit === 'cm' ? 'active' : ''}`}
                                            >
                                                cm
                                            </button>
                                        </div>
                                    </div>

                                    <div className="mp-crop-grid">
                                        <div className="mp-crop-preview-box">
                                            {samplePage ? (
                                                <div className="mp-crop-canvas">
                                                    <img
                                                        src={samplePage.thumbnail}
                                                        alt={`Sample page ${samplePage.pageNumber}`}
                                                        draggable={false}
                                                    />
                                                    <div
                                                        className="mp-crop-rect"
                                                        style={{
                                                            top: `${cropPercentages.top}%`,
                                                            bottom: `${cropPercentages.bottom}%`,
                                                            left: `${cropPercentages.left}%`,
                                                            right: `${cropPercentages.right}%`
                                                        }}
                                                    />
                                                </div>
                                            ) : (
                                                <div className="mp-crop-empty">Loading preview...</div>
                                            )}

                                            {pages.length > 1 && (
                                                <div className="mp-sample-pager">
                                                    <button
                                                        type="button"
                                                        onClick={() => setSamplePageIdx((prev) => Math.max(0, prev - 1))}
                                                        disabled={samplePageIdx === 0}
                                                        aria-label="Previous sample page"
                                                    >
                                                        <ChevronLeft size={13} />
                                                    </button>
                                                    <span>Page {samplePage?.pageNumber || 1} of {pages.length}</span>
                                                    <button
                                                        type="button"
                                                        onClick={() => setSamplePageIdx((prev) => Math.min(pages.length - 1, prev + 1))}
                                                        disabled={samplePageIdx >= pages.length - 1}
                                                        aria-label="Next sample page"
                                                    >
                                                        <ChevronRight size={13} />
                                                    </button>
                                                </div>
                                            )}
                                        </div>

                                        <div className="mp-crop-controls">
                                            <div className="mp-crop-presets">
                                                <button type="button" onClick={() => applyCropPreset('none')} className="mp-preset-chip">
                                                    0 margin
                                                </button>
                                                <button type="button" onClick={() => applyCropPreset('tight')} className="mp-preset-chip">
                                                    Tight crop
                                                </button>
                                                <button type="button" onClick={() => applyCropPreset('standard')} className="mp-preset-chip">
                                                    Standard
                                                </button>
                                            </div>

                                            <div className="mp-margin-inputs-grid">
                                                {[
                                                    { id: 'crop-top', label: 'Top', val: topCropVal, max: maxTopBottom, set: setTopCropVal },
                                                    { id: 'crop-bottom', label: 'Bottom', val: bottomCropVal, max: maxTopBottom, set: setBottomCropVal },
                                                    { id: 'crop-left', label: 'Left', val: leftCropVal, max: maxLeftRight, set: setLeftCropVal },
                                                    { id: 'crop-right', label: 'Right', val: rightCropVal, max: maxLeftRight, set: setRightCropVal }
                                                ].map((field) => (
                                                    <div key={field.id} className="mp-margin-field">
                                                        <label htmlFor={field.id}>{field.label}</label>
                                                        <div className="mp-margin-input-box">
                                                            <input
                                                                id={field.id}
                                                                type="number"
                                                                min="0"
                                                                max={field.max}
                                                                step={cropUnit === 'mm' ? '1' : '0.1'}
                                                                value={field.val}
                                                                onChange={(e) => field.set(Math.max(0, Math.min(field.max, parseFloat(e.target.value) || 0)))}
                                                            />
                                                            <span>{cropUnit}</span>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </section>
                        )}

                        {activeTab === 'pages' && (
                            <section className="mp-pages-section">
                                <div className="mp-section-bar">
                                    <div className="mp-section-title-group">
                                        <h2 className="mp-section-title">Pages</h2>
                                        <span className="mp-count-badge">
                                            {selectedPages.size}/{pages.length} included
                                        </span>
                                    </div>
                                    <div className="mp-toggle-group">
                                        <button
                                            type="button"
                                            onClick={selectAll}
                                            className={`mp-toggle-btn ${pages.length > 0 && selectedPages.size === pages.length ? 'active' : ''}`}
                                        >
                                            All
                                        </button>
                                        <button
                                            type="button"
                                            onClick={deselectAll}
                                            className={`mp-toggle-btn ${selectedPages.size === 0 ? 'active' : ''}`}
                                        >
                                            None
                                        </button>
                                    </div>
                                </div>

                                <div className="mp-pages-well">
                                    {pages.length === 0 ? (
                                        <div className="mp-empty-inline">
                                            <p>All source pages were removed.</p>
                                            {deletedHistory.length > 0 && (
                                                <button type="button" onClick={handleRestoreAllDeleted} className="mp-toggle-btn active">
                                                    Restore All Pages
                                                </button>
                                            )}
                                        </div>
                                    ) : (
                                        <DndContext
                                            sensors={sensors}
                                            collisionDetection={closestCenter}
                                            onDragEnd={handleDragEnd}
                                        >
                                            <SortableContext
                                                items={pages.map((p) => p.id)}
                                                strategy={horizontalListSortingStrategy}
                                            >
                                                <div className="mp-pages-track">
                                                    {pages.map((page, idx) => (
                                                        <SortableSourcePageCard
                                                            key={page.id}
                                                            page={page}
                                                            index={idx}
                                                            isSelected={selectedPages.has(page.pageNumber)}
                                                            onToggle={togglePageSelection}
                                                            onDelete={handleDeletePage}
                                                        />
                                                    ))}
                                                    {loading && pages.length < pendingPageCount && Array.from({ length: Math.min(4, pendingPageCount - pages.length) }).map((_, skelIdx) => (
                                                        <div key={`mp-skel-${skelIdx}`} className="mp-page-card mp-page-skeleton">
                                                            <div className="mp-thumb-box mp-skel-body" />
                                                            <div className="mp-card-footer">
                                                                <span className="mp-skel-label" />
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            </SortableContext>
                                        </DndContext>
                                    )}
                                </div>
                            </section>
                        )}
                    </div>

                    <aside className="micropdf-sidebar">
                        <div className="mp-summary-card">
                            <div className="mp-summary-head">
                                <h3 className="mp-summary-title">Sheet Setup</h3>
                                <span className="mp-summary-count">
                                    {targets.length} → {sheetGrids.length} {sheetGrids.length === 1 ? 'sheet' : 'sheets'}
                                </span>
                            </div>

                            <div className="mp-field-group">
                                <label className="mp-field-label">Pages per sheet</label>
                                <div className="mp-preset-pills">
                                    {GRID_PRESETS.map((preset) => (
                                        <button
                                            key={preset.id}
                                            type="button"
                                            className={`mp-preset-pill ${gridPreset === preset.id ? 'active' : ''}`}
                                            onClick={() => setGridPreset(preset.id)}
                                        >
                                            <span>{preset.sub}</span>
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {gridPreset === 'custom' && (
                                <div className="mp-custom-grid-row">
                                    <div className="mp-margin-field">
                                        <label htmlFor="mp-custom-rows">Rows</label>
                                        <div className="mp-margin-input-box">
                                            <input
                                                id="mp-custom-rows"
                                                type="number"
                                                min="1"
                                                max="8"
                                                value={customRows}
                                                onChange={(e) => setCustomRows(Math.max(1, Math.min(8, parseInt(e.target.value, 10) || 1)))}
                                            />
                                        </div>
                                    </div>
                                    <div className="mp-margin-field">
                                        <label htmlFor="mp-custom-cols">Cols</label>
                                        <div className="mp-margin-input-box">
                                            <input
                                                id="mp-custom-cols"
                                                type="number"
                                                min="1"
                                                max="8"
                                                value={customCols}
                                                onChange={(e) => setCustomCols(Math.max(1, Math.min(8, parseInt(e.target.value, 10) || 1)))}
                                            />
                                        </div>
                                    </div>
                                </div>
                            )}

                            <div className="mp-field-group">
                                <label className="mp-field-label">Orientation</label>
                                <div className="mp-option-row three">
                                    {[
                                        { val: 'auto', label: 'Auto' },
                                        { val: 'portrait', label: 'Portrait' },
                                        { val: 'landscape', label: 'Landscape' }
                                    ].map((opt) => (
                                        <button
                                            key={opt.val}
                                            type="button"
                                            className={`mp-option-pill ${orientation === opt.val ? 'active' : ''}`}
                                            onClick={() => setOrientation(opt.val)}
                                        >
                                            {opt.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="mp-field-group">
                                <label className="mp-field-label">Reading order</label>
                                <div className="mp-option-row two">
                                    {[
                                        { val: 'horizontal', label: 'Row by row' },
                                        { val: 'vertical', label: 'Col by col' }
                                    ].map((opt) => (
                                        <button
                                            key={opt.val}
                                            type="button"
                                            className={`mp-option-pill ${flowSequence === opt.val ? 'active' : ''}`}
                                            onClick={() => setFlowSequence(opt.val)}
                                        >
                                            {opt.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="mp-field-group">
                                <div className="mp-slider-head">
                                    <label className="mp-field-label" htmlFor="mp-gutter-range">Spacing</label>
                                    <span className="mp-slider-val">{gutter} pt</span>
                                </div>
                                <input
                                    id="mp-gutter-range"
                                    type="range"
                                    min="0"
                                    max="20"
                                    value={gutter}
                                    onChange={(e) => setGutter(parseInt(e.target.value, 10) || 0)}
                                    className="mp-range-slider"
                                />
                            </div>

                            <div className="mp-field-group">
                                <label className="mp-guide-toggle-row">
                                    <span>Fold &amp; cut lines</span>
                                    <input
                                        type="checkbox"
                                        checked={drawGuides}
                                        onChange={(e) => setDrawGuides(e.target.checked)}
                                    />
                                </label>
                            </div>

                            <div className="mp-field-group">
                                <label className="mp-field-label" htmlFor="mp-output-name">File name</label>
                                <div className="mp-filename-row">
                                    <input
                                        id="mp-output-name"
                                        type="text"
                                        value={outputName}
                                        onChange={(e) => setOutputName(e.target.value)}
                                        placeholder="pages_per_sheet"
                                        className="mp-filename-input"
                                    />
                                    <span className="mp-ext-badge">.pdf</span>
                                </div>
                            </div>

                            <button
                                type="button"
                                className={`mp-export-btn ${processing ? 'is-processing' : ''}`}
                                onClick={generatePrintablePdf}
                                disabled={processing || targets.length === 0}
                            >
                                {processing ? (
                                    <>
                                        <RotateCw className="spin" size={15} />
                                        <span>{exportStatusLabel || 'Creating PDF...'}</span>
                                    </>
                                ) : (
                                    <>
                                        <Download size={15} />
                                        <span>Create PDF ({sheetGrids.length} {sheetGrids.length === 1 ? 'sheet' : 'sheets'})</span>
                                    </>
                                )}
                            </button>
                        </div>
                    </aside>
                </div>
            )}

            {/* Fullscreen Sheet Zoom Modal */}
            {zoomSheet && createPortal(
                <div className="mp-zoom-backdrop" onClick={() => setZoomSheet(null)}>
                    <div className="mp-zoom-dialog" onClick={(e) => e.stopPropagation()}>
                        <div className="mp-zoom-head">
                            <span>Sheet {zoomSheet.sheetIndex} · {gridConfig.rows}×{gridConfig.cols} Grid</span>
                            <button
                                type="button"
                                className="mp-zoom-close"
                                onClick={() => setZoomSheet(null)}
                                aria-label="Close zoom preview"
                            >
                                <X size={16} />
                            </button>
                        </div>
                        <div
                            className="mp-zoom-paper"
                            style={{
                                aspectRatio: isSheetLandscape ? '1.414 / 1' : '1 / 1.414',
                                gridTemplateRows: `repeat(${gridConfig.rows}, minmax(0, 1fr))`,
                                gridTemplateColumns: `repeat(${gridConfig.cols}, minmax(0, 1fr))`,
                                gap: `${Math.max(4, gutter * 0.7)}px`,
                                padding: `${Math.max(4, gutter * 0.7)}px`
                            }}
                        >
                            {zoomSheet.cells.map((cellPage, cIdx) => {
                                const totalCrop = Math.max(
                                    cropPercentages.left + cropPercentages.right,
                                    cropPercentages.top + cropPercentages.bottom
                                );
                                const scaleFactor = totalCrop >= 90 ? 10 : 1 / (1 - totalCrop / 100);
                                return (
                                    <div key={cIdx} className={`mp-sheet-cell ${drawGuides ? 'with-guides' : ''}`}>
                                        {cellPage ? (
                                            <>
                                                <img
                                                    src={cellPage.thumbnail}
                                                    alt={`Zoomed page ${cellPage.pageNumber}`}
                                                    style={{
                                                        clipPath: `inset(${cropPercentages.top}% ${cropPercentages.right}% ${cropPercentages.bottom}% ${cropPercentages.left}%)`,
                                                        transform: `scale(${scaleFactor})`
                                                    }}
                                                />
                                                <span className="mp-cell-badge">P{cellPage.pageNumber}</span>
                                            </>
                                        ) : (
                                            <span className="mp-cell-empty">—</span>
                                        )}
                                    </div>
                                );
                            })}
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

            {!outputResult && deletedHistory.length > 0 && createPortal(
                <div className="mp-undo-dock" role="status" aria-live="polite">
                    <div className="mp-undo-dock-info">
                        <span className="mp-undo-dock-icon">
                            <RotateCcw size={13} strokeWidth={2.2} />
                        </span>
                        <span className="mp-undo-dock-text">
                            {deletedHistory.length === 1
                                ? `Removed P${deletedHistory[0].page.pageNumber}`
                                : `${deletedHistory.length} pages removed`}
                        </span>
                    </div>
                    <div className="mp-undo-dock-actions">
                        <button type="button" onClick={handleUndoDelete} className="mp-undo-dock-btn primary">
                            Undo
                        </button>
                        {deletedHistory.length > 1 && (
                            <button type="button" onClick={handleRestoreAllDeleted} className="mp-undo-dock-btn subtle">
                                Restore all
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => setDeletedHistory([])}
                            className="mp-undo-dock-close"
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
                /* Pages per Sheet - Workspace Rose Depth UI Palette */
                .micro-pdf-container {
                    min-height: 100vh;
                    min-height: 100svh;
                    display: flex;
                    flex-direction: column;
                    padding-top: 0.75rem;
                    padding-bottom: 3.5rem;
                    --mp-depth-card: 0 10px 26px -14px rgba(15, 23, 42, 0.14), 0 4px 12px -6px rgba(244, 63, 94, 0.16), inset 0 1px 0 #ffffff;
                    --mp-depth-inset-lg: inset 0 4px 10px rgba(244, 63, 94, 0.09), inset 0 -1px 0 rgba(255, 255, 255, 0.88);
                    --mp-depth-inset-sm: inset 0 2px 5px rgba(244, 63, 94, 0.08);
                }

                .mp-header {
                    position: sticky; top: 0; z-index: 40; display: flex; align-items: center; justify-content: space-between;
                    gap: 0.75rem; padding: 0.45rem 0 0.75rem; margin-bottom: 0.85rem;
                    background: linear-gradient(180deg, rgba(248, 250, 252, 0.96) 72%, rgba(248, 250, 252, 0) 100%);
                    backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
                }
                .mp-header-left { display: flex; align-items: center; gap: 0.5rem; min-width: 0; }
                .mp-bare-back-btn {
                    width: 30px; height: 30px; padding: 0; border: none; border-radius: 999px; background: transparent;
                    color: #334155; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
                    flex-shrink: 0; transition: transform 0.16s ease, color 0.16s ease;
                }
                .mp-bare-back-btn:hover { color: #f43f5e; transform: translateX(-1px); }
                .mp-header-brand { display: inline-flex; align-items: center; gap: 0.45rem; min-width: 0; }
                .mp-brand-icon { color: #f43f5e; flex-shrink: 0; }
                .mp-title { font-size: 1.05rem; font-weight: 550; color: #0f172a; margin: 0; line-height: 1.2; letter-spacing: -0.015em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .mp-header-actions { display: inline-flex; align-items: center; gap: 0.75rem; flex-shrink: 0; }
                .mp-undo-inline-btn {
                    display: inline-flex; align-items: center; gap: 0.28rem; padding: 0.26rem 0.62rem;
                    border: 1px solid rgba(244, 63, 94, 0.24); border-radius: 999px; background: rgb(255, 241, 242);
                    color: #f43f5e; font-size: 0.72rem; font-weight: 550; cursor: pointer; transition: transform 0.15s ease;
                }
                .mp-undo-inline-btn:hover { transform: translateY(-1px); }
                .mp-bare-clear-btn {
                    display: inline-flex; align-items: center; gap: 0.28rem; padding: 0.25rem 0.2rem; border: none;
                    background: transparent; color: #f43f5e; font-size: 0.78rem; font-weight: 500; cursor: pointer;
                    flex-shrink: 0; transition: opacity 0.16s ease, transform 0.16s ease;
                }
                .mp-bare-clear-btn:hover { opacity: 0.8; transform: translateY(-1px); }

                /* Empty State Dropzone */
                .mp-empty-wrap { width: 100%; max-width: 660px; margin: auto; display: flex; flex-direction: column; gap: 1rem; }
                .mp-dropzone {
                    position: relative; height: 164px; border: 1.5px dashed rgba(244, 63, 94, 0.34); border-radius: 22px;
                    background: linear-gradient(135deg, rgb(255, 241, 242) 0%, rgb(255, 228, 230) 52%, rgb(255, 237, 240) 100%);
                    display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center;
                    padding: 1.15rem 1.25rem; cursor: pointer;
                    box-shadow: var(--mp-depth-inset-lg), 0 12px 26px -16px rgba(244, 63, 94, 0.24);
                    transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.2s ease, box-shadow 0.2s ease;
                    overflow: hidden;
                }
                .mp-dropzone::before { content: ''; position: absolute; inset: 8px; border-radius: 16px; border: 1px dashed rgba(244, 63, 94, 0.16); pointer-events: none; }
                .mp-dropzone:hover, .mp-dropzone.is-dragging { transform: translateY(-2px); border-color: #f43f5e; box-shadow: var(--mp-depth-inset-lg), 0 18px 34px -14px rgba(244, 63, 94, 0.32); }
                .mp-hero-emblem { position: relative; width: 82px; height: 50px; display: flex; align-items: center; justify-content: center; margin-bottom: 0.65rem; }
                .mp-paper-card {
                    position: absolute; width: 32px; height: 38px; border-radius: 6px; background: #ffffff;
                    border: 1px solid rgba(244, 63, 94, 0.2); box-shadow: 0 6px 14px -6px rgba(15, 23, 42, 0.16);
                    padding: 4px; display: flex; align-items: center; justify-content: center;
                    transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
                }
                .mp-paper-back { transform: translate(-18px, 3px) rotate(-13deg); opacity: 0.9; }
                .mp-paper-front { transform: translate(18px, 3px) rotate(13deg); opacity: 0.94; }
                .mp-mini-grid-cells {
                    width: 100%; height: 100%; display: grid; grid-template-columns: repeat(2, 1fr); gap: 2px;
                }
                .mp-mini-grid-cells span { display: block; background: rgba(244, 63, 94, 0.16); border-radius: 2px; }
                .mp-dropzone:hover .mp-paper-back, .mp-dropzone.is-dragging .mp-paper-back { transform: translate(-22px, 0) rotate(-17deg); }
                .mp-dropzone:hover .mp-paper-front, .mp-dropzone.is-dragging .mp-paper-front { transform: translate(22px, 0) rotate(17deg); }
                .mp-dropzone-icon {
                    position: relative; z-index: 2; width: 44px; height: 44px; border-radius: 13px;
                    background: linear-gradient(135deg, #fb7185 0%, #f43f5e 100%); color: #ffffff;
                    border: 1px solid rgba(255, 255, 255, 0.35);
                    box-shadow: 0 8px 18px -6px rgba(244, 63, 94, 0.38), inset 0 1px 0 rgba(255, 255, 255, 0.32);
                    display: flex; align-items: center; justify-content: center;
                    transition: transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1);
                }
                .mp-dropzone:hover .mp-dropzone-icon, .mp-dropzone.is-dragging .mp-dropzone-icon { transform: translateY(-3px) scale(1.05); }
                .mp-dropzone-title { font-size: 1rem; font-weight: 550; color: #0f172a; margin: 0 0 0.2rem; line-height: 1.3; position: relative; z-index: 2; }
                .mp-dropzone-title span { color: #f43f5e; }
                .mp-dropzone-sub { font-size: 0.78rem; font-weight: 450; color: #475569; margin: 0; line-height: 1.4; position: relative; z-index: 2; }

                .mp-capabilities { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.5rem; width: 100%; }
                .mp-cap-item {
                    display: inline-flex; align-items: center; justify-content: center; gap: 0.38rem; padding: 0.42rem 0.55rem;
                    background: linear-gradient(180deg, #ffffff 0%, rgb(255, 245, 246) 100%);
                    border: 1px solid rgba(244, 63, 94, 0.14); border-radius: 999px;
                    box-shadow: 0 4px 10px -6px rgba(244, 63, 94, 0.14), inset 0 1px 0 #ffffff; min-width: 0;
                }
                .mp-cap-bare-icon { flex-shrink: 0; }
                .mp-cap-bare-icon.is-green { color: #10b981; }
                .mp-cap-bare-icon.is-rose { color: #f43f5e; }
                .mp-cap-bare-icon.is-amber { color: #f59e0b; }
                .mp-cap-text { min-width: 0; }
                .mp-cap-text h3 { font-size: 0.72rem; font-weight: 500; color: #334155; margin: 0; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

                /* Responsive 2-Col Grid */
                .micropdf-layout-grid { display: grid; grid-template-columns: 1fr; gap: 1.2rem; align-items: start; max-width: 100%; overflow: hidden; }
                .micropdf-main { max-width: 100%; overflow: hidden; min-width: 0; }
                .micropdf-sidebar { min-width: 0; width: 100%; }
                @media (min-width: 960px) {
                    .micropdf-layout-grid.has-files { grid-template-columns: minmax(0, 1fr) 300px; }
                }

                /* Section Bars & File Card */
                .mp-section-bar { display: flex; align-items: center; justify-content: space-between; gap: 0.65rem; margin-bottom: 0.6rem; }
                .mp-section-title-group { display: flex; align-items: center; gap: 0.45rem; min-width: 0; }
                .mp-section-title { margin: 0; font-size: 0.86rem; font-weight: 550; color: #0f172a; }
                .mp-count-badge { font-size: 0.68rem; font-weight: 550; color: #f43f5e; background: rgba(244, 63, 94, 0.1); padding: 0.15rem 0.52rem; border-radius: 999px; white-space: nowrap; }
                .mp-add-pill-btn {
                    display: inline-flex; align-items: center; gap: 0.3rem; padding: 0.35rem 0.78rem; border-radius: 999px;
                    border: 1px solid rgba(244, 63, 94, 0.22);
                    background: linear-gradient(135deg, rgba(244, 63, 94, 0.09) 0%, rgba(244, 63, 94, 0.16) 100%);
                    color: #f43f5e; font-size: 0.72rem; font-weight: 550; cursor: pointer;
                    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.72), 0 2px 6px rgba(244, 63, 94, 0.08);
                    transition: transform 0.15s ease, box-shadow 0.15s ease;
                }
                .mp-add-pill-btn:hover { transform: translateY(-1px); box-shadow: 0 4px 10px rgba(244, 63, 94, 0.16); }
                .mp-link-pill-btn {
                    display: inline-flex; align-items: center; gap: 0.28rem; padding: 0.28rem 0.65rem; border-radius: 999px;
                    border: 1px solid rgba(244, 63, 94, 0.2); background: #ffffff; color: #f43f5e; font-size: 0.7rem; font-weight: 550;
                    cursor: pointer; transition: transform 0.15s ease;
                }
                .mp-link-pill-btn:hover { transform: translateY(-1px); border-color: rgba(244, 63, 94, 0.38); }

                .mp-files-well {
                    background: linear-gradient(135deg, rgb(255, 241, 242) 0%, rgb(255, 228, 230) 52%, rgb(255, 237, 240) 100%);
                    border: 1.5px solid rgba(244, 63, 94, 0.16); border-radius: 18px; padding: 0.62rem; box-shadow: var(--mp-depth-inset-lg);
                }
                .mp-file-card {
                    display: flex; align-items: center; gap: 0.65rem; padding: 0.56rem 0.72rem; background: #ffffff;
                    border: 1px solid rgba(15, 23, 42, 0.08); border-left: 3px solid #f43f5e; border-radius: 0;
                    box-shadow: 0 6px 14px -8px rgba(15, 23, 42, 0.12), inset 0 1px 0 #ffffff;
                }
                .mp-file-icon { color: #f43f5e; display: flex; align-items: center; flex-shrink: 0; }
                .mp-file-details { flex: 1; min-width: 0; }
                .mp-file-name { font-size: 0.78rem; font-weight: 550; color: #0f172a; margin: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .mp-file-meta { font-size: 0.66rem; font-weight: 450; color: #64748b; margin: 0.08rem 0 0; }
                .mp-file-remove-btn {
                    width: 24px; height: 24px; border-radius: 999px; border: none; background: transparent;
                    color: #94a3b8; display: flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0;
                }
                .mp-file-remove-btn:hover { color: #f43f5e; background: rgba(244, 63, 94, 0.1); }

                /* Scanning Banner */
                .mp-inline-progress {
                    background: linear-gradient(135deg, #ffffff 0%, rgb(255, 245, 246) 55%, rgb(255, 234, 237) 100%);
                    border: 1px solid rgba(244, 63, 94, 0.18); border-radius: 16px; padding: 0.72rem 0.92rem; margin-top: 0.85rem;
                    box-shadow: 0 10px 22px -12px rgba(244, 63, 94, 0.2), inset 0 1px 0 #ffffff;
                    animation: mpPageEnter 0.24s cubic-bezier(0.22, 1, 0.36, 1);
                }
                .mp-inline-progress-top { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; margin-bottom: 0.55rem; }
                .mp-loader-head { display: flex; align-items: center; gap: 0.62rem; min-width: 0; flex: 1; }
                .mp-loader-emblem {
                    position: relative; width: 30px; height: 30px; border-radius: 9px;
                    background: rgba(244, 63, 94, 0.1); border: 1px solid rgba(244, 63, 94, 0.18);
                    color: #f43f5e; display: flex; align-items: center; justify-content: center; flex-shrink: 0;
                    overflow: hidden; animation: mpPulseRing 1.9s ease-in-out infinite;
                }
                .mp-loader-scan {
                    position: absolute; left: 2px; right: 2px; height: 2px; border-radius: 999px;
                    background: linear-gradient(90deg, transparent 0%, #f43f5e 50%, transparent 100%);
                    box-shadow: 0 0 6px rgba(244, 63, 94, 0.55); animation: mpScanBeam 1.25s ease-in-out infinite;
                }
                .mp-loader-copy { display: flex; flex-direction: column; min-width: 0; gap: 0.06rem; }
                .mp-loader-title { font-size: 0.76rem; font-weight: 550; color: #0f172a; line-height: 1.25; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .mp-loader-file { font-size: 0.67rem; font-weight: 450; color: #64748b; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .mp-inline-progress-pct {
                    font-size: 0.72rem; font-weight: 600; font-variant-numeric: tabular-nums; color: #f43f5e;
                    background: rgba(255, 255, 255, 0.9); border: 1px solid rgba(244, 63, 94, 0.16);
                    padding: 0.18rem 0.52rem; border-radius: 999px; box-shadow: inset 0 1px 0 #ffffff; flex-shrink: 0;
                }
                .mp-inline-track { width: 100%; height: 7px; border-radius: 999px; background: rgba(244, 63, 94, 0.12); box-shadow: inset 0 1px 2px rgba(244, 63, 94, 0.12); overflow: hidden; position: relative; }
                .mp-inline-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, #fda4af 0%, #fb7185 45%, #f43f5e 100%); transition: width 0.24s cubic-bezier(0.22, 1, 0.36, 1); position: relative; overflow: hidden; }
                .mp-inline-fill::after { content: ''; position: absolute; inset: 0; background: linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.65) 50%, transparent 100%); transform: translateX(-100%); animation: mpProgressFlow 1.2s ease-in-out infinite; }
                @keyframes mpScanBeam { 0%, 100% { top: 4px; opacity: 0.35; } 50% { top: calc(100% - 6px); opacity: 1; } }
                @keyframes mpPulseRing { 0%, 100% { box-shadow: 0 0 0 0 rgba(244, 63, 94, 0.22); } 50% { box-shadow: 0 0 0 5px rgba(244, 63, 94, 0); } }
                @keyframes mpProgressFlow { 0% { transform: translateX(-100%); } 100% { transform: translateX(180%); } }
                @keyframes mpPageEnter { 0% { opacity: 0; transform: translateY(10px) scale(0.96); } 100% { opacity: 1; transform: translateY(0) scale(1); } }
                @keyframes mpShimmerSlide { 0% { background-position: -200% 0; } 100% { background-position: 200% 0; } }

                /* Segmented Workspace View Tabs */
                .mp-workspace-tabs-wrap { margin-top: 1.05rem; margin-bottom: 0.85rem; }
                .mp-seg-tabs {
                    display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.35rem; padding: 0.32rem;
                    border-radius: 15px; background: linear-gradient(135deg, rgb(255, 241, 242) 0%, rgb(255, 228, 230) 100%);
                    border: 1px solid rgba(244, 63, 94, 0.14); box-shadow: var(--mp-depth-inset-sm);
                }
                .mp-seg-tab {
                    border: none; border-radius: 11px; padding: 0.48rem 0.5rem; background: transparent; color: #475569;
                    font-size: 0.74rem; font-weight: 550; cursor: pointer; transition: all 0.18s ease;
                    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
                }
                .mp-seg-tab.active {
                    background: #ffffff; color: #f43f5e;
                    box-shadow: 0 4px 10px -4px rgba(244, 63, 94, 0.24), inset 0 1px 0 #ffffff;
                }

                /* Horizontal Single-Row Sheet Preview Well */
                .mp-sheets-well, .mp-pages-well {
                    background: linear-gradient(135deg, rgb(255, 241, 242) 0%, rgb(255, 228, 230) 52%, rgb(255, 237, 240) 100%);
                    border: 1.5px solid rgba(244, 63, 94, 0.16); border-radius: 18px; padding: 0.85rem;
                    box-shadow: var(--mp-depth-inset-lg); overflow-x: auto; overflow-y: hidden;
                    -webkit-overflow-scrolling: touch; scroll-snap-type: x proximity;
                    scrollbar-width: thin; scrollbar-color: rgba(244, 63, 94, 0.25) transparent;
                }
                .mp-sheets-well::-webkit-scrollbar, .mp-pages-well::-webkit-scrollbar { height: 6px; }
                .mp-sheets-well::-webkit-scrollbar-track, .mp-pages-well::-webkit-scrollbar-track { background: rgba(255, 255, 255, 0.55); border-radius: 999px; }
                .mp-sheets-well::-webkit-scrollbar-thumb, .mp-pages-well::-webkit-scrollbar-thumb { background: rgba(244, 63, 94, 0.25); border-radius: 999px; }

                .mp-sheets-track, .mp-pages-track {
                    display: flex; flex-direction: row; flex-wrap: nowrap; gap: 0.8rem;
                    width: max-content; min-width: 100%; align-items: stretch; touch-action: pan-x;
                }

                .mp-sheet-card {
                    flex: 0 0 198px; width: 198px; scroll-snap-align: start; background: #ffffff;
                    border: 1px solid rgba(15, 23, 42, 0.09); border-radius: 0; padding: 0.45rem;
                    display: flex; flex-direction: column; gap: 0.4rem; cursor: pointer;
                    box-shadow: 0 8px 18px -10px rgba(15, 23, 42, 0.16), inset 0 1px 0 #ffffff;
                    transition: transform 0.18s ease, box-shadow 0.18s ease;
                    animation: mpPageEnter 0.26s cubic-bezier(0.22, 1, 0.36, 1);
                }
                .mp-sheet-card.is-landscape { flex: 0 0 245px; width: 245px; }
                .mp-sheet-card:hover { transform: translateY(-2px); box-shadow: 0 12px 24px -10px rgba(244, 63, 94, 0.22); }
                .mp-sheet-paper {
                    width: 100%; background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.1); border-radius: 0;
                    display: grid; box-sizing: border-box; overflow: hidden;
                }
                .mp-sheet-cell {
                    width: 100%; height: 100%; background: #f8fafc; position: relative; overflow: hidden;
                    display: flex; align-items: center; justify-content: center; box-sizing: border-box;
                    border: 1px solid rgba(15, 23, 42, 0.06);
                }
                .mp-sheet-cell.with-guides { border: 1px dashed rgba(244, 63, 94, 0.34); }
                .mp-sheet-cell img { max-width: 100%; max-height: 100%; object-fit: contain; display: block; transition: transform 0.15s ease; }
                .mp-cell-badge {
                    position: absolute; bottom: 2px; right: 2px; background: rgba(15, 23, 42, 0.8); color: #ffffff;
                    font-size: 0.56rem; font-weight: 550; padding: 1px 4px; border-radius: 3px; line-height: 1.2;
                }
                .mp-cell-empty { font-size: 0.65rem; color: #cbd5e1; }
                .mp-sheet-footer { display: flex; align-items: center; justify-content: space-between; font-size: 0.68rem; font-weight: 550; color: #475569; padding-top: 0.1rem; }
                .mp-sheet-zoom-hint { color: #f43f5e; display: inline-flex; align-items: center; }
                .mp-sheet-skel-paper { width: 100%; aspect-ratio: 1 / 1.414; background: linear-gradient(90deg, #f8fafc 25%, #fff1f2 50%, #f8fafc 75%); background-size: 200% 100%; animation: mpShimmerSlide 1.35s infinite linear; }

                /* Crop Margins Panel */
                .mp-crop-card {
                    background: linear-gradient(180deg, #ffffff 0%, rgb(255, 248, 249) 100%);
                    border: 1px solid rgba(244, 63, 94, 0.16); border-radius: 18px; padding: 1rem;
                    box-shadow: var(--mp-depth-card);
                }
                .mp-crop-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 0.75rem; margin-bottom: 0.9rem; }
                .mp-crop-sub { margin: 0.18rem 0 0; font-size: 0.72rem; font-weight: 450; color: #64748b; }
                .mp-crop-unit-row { display: inline-flex; gap: 0.25rem; flex-shrink: 0; }
                .mp-crop-grid { display: grid; grid-template-columns: 1fr; gap: 1rem; align-items: center; }
                @media (min-width: 600px) {
                    .mp-crop-grid { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
                }
                .mp-crop-preview-box {
                    display: flex; flex-direction: column; align-items: center; gap: 0.55rem;
                    background: rgb(255, 241, 242); border: 1px solid rgba(244, 63, 94, 0.14);
                    border-radius: 14px; padding: 0.75rem; box-shadow: var(--mp-depth-inset-sm);
                }
                .mp-crop-canvas { position: relative; max-height: 215px; display: inline-flex; background: #ffffff; box-shadow: 0 6px 14px rgba(15, 23, 42, 0.12); overflow: hidden; }
                .mp-crop-canvas img { max-height: 215px; max-width: 100%; width: auto; height: auto; display: block; object-fit: contain; }
                .mp-crop-rect {
                    position: absolute; border: 2px dashed #f43f5e; box-shadow: 0 0 0 9999px rgba(15, 23, 42, 0.22);
                    pointer-events: none; transition: all 0.14s ease-out;
                }
                .mp-sample-pager { display: inline-flex; align-items: center; gap: 0.55rem; font-size: 0.7rem; font-weight: 500; color: #475569; }
                .mp-sample-pager button {
                    width: 24px; height: 24px; border-radius: 999px; border: 1px solid rgba(244, 63, 94, 0.2);
                    background: #ffffff; color: #f43f5e; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
                }
                .mp-sample-pager button:disabled { opacity: 0.4; cursor: not-allowed; }
                .mp-crop-controls { display: flex; flex-direction: column; gap: 0.85rem; }
                .mp-crop-presets { display: flex; flex-wrap: wrap; gap: 0.4rem; }
                .mp-preset-chip {
                    background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.1); border-radius: 999px;
                    padding: 0.3rem 0.68rem; font-size: 0.7rem; font-weight: 500; color: #475569; cursor: pointer; transition: all 0.15s ease;
                }
                .mp-preset-chip:hover { border-color: rgba(244, 63, 94, 0.35); color: #f43f5e; }
                .mp-margin-inputs-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.65rem; }
                .mp-margin-field label { display: block; font-size: 0.68rem; font-weight: 500; color: #475569; margin-bottom: 0.25rem; }
                .mp-margin-input-box {
                    display: flex; align-items: center; gap: 0.3rem; background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.12);
                    border-radius: 10px; padding: 0.38rem 0.55rem;
                }
                .mp-margin-input-box:focus-within { border-color: #f43f5e; box-shadow: 0 0 0 3px rgba(244, 63, 94, 0.12); }
                .mp-margin-input-box input { border: none; outline: none; width: 100%; min-width: 0; font-size: 0.78rem; font-weight: 550; color: #0f172a; background: transparent; }
                .mp-margin-input-box span { font-size: 0.68rem; font-weight: 500; color: #94a3b8; flex-shrink: 0; }

                /* Source Pages Horizontal DnD Strip */
                .mp-toggle-group { display: flex; gap: 0.32rem; flex-shrink: 0; }
                .mp-toggle-btn {
                    background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.1); padding: 0.28rem 0.65rem;
                    font-size: 0.7rem; font-weight: 500; color: #475569; cursor: pointer; border-radius: 999px; transition: all 0.16s ease;
                }
                .mp-toggle-btn:hover { border-color: rgba(244, 63, 94, 0.32); color: #f43f5e; }
                .mp-toggle-btn.active { background: linear-gradient(135deg, #fb7185 0%, #f43f5e 100%); color: #ffffff; border-color: transparent; font-weight: 550; }

                .mp-page-card {
                    flex: 0 0 126px; width: 126px; scroll-snap-align: start; background: #ffffff;
                    border: 1px solid rgba(15, 23, 42, 0.09); border-radius: 0;
                    display: flex; flex-direction: column; position: relative;
                    box-shadow: 0 6px 16px -8px rgba(15, 23, 42, 0.12), inset 0 1px 0 #ffffff;
                    overflow: hidden; cursor: pointer;
                    animation: mpPageEnter 0.26s cubic-bezier(0.22, 1, 0.36, 1);
                }
                .mp-page-card.is-selected { border-color: rgba(244, 63, 94, 0.45); box-shadow: 0 8px 18px -8px rgba(244, 63, 94, 0.22), inset 0 1px 0 #ffffff; }
                .mp-page-card.is-dragging { opacity: 0.92; box-shadow: 0 16px 32px rgba(244, 63, 94, 0.26); }

                .mp-page-check {
                    position: absolute; top: 6px; right: 6px; z-index: 20; width: 19px; height: 19px; border-radius: 6px;
                    border: 1.5px solid #cbd5e1; background: rgba(255, 255, 255, 0.96);
                    box-shadow: 0 2px 6px rgba(15, 23, 42, 0.16);
                    display: flex; align-items: center; justify-content: center; color: #ffffff;
                    cursor: pointer; padding: 0; transition: all 0.16s ease;
                }
                .mp-page-check.checked { background: linear-gradient(135deg, #fb7185 0%, #f43f5e 100%); border-color: transparent; box-shadow: 0 3px 8px rgba(244, 63, 94, 0.36); }

                .mp-thumb-box {
                    flex: 1; display: flex; align-items: center; justify-content: center;
                    background: #f8fafc; padding: 0.2rem; aspect-ratio: 1 / 1.18;
                    position: relative; overflow: hidden; cursor: grab; touch-action: none;
                }
                .mp-thumb-box img { max-width: 100%; max-height: 100%; box-shadow: 0 3px 10px rgba(15, 23, 42, 0.08); display: block; }
                .mp-glass-blur {
                    position: absolute; inset: 0; z-index: 8; pointer-events: none;
                    background: rgba(255, 255, 255, 0.48); backdrop-filter: blur(4px) saturate(115%);
                    -webkit-backdrop-filter: blur(4px) saturate(115%);
                    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.55); transition: opacity 0.18s ease;
                }
                .mp-card-footer {
                    padding: 0.3rem 0.42rem; background: #ffffff; border-top: 1px solid rgba(15, 23, 42, 0.06);
                    display: flex; align-items: center; justify-content: space-between; gap: 0.25rem;
                }
                .mp-footer-left { display: inline-flex; align-items: center; gap: 0.18rem; cursor: grab; touch-action: none; }
                .mp-drag-grip { color: #cbd5e1; }
                .mp-page-num { color: #475569; font-weight: 600; font-size: 0.66rem; white-space: nowrap; }
                .mp-card-delete-btn {
                    width: 22px; height: 22px; padding: 0; border-radius: 6px; border: 1px solid transparent;
                    background: transparent; color: #94a3b8; display: inline-flex; align-items: center; justify-content: center;
                    cursor: pointer; transition: all 0.15s ease;
                }
                .mp-card-delete-btn:hover { background: rgba(244, 63, 94, 0.1); color: #f43f5e; }
                .mp-skel-body { background: linear-gradient(90deg, #f8fafc 25%, #fff1f2 50%, #f8fafc 75%); background-size: 200% 100%; animation: mpShimmerSlide 1.35s infinite linear; }
                .mp-skel-label { width: 38px; height: 9px; border-radius: 999px; background: #e2e8f0; }

                .mp-empty-inline { width: 100%; padding: 1.5rem 1rem; text-align: center; display: flex; flex-direction: column; align-items: center; gap: 0.7rem; }
                .mp-empty-inline p { margin: 0; font-size: 0.76rem; color: #475569; font-weight: 500; }
                .mp-empty-inline-actions { display: flex; gap: 0.5rem; flex-wrap: wrap; justify-content: center; }

                /* Sidebar Summary & Export Card */
                .mp-summary-card {
                    background: linear-gradient(180deg, #ffffff 0%, rgb(255, 248, 249) 100%);
                    border: 1px solid rgba(244, 63, 94, 0.16); border-radius: 20px; padding: 1.1rem;
                    box-shadow: var(--mp-depth-card); position: sticky; top: 3.4rem; width: 100%; box-sizing: border-box;
                }
                .mp-summary-head { display: flex; align-items: baseline; justify-content: space-between; gap: 0.5rem; margin-bottom: 0.85rem; }
                .mp-summary-title { font-size: 0.92rem; font-weight: 550; margin: 0; color: #0f172a; }
                .mp-summary-count { font-size: 0.7rem; font-weight: 500; color: #64748b; }

                .mp-field-group { margin-bottom: 0.85rem; }
                .mp-field-label { display: block; font-size: 0.7rem; font-weight: 500; color: #475569; margin-bottom: 0.35rem; }

                .mp-preset-pills { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 0.3rem; }
                .mp-preset-pill {
                    background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.1); border-radius: 10px;
                    padding: 0.42rem 0.2rem; font-size: 0.68rem; font-weight: 500; color: #475569; cursor: pointer;
                    transition: all 0.16s ease; text-align: center;
                }
                .mp-preset-pill:hover { border-color: rgba(244, 63, 94, 0.32); color: #f43f5e; }
                .mp-preset-pill.active {
                    background: linear-gradient(135deg, #fb7185 0%, #f43f5e 100%); color: #ffffff; border-color: transparent; font-weight: 550;
                }

                .mp-custom-grid-row { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.5rem; margin-bottom: 0.85rem; }

                .mp-option-row { display: grid; gap: 0.35rem; }
                .mp-option-row.two { grid-template-columns: repeat(2, minmax(0, 1fr)); }
                .mp-option-row.three { grid-template-columns: repeat(3, minmax(0, 1fr)); }
                .mp-option-pill {
                    background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.1); border-radius: 11px;
                    padding: 0.42rem 0.3rem; font-size: 0.7rem; font-weight: 500; color: #475569; cursor: pointer; transition: all 0.16s ease;
                }
                .mp-option-pill:hover { border-color: rgba(244, 63, 94, 0.32); color: #f43f5e; }
                .mp-option-pill.active {
                    background: linear-gradient(135deg, #fb7185 0%, #f43f5e 100%); color: #ffffff; border-color: transparent; font-weight: 550;
                }

                .mp-slider-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.25rem; }
                .mp-slider-head .mp-field-label { margin-bottom: 0; }
                .mp-slider-val { font-size: 0.68rem; font-weight: 600; color: #f43f5e; }
                .mp-range-slider { width: 100%; accent-color: #f43f5e; cursor: pointer; }

                .mp-guide-toggle-row {
                    display: flex; align-items: center; justify-content: space-between; gap: 0.5rem;
                    background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.08); border-radius: 11px;
                    padding: 0.46rem 0.68rem; font-size: 0.73rem; font-weight: 500; color: #334155; cursor: pointer;
                }
                .mp-guide-toggle-row input { accent-color: #f43f5e; width: 15px; height: 15px; cursor: pointer; }

                .mp-filename-row { display: flex; align-items: center; gap: 0.4rem; }
                .mp-filename-input {
                    flex: 1; min-width: 0; padding: 0.5rem 0.68rem; font-size: 0.78rem; font-weight: 500;
                    border: 1px solid rgba(15, 23, 42, 0.12); border-radius: 11px; outline: none; color: #0f172a;
                    background: #ffffff; box-sizing: border-box; transition: border-color 0.16s ease, box-shadow 0.16s ease;
                }
                .mp-filename-input:focus { border-color: #f43f5e; box-shadow: 0 0 0 3px rgba(244, 63, 94, 0.12); }
                .mp-ext-badge { font-size: 0.68rem; font-weight: 550; color: #f43f5e; background: rgba(244, 63, 94, 0.1); padding: 0.4rem 0.55rem; border-radius: 10px; flex-shrink: 0; }

                .mp-export-btn {
                    width: 100%; border: none; padding: 0.74rem 1rem; font-weight: 550;
                    display: flex; align-items: center; justify-content: center; gap: 7px;
                    cursor: pointer; transition: all 0.2s ease; font-size: 0.82rem; border-radius: 999px; color: #ffffff;
                    background: linear-gradient(135deg, #fb7185 0%, #f43f5e 100%);
                    box-shadow: 0 8px 18px -6px rgba(244, 63, 94, 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.32);
                }
                .mp-export-btn:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 10px 22px -6px rgba(244, 63, 94, 0.44), inset 0 1px 0 rgba(255, 255, 255, 0.32); }
                .mp-export-btn:disabled { opacity: 0.45; cursor: not-allowed; background: #cbd5e1 !important; box-shadow: none !important; color: #64748b !important; }
                .mp-export-btn.is-processing { opacity: 0.96 !important; background: linear-gradient(135deg, #fb7185 0%, #f43f5e 100%) !important; color: #ffffff !important; position: relative; overflow: hidden; cursor: wait; }
                .mp-export-btn.is-processing::after { content: ''; position: absolute; inset: 0; background: linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.36) 50%, transparent 100%); transform: translateX(-100%); animation: mpProgressFlow 1.1s ease-in-out infinite; }

                /* Light Sheet Zoom Dialog */
                .mp-zoom-backdrop {
                    position: fixed; inset: 0; z-index: 9999; background: rgba(15, 23, 42, 0.45);
                    backdrop-filter: blur(6px); display: flex; align-items: center; justify-content: center; padding: 1rem;
                }
                .mp-zoom-dialog {
                    width: min(92vw, 560px); max-height: 90vh; background: #ffffff; border-radius: 20px; padding: 1rem;
                    box-shadow: 0 24px 60px rgba(15, 23, 42, 0.25); display: flex; flex-direction: column; gap: 0.75rem;
                }
                .mp-zoom-head { display: flex; align-items: center; justify-content: space-between; font-size: 0.82rem; font-weight: 550; color: #0f172a; }
                .mp-zoom-close {
                    width: 28px; height: 28px; border-radius: 999px; border: 1px solid rgba(15, 23, 42, 0.1);
                    background: #f8fafc; color: #475569; display: flex; align-items: center; justify-content: center; cursor: pointer;
                }
                .mp-zoom-paper {
                    width: 100%; max-height: 75vh; margin: 0 auto; background: #ffffff;
                    border: 1px solid rgba(15, 23, 42, 0.14); display: grid; box-sizing: border-box; overflow: hidden;
                }

                /* Floating Undo Dock */
                .mp-undo-dock {
                    position: fixed; bottom: 5.2rem; left: 50%; transform: translateX(-50%); z-index: 9990;
                    display: flex; align-items: center; justify-content: space-between; gap: 0.75rem;
                    background: rgba(255, 255, 255, 0.96); backdrop-filter: blur(14px);
                    border: 1px solid rgba(244, 63, 94, 0.24); border-radius: 16px;
                    padding: 0.55rem 0.72rem; box-shadow: 0 14px 32px -10px rgba(15, 23, 42, 0.2), 0 4px 12px -4px rgba(244, 63, 94, 0.18);
                    max-width: min(92vw, 440px); animation: mpPageEnter 0.2s ease;
                }
                .mp-undo-dock-info { display: flex; align-items: center; gap: 0.5rem; min-width: 0; }
                .mp-undo-dock-icon { width: 26px; height: 26px; border-radius: 8px; background: rgb(255, 241, 242); color: #f43f5e; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
                .mp-undo-dock-text { font-size: 0.76rem; font-weight: 500; color: #0f172a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .mp-undo-dock-actions { display: flex; align-items: center; gap: 0.35rem; flex-shrink: 0; }
                .mp-undo-dock-btn { border: none; border-radius: 999px; padding: 0.32rem 0.68rem; font-size: 0.72rem; font-weight: 550; cursor: pointer; }
                .mp-undo-dock-btn.primary { background: linear-gradient(135deg, #fb7185 0%, #f43f5e 100%); color: #ffffff; }
                .mp-undo-dock-btn.subtle { background: #f1f5f9; color: #334155; }
                .mp-undo-dock-close { background: transparent; border: none; color: #94a3b8; cursor: pointer; padding: 0.2rem; display: flex; align-items: center; }

                /* Post-Download Completion View & Other Tools */
                .mp-complete-wrap { width: 100%; max-width: 720px; margin: 0.75rem auto 0; display: flex; flex-direction: column; gap: 1.5rem; animation: mpPageEnter 0.28s cubic-bezier(0.22, 1, 0.36, 1); }
                .mp-complete-card {
                    background: linear-gradient(180deg, #ffffff 0%, rgb(255, 248, 249) 100%);
                    border: 1px solid rgba(244, 63, 94, 0.16); border-radius: 22px; padding: 1.35rem;
                    box-shadow: var(--mp-depth-card); display: flex; flex-direction: column; gap: 1rem;
                }
                .mp-complete-top { display: flex; flex-direction: column; align-items: flex-start; gap: 0.45rem; }
                .mp-complete-badge { display: inline-flex; align-items: center; gap: 0.35rem; padding: 0.28rem 0.72rem; border-radius: 999px; background: #ecfdf5; border: 1px solid rgba(16, 185, 129, 0.22); color: #059669; font-size: 0.72rem; font-weight: 550; }
                .mp-complete-heading { margin: 0; font-size: 1.12rem; font-weight: 600; color: #0f172a; letter-spacing: -0.015em; }
                .mp-final-file-well {
                    background: linear-gradient(135deg, rgb(255, 241, 242) 0%, rgb(255, 228, 230) 52%, rgb(255, 237, 240) 100%);
                    border: 1px solid rgba(244, 63, 94, 0.16); border-radius: 16px; padding: 0.85rem; box-shadow: var(--mp-depth-inset-lg);
                }
                .mp-final-file-row { background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.08); border-radius: 0; padding: 0.7rem 0.85rem; display: flex; align-items: center; gap: 0.85rem; box-shadow: 0 6px 14px -8px rgba(15, 23, 42, 0.12); }
                .mp-final-thumb { width: 44px; height: 58px; border: 1px solid rgba(15, 23, 42, 0.1); border-radius: 0; background: #f8fafc; display: flex; align-items: center; justify-content: center; overflow: hidden; flex-shrink: 0; }
                .mp-final-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
                .mp-final-meta-col { min-width: 0; flex: 1; }
                .mp-final-filename { margin: 0 0 0.22rem; font-size: 0.92rem; font-weight: 600; color: #0f172a; word-break: break-word; }
                .mp-final-specs { margin: 0; font-size: 0.74rem; font-weight: 450; color: #64748b; }
                .mp-complete-actions { display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap; }
                .mp-download-again-btn { flex: 1; min-width: 170px; }
                .mp-secondary-pill-btn {
                    display: inline-flex; align-items: center; justify-content: center; gap: 0.32rem; padding: 0.72rem 1.05rem;
                    border-radius: 999px; border: 1px solid rgba(15, 23, 42, 0.12); background: #ffffff; color: #334155;
                    font-size: 0.8rem; font-weight: 550; cursor: pointer; transition: all 0.18s ease;
                }
                .mp-secondary-pill-btn:hover { border-color: rgba(244, 63, 94, 0.35); color: #f43f5e; }

                .mp-other-tools-section { display: flex; flex-direction: column; gap: 0.72rem; }
                .mp-other-tools-header { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
                .mp-other-tools-header h3 { margin: 0; font-size: 0.9rem; font-weight: 550; color: #0f172a; }
                .mp-all-tools-link { display: inline-flex; align-items: center; gap: 0.28rem; border: none; background: transparent; color: #f43f5e; font-size: 0.76rem; font-weight: 550; cursor: pointer; padding: 0.2rem 0.1rem; }
                .mp-other-tools-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(195px, 1fr)); gap: 0.65rem; }
                .mp-other-tool-card {
                    display: flex; align-items: center; gap: 0.65rem; padding: 0.72rem 0.85rem; background: #ffffff;
                    border: 1px solid rgba(15, 23, 42, 0.08); border-radius: 16px;
                    box-shadow: 0 6px 16px -10px rgba(15, 23, 42, 0.12), inset 0 1px 0 #ffffff; cursor: pointer; text-align: left;
                    transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
                }
                .mp-other-tool-card:hover { transform: translateY(-2px); border-color: rgba(244, 63, 94, 0.3); box-shadow: 0 10px 22px -10px rgba(244, 63, 94, 0.22); }
                .mp-other-tool-icon { width: 34px; height: 34px; border-radius: 10px; background: rgba(244, 63, 94, 0.1); color: #f43f5e; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
                .mp-other-tool-text { display: flex; flex-direction: column; min-width: 0; flex: 1; }
                .mp-other-tool-text strong { font-size: 0.78rem; font-weight: 550; color: #0f172a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .mp-other-tool-text span { font-size: 0.67rem; font-weight: 450; color: #64748b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .mp-other-tool-arrow { color: #94a3b8; flex-shrink: 0; }

                .error-toast { position: fixed; bottom: 2rem; left: 50%; transform: translateX(-50%); background: #ffffff; padding: 0.85rem 1.35rem; border-radius: 14px; box-shadow: 0 20px 40px rgba(15, 23, 42, 0.14); display: flex; align-items: center; gap: 10px; z-index: 10000; border: 1px solid #fee2e2; font-size: 0.82rem; }
                .success-toast { position: fixed; bottom: 2rem; left: 50%; transform: translateX(-50%); color: #ffffff; padding: 0.78rem 1.35rem; border-radius: 999px; display: flex; align-items: center; gap: 10px; z-index: 10000; font-size: 0.82rem; font-weight: 550; box-shadow: 0 20px 40px rgba(15, 23, 42, 0.2); background: #0f172a; }
                .toast-close-btn { background: none; border: none; color: #94a3b8; cursor: pointer; }
                .spin { animation: spin 1s linear infinite; }
                @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }

                @media (max-width: 768px) {
                    .micro-pdf-container { padding-top: 0 !important; padding-bottom: 5.5rem !important; }
                    .mp-header { margin: 0 -0.75rem 0.85rem; padding: calc(env(safe-area-inset-top, 0px) + 0.65rem) 0.75rem 0.65rem; }
                    .mp-title { font-size: 0.94rem; }
                    .mp-dropzone { height: 148px; }
                    .mp-cap-item { padding: 0.38rem 0.42rem; gap: 0.3rem; }
                    .mp-cap-text h3 { font-size: 0.66rem; }
                    .mp-files-well, .mp-sheets-well, .mp-pages-well { padding: 0.62rem; border-radius: 16px; }
                    .mp-sheet-card { flex: 0 0 174px; width: 174px; }
                    .mp-sheet-card.is-landscape { flex: 0 0 212px; width: 212px; }
                    .mp-page-card { flex: 0 0 116px; width: 116px; border-radius: 0; }
                    .mp-summary-card { position: static; margin-top: 0.25rem; padding: 1rem; }
                    .mp-complete-card { padding: 1rem; border-radius: 18px; }
                    .mp-other-tools-grid { grid-template-columns: 1fr; }
                }
            `}</style>
        </main>
    );
};

export default MicroPdf;
