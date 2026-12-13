import SEO from '../../components/SEO';
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { createPortal } from 'react-dom';
import {
    ChevronLeft, ChevronRight, ChevronDown, X, Upload, Type, Image as ImageIcon, FileText,
    Check, AlertCircle, RotateCw, Hash, Download, Plus, Sparkles
} from 'lucide-react';
import JSZip from 'jszip';
import { PDFDocument, StandardFonts, rgb, degrees } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import { consumeHandoffFiles } from '../../services/toolHandoffStore';
import ToolChainActions from '../../components/ToolChainActions';

// Set up PDF.js worker
pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://unpkg.com/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';

const SmoothSelect = ({ value, onChange, options, ariaLabel }) => {
    const [open, setOpen] = useState(false);
    const containerRef = useRef(null);

    useEffect(() => {
        if (!open) return;
        const handleOutside = (e) => {
            if (containerRef.current && !containerRef.current.contains(e.target)) {
                setOpen(false);
            }
        };
        const handleKey = (e) => {
            if (e.key === 'Escape') setOpen(false);
        };
        document.addEventListener('mousedown', handleOutside);
        document.addEventListener('keydown', handleKey);
        return () => {
            document.removeEventListener('mousedown', handleOutside);
            document.removeEventListener('keydown', handleKey);
        };
    }, [open]);

    const selectedOption = options.find((opt) => opt.value === value) || options[0];

    return (
        <div className={`wm-dropdown ${open ? 'is-open' : ''}`} ref={containerRef}>
            <button
                type="button"
                className="wm-dropdown-trigger"
                onClick={() => setOpen((prev) => !prev)}
                aria-haspopup="listbox"
                aria-expanded={open}
                aria-label={ariaLabel}
            >
                <span className="wm-dropdown-value">{selectedOption?.label}</span>
                <ChevronDown size={14} className="wm-dropdown-chevron" />
            </button>

            {open && (
                <div className="wm-dropdown-menu" role="listbox">
                    {options.map((opt) => {
                        const isSelected = opt.value === value;
                        return (
                            <button
                                key={opt.value}
                                type="button"
                                role="option"
                                aria-selected={isSelected}
                                className={`wm-dropdown-item ${isSelected ? 'is-selected' : ''}`}
                                onClick={() => {
                                    onChange(opt.value);
                                    setOpen(false);
                                }}
                            >
                                <span className="wm-dropdown-item-label">{opt.label}</span>
                                {opt.hint && (
                                    <span className="wm-dropdown-item-hint">{opt.hint}</span>
                                )}
                                {isSelected && <Check size={13} className="wm-dropdown-check" />}
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

const FONT_OPTIONS = [
    { value: 'Helvetica', label: 'Helvetica', hint: 'Sans' },
    { value: 'TimesRoman', label: 'Times New Roman', hint: 'Serif' },
    { value: 'Courier', label: 'Courier', hint: 'Mono' }
];

const POSITION_OPTIONS = [
    { value: 'Bottom Center', label: 'Bottom Center' },
    { value: 'Bottom Right', label: 'Bottom Right' },
    { value: 'Bottom Left', label: 'Bottom Left' },
    { value: 'Top Center', label: 'Top Center' },
    { value: 'Top Right', label: 'Top Right' },
    { value: 'Top Left', label: 'Top Left' }
];

const FORMAT_OPTIONS = [
    { value: 'Page X of Y', label: 'Page X of Y', hint: '1 of 5' },
    { value: 'Page 0X of 0Y', label: 'Page 0X of 0Y', hint: '01 of 05' },
    { value: 'X / Y', label: 'X / Y', hint: '1 / 5' },
    { value: '0X / 0Y', label: '0X / 0Y', hint: '01 / 05' },
    { value: 'X', label: 'X', hint: '1' },
    { value: '0X', label: '0X', hint: '01' }
];

const PAGE_FILTER_OPTIONS = [
    { value: 'all', label: 'All Pages' },
    { value: 'odd', label: 'Odd Pages' },
    { value: 'even', label: 'Even Pages' },
    { value: 'custom', label: 'Custom Range' }
];

const MULTI_NUMBER_OPTIONS = [
    { value: 'restart', label: 'Restart Each PDF', hint: '1..N' },
    { value: 'continuous', label: 'Continuous Across All', hint: '1..Total' },
    { value: 'custom', label: 'Custom Per PDF', hint: 'Per File' }
];

const PdfWatermark = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const fileInputRef = useRef(null);
    const imageInputRef = useRef(null);
    const previewImgRef = useRef(null);
    const previewCacheRef = useRef(new Map());
    const touchStartRef = useRef(null);

    const [files, setFiles] = useState([]);
    const [uploading, setUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [uploadStatus, setUploadStatus] = useState('');
    const [uploadStep, setUploadStep] = useState('read'); // 'read' | 'parse' | 'preview' | 'done'
    const [uploadMeta, setUploadMeta] = useState({ current: 0, total: 0, fileName: '', fileSize: 0 });

    const [processing, setProcessing] = useState(false);
    const [processProgress, setProcessProgress] = useState(0);
    const [processStatus, setProcessStatus] = useState('');
    const [error, setError] = useState(null);
    const [success, setSuccess] = useState(null);
    const [isDraggingOver, setIsDraggingOver] = useState(false);

    // Tab control inside sidebar
    const [activeTab, setActiveTab] = useState('watermark'); // 'watermark' | 'numbering'

    // Watermark Configuration
    const [watermarkType, setWatermarkType] = useState('text'); // 'text' | 'image'

    // Text watermark settings
    const [watermarkText, setWatermarkText] = useState('CONFIDENTIAL');
    const [watermarkFont, setWatermarkFont] = useState('Helvetica');
    const [watermarkSize, setWatermarkSize] = useState(48);
    const [watermarkColor, setWatermarkColor] = useState('#ef4444');
    const [watermarkRotation, setWatermarkRotation] = useState(45);
    const [watermarkOpacity, setWatermarkOpacity] = useState(0.2);

    // Image watermark settings
    const [imageWatermark, setImageWatermark] = useState(null); // { bytes, type, name, width, height }
    const [watermarkImageScale, setWatermarkImageScale] = useState(0.5);
    const [watermarkImageOpacity, setWatermarkImageOpacity] = useState(0.2);
    const [imagePreviewUrl, setImagePreviewUrl] = useState(null);

    // Page Numbering Settings
    const [addPageNumbers, setAddPageNumbers] = useState(false);
    const [pageNumberPosition, setPageNumberPosition] = useState('Bottom Center');
    const [pageNumberFormat, setPageNumberFormat] = useState('Page X of Y');
    const [pageNumberSize, setPageNumberSize] = useState(11);
    const [pageNumberColor, setPageNumberColor] = useState('#64748b');
    const [pageNumberStart, setPageNumberStart] = useState(1);
    const [addNumberBorder, setAddNumberBorder] = useState(false);
    const [multiNumberMode, setMultiNumberMode] = useState('restart'); // 'restart' | 'continuous' | 'custom'

    // Page range & output
    const [pageFilterMode, setPageFilterMode] = useState('all'); // 'all' | 'odd' | 'even' | 'custom'
    const [customPageRange, setCustomPageRange] = useState('1-3');
    const [outputName, setOutputName] = useState('watermarked_documents');

    const effectivePageRange = pageFilterMode === 'custom' ? customPageRange : pageFilterMode;

    // Live Preview State
    const [previewData, setPreviewData] = useState(null);
    const [previewFileId, setPreviewFileId] = useState(null);
    const [previewPageNum, setPreviewPageNum] = useState(1);
    const [previewLoading, setPreviewLoading] = useState(false);
    const [previewScaleRatio, setPreviewScaleRatio] = useState(0.5);

    const activePreviewIndex = files.findIndex(f => f.id === previewFileId);
    const activePreviewFile = activePreviewIndex >= 0 ? files[activePreviewIndex] : files[0];
    const resolvedPreviewFileIdx = activePreviewIndex >= 0 ? activePreviewIndex : 0;

    // Clean up object URL on unmount
    useEffect(() => {
        return () => {
            if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
        };
    }, [imagePreviewUrl]);

    // Load a specific page preview using PDF.js worker
    const loadPreviewPage = async (fileBytes, pageNumber = 1) => {
        try {
            const loadingTask = pdfjsLib.getDocument({ data: fileBytes });
            const pdf = await loadingTask.promise;
            const safePage = Math.min(Math.max(1, pageNumber), pdf.numPages);
            const page = await pdf.getPage(safePage);

            const baseViewport = page.getViewport({ scale: 1 });
            const viewport = page.getViewport({ scale: 1.5 });
            const canvas = document.createElement('canvas');
            canvas.width = viewport.width;
            canvas.height = viewport.height;
            const context = canvas.getContext('2d');

            context.fillStyle = '#ffffff';
            context.fillRect(0, 0, canvas.width, canvas.height);

            await page.render({ canvasContext: context, viewport }).promise;
            return {
                dataUrl: canvas.toDataURL('image/webp'),
                width: viewport.width,
                height: viewport.height,
                ptWidth: baseViewport.width,
                ptHeight: baseViewport.height,
                pageNumber: safePage
            };
        } catch (err) {
            console.error("Preview render failed:", err);
            return null;
        }
    };

    // Keep preview scale ratio 1:1 with rendered preview image dimensions
    const updatePreviewScaleRatio = useCallback(() => {
        if (previewImgRef.current && previewData?.ptHeight) {
            const renderedH = previewImgRef.current.clientHeight;
            if (renderedH > 0) {
                setPreviewScaleRatio(renderedH / previewData.ptHeight);
            }
        }
    }, [previewData]);

    useEffect(() => {
        const imgEl = previewImgRef.current;
        let observer = null;
        if (imgEl && typeof ResizeObserver !== 'undefined') {
            observer = new ResizeObserver(() => updatePreviewScaleRatio());
            observer.observe(imgEl);
        }
        window.addEventListener('resize', updatePreviewScaleRatio);
        return () => {
            if (observer) observer.disconnect();
            window.removeEventListener('resize', updatePreviewScaleRatio);
        };
    }, [updatePreviewScaleRatio]);

    // Trigger page rendering when active file or page changes
    useEffect(() => {
        if (files.length === 0) {
            setPreviewData(null);
            setPreviewFileId(null);
            setPreviewPageNum(1);
            return;
        }

        const targetFile = files.find(f => f.id === previewFileId) || files[0];
        if (targetFile.id !== previewFileId) {
            setPreviewFileId(targetFile.id);
            setPreviewPageNum(1);
            return;
        }

        const safePage = Math.min(Math.max(1, previewPageNum), targetFile.pageCount || 1);
        if (safePage !== previewPageNum) {
            setPreviewPageNum(safePage);
            return;
        }

        const cacheKey = `${targetFile.id}:${safePage}`;
        const cached = previewCacheRef.current.get(cacheKey);
        if (cached) {
            setPreviewData(cached);
            setPreviewLoading(false);
            return;
        }

        let cancelled = false;
        setPreviewLoading(true);
        loadPreviewPage(targetFile.bytes.slice(0), safePage).then(data => {
            if (!cancelled) {
                if (data) previewCacheRef.current.set(cacheKey, data);
                setPreviewData(data);
                setPreviewLoading(false);
            }
        });

        return () => {
            cancelled = true;
        };
    }, [files, previewFileId, previewPageNum]);

    // Keyboard Left/Right navigation across pages
    useEffect(() => {
        if (!activePreviewFile || activePreviewFile.pageCount <= 1) return;
        const handleKeyDown = (e) => {
            const tag = document.activeElement?.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
            if (e.key === 'ArrowLeft') {
                setPreviewPageNum(prev => Math.max(1, prev - 1));
            } else if (e.key === 'ArrowRight') {
                setPreviewPageNum(prev => Math.min(activePreviewFile.pageCount, prev + 1));
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [activePreviewFile]);

    const goToPrevPage = () => {
        setPreviewPageNum(prev => Math.max(1, prev - 1));
    };

    const goToNextPage = () => {
        if (!activePreviewFile) return;
        setPreviewPageNum(prev => Math.min(activePreviewFile.pageCount, prev + 1));
    };

    const handlePreviewTouchStart = (e) => {
        if (e.touches.length !== 1) return;
        touchStartRef.current = {
            x: e.touches[0].clientX,
            y: e.touches[0].clientY
        };
    };

    const handlePreviewTouchEnd = (e) => {
        if (!touchStartRef.current || e.changedTouches.length !== 1) return;
        const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
        const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
        touchStartRef.current = null;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) {
            if (dx < 0) goToNextPage();
            else goToPrevPage();
        }
    };

    const formatBytes = (bytes) => {
        if (!bytes) return '0 B';
        if (bytes < 1024) return `${bytes} B`;
        if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
        return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
    };

    const processSelectedFiles = async (selectedFiles) => {
        if (!selectedFiles || selectedFiles.length === 0) return;

        const validCandidates = selectedFiles.filter(f => {
            const isPdf = f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf');
            if (!isPdf) {
                setError(`"${f.name}" is not a PDF.`);
                setTimeout(() => setError(null), 3000);
            }
            return isPdf;
        });

        if (validCandidates.length === 0) {
            if (fileInputRef.current) fileInputRef.current.value = '';
            return;
        }

        setUploading(true);
        setUploadProgress(6);
        setUploadStep('read');
        setUploadMeta({
            current: 1,
            total: validCandidates.length,
            fileName: validCandidates[0].name,
            fileSize: validCandidates[0].size
        });
        setUploadStatus(`Reading ${validCandidates[0].name}...`);

        const newFiles = [];
        const totalCount = validCandidates.length;

        for (let i = 0; i < totalCount; i++) {
            const file = validCandidates[i];
            const basePct = (i / totalCount) * 85;
            const sliceSpan = 85 / totalCount;

            setUploadMeta({
                current: i + 1,
                total: totalCount,
                fileName: file.name,
                fileSize: file.size
            });

            try {
                setUploadStep('read');
                setUploadStatus(`Reading ${file.name}...`);
                setUploadProgress(Math.max(8, Math.round(basePct + sliceSpan * 0.25)));
                const arrayBuffer = await file.arrayBuffer();
                const bytes = new Uint8Array(arrayBuffer);

                setUploadStep('parse');
                setUploadStatus(`Inspecting pages in ${file.name}...`);
                setUploadProgress(Math.round(basePct + sliceSpan * 0.65));
                const pdfDoc = await PDFDocument.load(bytes);
                const pageCount = pdfDoc.getPageCount();

                const fileId = Math.random().toString(36).substring(2, 11);
                newFiles.push({
                    id: fileId,
                    name: file.name,
                    size: file.size,
                    pageCount,
                    bytes,
                    numberEnabled: true,
                    numberStart: 1
                });

                if (i === 0 && files.length === 0) {
                    setUploadStep('preview');
                    setUploadStatus(`Rendering Page 1 preview (${pageCount} ${pageCount === 1 ? 'page' : 'pages'})...`);
                    setUploadProgress(88);
                    const thumb = await loadPreviewPage(bytes.slice(0), 1);
                    if (thumb) {
                        previewCacheRef.current.set(`${fileId}:1`, thumb);
                    }
                } else {
                    setUploadProgress(Math.round(basePct + sliceSpan));
                }
            } catch (err) {
                console.error("Error reading file:", err);
                setError(`Failed to read "${file.name}".`);
                setTimeout(() => setError(null), 3000);
            }
        }

        if (newFiles.length > 0) {
            setUploadStep('done');
            setUploadStatus('Document ready');
            setUploadProgress(100);
            await new Promise(resolve => setTimeout(resolve, 360));
            setFiles(prev => [...prev, ...newFiles]);
        }

        setUploading(false);
        setUploadProgress(0);
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const handoffLoadedRef = useRef(false);
    useEffect(() => {
        if (handoffLoadedRef.current) return;
        const params = new URLSearchParams(location.search);
        if (!params.get('handoff')) return;
        handoffLoadedRef.current = true;
        const handoff = consumeHandoffFiles();
        if (handoff?.files?.length) {
            processSelectedFiles(handoff.files);
        }
        navigate('/workspace/pdf-watermark', { replace: true });
    });

    const handleFileSelect = (e) => {
        processSelectedFiles(Array.from(e.target.files || []));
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
        const droppedFiles = Array.from(e.dataTransfer?.files || []);
        processSelectedFiles(droppedFiles);
    };

    const handleImageSelect = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (!file.type.includes('png') && !file.type.includes('jpeg') && !file.type.includes('jpg')) {
            setError("Please upload a PNG or JPEG image.");
            setTimeout(() => setError(null), 3000);
            return;
        }

        try {
            const buffer = await file.arrayBuffer();
            if (imagePreviewUrl) {
                URL.revokeObjectURL(imagePreviewUrl);
            }
            const objectUrl = URL.createObjectURL(file);

            const img = new Image();
            img.onload = () => {
                setImagePreviewUrl(objectUrl);
                setImageWatermark({
                    bytes: new Uint8Array(buffer),
                    type: file.type,
                    name: file.name,
                    width: img.naturalWidth,
                    height: img.naturalHeight
                });
            };
            img.onerror = () => {
                setImagePreviewUrl(objectUrl);
                setImageWatermark({
                    bytes: new Uint8Array(buffer),
                    type: file.type,
                    name: file.name,
                    width: 200,
                    height: 200
                });
            };
            img.src = objectUrl;
        } catch (err) {
            console.error("Image loading failed:", err);
            setError("Failed to load image.");
            setTimeout(() => setError(null), 3000);
        } finally {
            if (imageInputRef.current) imageInputRef.current.value = '';
        }
    };

    const removeFile = (id) => {
        for (const key of Array.from(previewCacheRef.current.keys())) {
            if (key.startsWith(`${id}:`)) {
                previewCacheRef.current.delete(key);
            }
        }
        setFiles(prev => prev.filter(f => f.id !== id));
    };

    const updateFileNumberSetting = (id, patch) => {
        setFiles(prev => prev.map(f => (f.id === id ? { ...f, ...patch } : f)));
    };

    const handleClearAll = () => {
        previewCacheRef.current.clear();
        setFiles([]);
        setImageWatermark(null);
        setPreviewData(null);
        setPreviewFileId(null);
        setPreviewPageNum(1);
        if (imagePreviewUrl) {
            URL.revokeObjectURL(imagePreviewUrl);
            setImagePreviewUrl(null);
        }
    };

    const hexToRgbColor = (hex) => {
        const cleaned = hex.replace('#', '');
        const r = parseInt(cleaned.substring(0, 2), 16) / 255;
        const g = parseInt(cleaned.substring(2, 4), 16) / 255;
        const b = parseInt(cleaned.substring(4, 6), 16) / 255;
        return rgb(isNaN(r) ? 0 : r, isNaN(g) ? 0 : g, isNaN(b) ? 0 : b);
    };

    const isPageInRange = (pageNum, totalPages, rangeStr) => {
        const trimmed = rangeStr.trim().toLowerCase();
        if (!trimmed || trimmed === 'all') return true;
        if (trimmed === 'odd') return pageNum % 2 !== 0;
        if (trimmed === 'even') return pageNum % 2 === 0;

        try {
            const parts = trimmed.split(',');
            for (const part of parts) {
                const subParts = part.trim().split('-');
                if (subParts.length === 1) {
                    const val = parseInt(subParts[0], 10);
                    if (val === pageNum) return true;
                } else if (subParts.length === 2) {
                    const start = parseInt(subParts[0], 10);
                    const end = parseInt(subParts[1], 10);
                    if (!isNaN(start) && !isNaN(end) && pageNum >= start && pageNum <= end) {
                        return true;
                    }
                }
            }
        } catch (e) {
            console.error("Range parsing error:", e);
        }
        return false;
    };

    const getPageNumberCoords = (position, width, height, textWidth, fontSize, margin = 30) => {
        switch (position) {
            case 'Top Left':
                return { x: margin, y: height - margin - fontSize * 0.72 };
            case 'Top Center':
                return { x: width / 2 - textWidth / 2, y: height - margin - fontSize * 0.72 };
            case 'Top Right':
                return { x: width - margin - textWidth, y: height - margin - fontSize * 0.72 };
            case 'Bottom Left':
                return { x: margin, y: margin };
            case 'Bottom Center':
                return { x: width / 2 - textWidth / 2, y: margin };
            case 'Bottom Right':
            default:
                return { x: width - margin - textWidth, y: margin };
        }
    };

    const formatPageNumber = (num, total, format) => {
        const pad = (n) => String(n).padStart(2, '0');
        switch (format) {
            case 'Page 0X of 0Y':
                return `Page ${pad(num)} of ${pad(total)}`;
            case 'Page X of Y':
                return `Page ${num} of ${total}`;
            case '0X / 0Y':
                return `${pad(num)} / ${pad(total)}`;
            case 'X / Y':
                return `${num} / ${total}`;
            case '0X':
                return `${pad(num)}`;
            case 'X':
            default:
                return `${num}`;
        }
    };

    // Shared numbering calculator used by both Live Preview and PDF Export for exact parity
    const getNumberingForFilePage = (fileObj, fileIndex, pageIndexInFile) => {
        if (!addPageNumbers || !fileObj) return { enabled: false, text: '' };

        if (files.length > 1 && multiNumberMode === 'custom') {
            if (fileObj.numberEnabled === false) return { enabled: false, text: '' };
            const start = Math.max(1, parseInt(fileObj.numberStart, 10) || 1);
            const displayNum = start + pageIndexInFile;
            const totalForFormat = fileObj.pageCount;
            return {
                enabled: true,
                text: formatPageNumber(displayNum, totalForFormat, pageNumberFormat)
            };
        }

        if (files.length > 1 && multiNumberMode === 'continuous') {
            const priorPages = files
                .slice(0, fileIndex)
                .reduce((sum, f) => sum + (f.pageCount || 0), 0);
            const combinedTotal = files.reduce((sum, f) => sum + (f.pageCount || 0), 0);
            const displayNum = pageNumberStart + priorPages + pageIndexInFile;
            return {
                enabled: true,
                text: formatPageNumber(displayNum, combinedTotal, pageNumberFormat)
            };
        }

        const displayNum = pageNumberStart + pageIndexInFile;
        return {
            enabled: true,
            text: formatPageNumber(displayNum, fileObj.pageCount, pageNumberFormat)
        };
    };

    // Exact 1:1 CSS styling matching PDF point metrics scaled by previewScaleRatio
    const getPreviewNumberStyle = (pos) => {
        const scaledMargin = 30 * previewScaleRatio;
        const padX = 8 * previewScaleRatio;
        const padY = 5 * previewScaleRatio;
        const base = {
            position: 'absolute',
            padding: addNumberBorder ? `${padY}px ${padX}px` : '0px',
            color: pageNumberColor,
            fontSize: `${pageNumberSize * previewScaleRatio}px`,
            fontFamily: 'Helvetica, Arial, sans-serif',
            fontWeight: 'normal',
            pointerEvents: 'none',
            zIndex: 11,
            borderRadius: '0px',
            lineHeight: 1,
            boxSizing: 'border-box',
            whiteSpace: 'nowrap',
            background: addNumberBorder ? 'rgba(255, 255, 255, 0.95)' : 'transparent',
            border: addNumberBorder ? `1px solid ${pageNumberColor}` : 'none'
        };

        switch (pos) {
            case 'Top Left':
                return { ...base, top: scaledMargin, left: scaledMargin };
            case 'Top Center':
                return { ...base, top: scaledMargin, left: '50%', transform: 'translateX(-50%)' };
            case 'Top Right':
                return { ...base, top: scaledMargin, right: scaledMargin };
            case 'Bottom Left':
                return { ...base, bottom: scaledMargin, left: scaledMargin };
            case 'Bottom Center':
                return { ...base, bottom: scaledMargin, left: '50%', transform: 'translateX(-50%)' };
            case 'Bottom Right':
            default:
                return { ...base, bottom: scaledMargin, right: scaledMargin };
        }
    };

    const previewPageInRange = activePreviewFile
        ? isPageInRange(previewPageNum, activePreviewFile.pageCount, effectivePageRange)
        : true;

    const previewNumbering = activePreviewFile
        ? getNumberingForFilePage(activePreviewFile, resolvedPreviewFileIdx, previewPageNum - 1)
        : { enabled: false, text: '' };

    const handleApplyWatermark = async (options = {}) => {
        const skipDownload = Boolean(options && typeof options === 'object' && options.skipDownload === true);
        if (files.length === 0) return [];
        if (watermarkType === 'image' && !imageWatermark) {
            setError("Please upload a logo image.");
            setTimeout(() => setError(null), 3000);
            return [];
        }

        setProcessing(true);
        setProcessProgress(0);

        try {
            const processedFilesData = [];
            let completed = 0;
            const total = files.length;

            for (let fileIdx = 0; fileIdx < files.length; fileIdx++) {
                const fileObj = files[fileIdx];
                setProcessStatus(`Processing ${fileObj.name}...`);

                const pdfDoc = await PDFDocument.load(fileObj.bytes);

                let fontRef = StandardFonts.Helvetica;
                if (watermarkFont === 'Courier') fontRef = StandardFonts.Courier;
                else if (watermarkFont === 'TimesRoman') fontRef = StandardFonts.TimesRoman;
                const fontEmbedded = await pdfDoc.embedFont(fontRef);
                const numberingFont = await pdfDoc.embedFont(StandardFonts.Helvetica);

                let imgEmbedded = null;
                if (watermarkType === 'image' && imageWatermark) {
                    if (imageWatermark.type.includes('png')) {
                        imgEmbedded = await pdfDoc.embedPng(imageWatermark.bytes);
                    } else {
                        imgEmbedded = await pdfDoc.embedJpg(imageWatermark.bytes);
                    }
                }

                const pages = pdfDoc.getPages();
                const totalPages = pages.length;

                pages.forEach((page, idx) => {
                    const pageNum = idx + 1;
                    if (!isPageInRange(pageNum, totalPages, effectivePageRange)) return;

                    const { width, height } = page.getSize();

                    if (watermarkType === 'text' && watermarkText.trim()) {
                        const rgbColor = hexToRgbColor(watermarkColor);
                        const textWidth = fontEmbedded.widthOfTextAtSize(watermarkText, watermarkSize);
                        const capHeight = fontEmbedded.heightAtSize(watermarkSize, { descender: false });
                        const rad = (parseFloat(watermarkRotation) * Math.PI) / 180;

                        // Exact 2D rotation centering matching CSS translate(-50%, -50%) rotate(-deg)
                        const drawX = width / 2 - ((textWidth / 2) * Math.cos(rad) - (capHeight / 2) * Math.sin(rad));
                        const drawY = height / 2 - ((textWidth / 2) * Math.sin(rad) + (capHeight / 2) * Math.cos(rad));

                        page.drawText(watermarkText, {
                            x: drawX,
                            y: drawY,
                            size: watermarkSize,
                            font: fontEmbedded,
                            color: rgbColor,
                            opacity: parseFloat(watermarkOpacity),
                            rotate: degrees(parseFloat(watermarkRotation))
                        });
                    } else if (watermarkType === 'image' && imgEmbedded) {
                        const imgWidth = imgEmbedded.width * parseFloat(watermarkImageScale);
                        const imgHeight = imgEmbedded.height * parseFloat(watermarkImageScale);

                        page.drawImage(imgEmbedded, {
                            x: width / 2 - imgWidth / 2,
                            y: height / 2 - imgHeight / 2,
                            width: imgWidth,
                            height: imgHeight,
                            opacity: parseFloat(watermarkImageOpacity)
                        });
                    }

                    const numberingInfo = getNumberingForFilePage(fileObj, fileIdx, idx);
                    if (numberingInfo.enabled && numberingInfo.text) {
                        const text = numberingInfo.text;
                        const rgbColor = hexToRgbColor(pageNumberColor);
                        const textWidth = numberingFont.widthOfTextAtSize(text, pageNumberSize);
                        const coords = getPageNumberCoords(
                            pageNumberPosition,
                            width,
                            height,
                            textWidth,
                            pageNumberSize
                        );

                        if (addNumberBorder) {
                            const paddingX = 8;
                            const paddingY = 5;
                            const boxWidth = textWidth + paddingX * 2;
                            const boxHeight = pageNumberSize + paddingY * 2;
                            const boxX = coords.x - paddingX;
                            const boxY = coords.y - paddingY;

                            page.drawRectangle({
                                x: boxX,
                                y: boxY,
                                width: boxWidth,
                                height: boxHeight,
                                color: rgb(1, 1, 1),
                                opacity: 0.95
                            });

                            page.drawRectangle({
                                x: boxX,
                                y: boxY,
                                width: boxWidth,
                                height: boxHeight,
                                borderColor: rgbColor,
                                borderWidth: 1,
                                opacity: 1
                            });
                        }

                        page.drawText(text, {
                            x: coords.x,
                            y: coords.y,
                            size: pageNumberSize,
                            font: numberingFont,
                            color: rgbColor
                        });
                    }
                });

                const savedBytes = await pdfDoc.save();

                processedFilesData.push({
                    name: fileObj.name.replace(/\.[^/.]+$/, "") + "_watermarked.pdf",
                    bytes: savedBytes
                });

                completed++;
                setProcessProgress(Math.round((completed / total) * 100));
            }

            if (skipDownload) {
                return processedFilesData.map((item, idx) => {
                    const fileName = processedFilesData.length === 1 && outputName.trim()
                        ? outputName.trim().replace(/\.[^/.]+$/, '') + '.pdf'
                        : (item.name || `watermarked_${idx + 1}.pdf`);
                    return new File([item.bytes], fileName, {
                        type: 'application/pdf',
                        lastModified: Date.now()
                    });
                });
            }

            if (processedFilesData.length === 1) {
                setProcessStatus('Downloading PDF...');
                const single = processedFilesData[0];
                const blob = new Blob([single.bytes], { type: 'application/pdf' });
                const url = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = url;
                link.download = outputName.trim()
                    ? outputName.trim().replace(/\.[^/.]+$/, "") + ".pdf"
                    : single.name;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                setTimeout(() => URL.revokeObjectURL(url), 1000);
            } else {
                setProcessStatus('Creating ZIP archive...');
                const zip = new JSZip();
                processedFilesData.forEach(item => {
                    zip.file(item.name, item.bytes);
                });

                const zipBlob = await zip.generateAsync({ type: 'blob' });
                const url = URL.createObjectURL(zipBlob);
                const link = document.createElement('a');
                link.href = url;
                link.download = outputName.trim()
                    ? outputName.trim().replace(/\.[^/.]+$/, "") + ".zip"
                    : 'watermarked_pdfs.zip';
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                setTimeout(() => URL.revokeObjectURL(url), 1000);
            }

            setSuccess("Watermarked PDF downloaded.");
            setTimeout(() => setSuccess(null), 3000);
            return [];
        } catch (err) {
            console.error("Watermark generation failed:", err);
            setError(`Failed: ${err.message || 'Could not process PDF'}`);
            return [];
        } finally {
            setProcessing(false);
        }
    };

    const previewFontFamily =
        watermarkFont === 'TimesRoman'
            ? 'Times New Roman, serif'
            : watermarkFont === 'Courier'
            ? 'Courier New, monospace'
            : 'Helvetica, Arial, sans-serif';

    const ringRadius = 42;
    const ringCircumference = 2 * Math.PI * ringRadius;
    const ringOffset = ringCircumference - (uploadProgress / 100) * ringCircumference;

    const uploadStages = [
        { key: 'read', label: 'Read' },
        { key: 'parse', label: 'Inspect' },
        { key: 'preview', label: 'Preview' }
    ];
    const activeStageIndex =
        uploadStep === 'done' ? 3 : uploadStages.findIndex(s => s.key === uploadStep);

    return (
        <main className="pop-in wm-page">
            <SEO
                title="PDF Watermark Tool"
                description="Add text watermarks, logo overlays, and page numbers to PDFs privately in your browser."
            />

            {/* Full-Width Header */}
            <header className="wm-header">
                <div className="wm-header-left">
                    <button
                        type="button"
                        onClick={() => navigate('/workspace')}
                        className="wm-bare-icon-btn"
                        aria-label="Back to Workspace"
                        title="Back"
                    >
                        <ChevronLeft size={19} strokeWidth={2.2} />
                    </button>
                    <div className="wm-header-brand">
                        <Type size={17} strokeWidth={2.2} className="wm-brand-icon" />
                        <h1 className="wm-title">PDF Watermark</h1>
                    </div>
                </div>

                {files.length > 0 && (
                    <button
                        type="button"
                        onClick={handleClearAll}
                        className="wm-clear-btn"
                        title="Clear all files"
                    >
                        <X size={15} />
                        <span>Clear</span>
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

            {/* Empty State */}
            {files.length === 0 ? (
                <section className="wm-empty-wrap">
                    <div
                        onClick={() => fileInputRef.current?.click()}
                        onDragOver={handleDragOver}
                        onDragLeave={handleDragLeave}
                        onDrop={handleDrop}
                        className={`wm-dropzone ${isDraggingOver ? 'is-dragging' : ''}`}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                fileInputRef.current?.click();
                            }
                        }}
                    >
                        <div className="wm-hero-emblem" aria-hidden="true">
                            <div className="wm-paper-card wm-paper-back">
                                <span className="wm-mini-line" />
                                <span className="wm-mini-line short" />
                            </div>
                            <div className="wm-paper-card wm-paper-front">
                                <span className="wm-mini-stamp">T</span>
                            </div>
                            <div className="wm-dropzone-icon">
                                <Upload size={22} strokeWidth={2.1} />
                            </div>
                        </div>

                        <h2 className="wm-dropzone-title">
                            Drop PDFs here or <span>browse</span>
                        </h2>
                        <p className="wm-dropzone-sub">
                            Add text watermarks, logos, or page numbers
                        </p>
                    </div>

                    <div className="wm-capabilities">
                        <div className="wm-cap-item">
                            <Type size={18} className="wm-cap-bare-icon is-purple" />
                            <div className="wm-cap-text">
                                <h3>Text Watermark</h3>
                                <p>Font, angle &amp; opacity</p>
                            </div>
                        </div>

                        <div className="wm-cap-item">
                            <ImageIcon size={18} className="wm-cap-bare-icon is-blue" />
                            <div className="wm-cap-text">
                                <h3>Logo Overlay</h3>
                                <p>PNG or JPEG scaling</p>
                            </div>
                        </div>

                        <div className="wm-cap-item">
                            <Hash size={18} className="wm-cap-bare-icon is-green" />
                            <div className="wm-cap-text">
                                <h3>Page Numbers</h3>
                                <p>Corner &amp; format control</p>
                            </div>
                        </div>
                    </div>
                </section>
            ) : (
                /* Full-Width Studio (Desktop: Docs | Preview | Tools; Mobile: Preview -> Docs -> Tools) */
                <div className="wm-workspace-grid">
                    {/* Documents Queue */}
                    <section
                        className={`wm-card wm-docs-card ${isDraggingOver ? 'is-dragging' : ''}`}
                        onDragOver={handleDragOver}
                        onDragLeave={handleDragLeave}
                        onDrop={handleDrop}
                    >
                        <div className="wm-card-header">
                            <span className="wm-card-title">
                                Documents ({files.length})
                            </span>
                            <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                className="wm-add-btn"
                            >
                                <Plus size={14} />
                                <span>Add PDFs</span>
                            </button>
                        </div>

                        <div className="wm-file-list">
                            {files.map((file) => {
                                const isActive = file.id === activePreviewFile?.id;
                                return (
                                    <div
                                        key={file.id}
                                        onClick={() => {
                                            setPreviewFileId(file.id);
                                            setPreviewPageNum(1);
                                        }}
                                        className={`wm-file-row ${isActive ? 'is-active' : ''}`}
                                    >
                                        <FileText size={16} className="wm-file-bare-icon" />
                                        <div className="wm-file-info">
                                            <p className="wm-file-name">{file.name}</p>
                                            <p className="wm-file-meta">
                                                {file.pageCount} {file.pageCount === 1 ? 'page' : 'pages'} · {formatBytes(file.size)}
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                removeFile(file.id);
                                            }}
                                            className="wm-file-remove"
                                            aria-label={`Remove ${file.name}`}
                                            title="Remove"
                                        >
                                            <X size={14} />
                                        </button>
                                    </div>
                                );
                            })}
                        </div>
                    </section>

                    {/* Live Preview with Swipe & Arrow Navigation */}
                    <section
                        className={`wm-card wm-preview-card ${isDraggingOver ? 'is-dragging' : ''}`}
                        onDragOver={handleDragOver}
                        onDragLeave={handleDragLeave}
                        onDrop={handleDrop}
                    >
                        <div className="wm-card-header">
                            <div className="wm-preview-head-left">
                                <span className="wm-card-title">Preview</span>
                                <span className="wm-pill-meta" title={activePreviewFile?.name}>
                                    {activePreviewFile?.name}
                                </span>
                                {!previewPageInRange && (
                                    <span className="wm-skip-pill">Skipped</span>
                                )}
                            </div>

                            {activePreviewFile && (
                                <div className="wm-page-stepper">
                                    <button
                                        type="button"
                                        className="wm-step-btn"
                                        onClick={goToPrevPage}
                                        disabled={previewPageNum <= 1}
                                        aria-label="Previous page"
                                    >
                                        <ChevronLeft size={14} />
                                    </button>
                                    <span className="wm-step-label">
                                        {previewPageNum} / {activePreviewFile.pageCount}
                                    </span>
                                    <button
                                        type="button"
                                        className="wm-step-btn"
                                        onClick={goToNextPage}
                                        disabled={previewPageNum >= activePreviewFile.pageCount}
                                        aria-label="Next page"
                                    >
                                        <ChevronRight size={14} />
                                    </button>
                                </div>
                            )}
                        </div>

                        <div
                            className="wm-preview-stage"
                            onTouchStart={handlePreviewTouchStart}
                            onTouchEnd={handlePreviewTouchEnd}
                        >
                            {activePreviewFile && activePreviewFile.pageCount > 1 && (
                                <>
                                    <button
                                        type="button"
                                        className="wm-stage-arrow prev"
                                        onClick={goToPrevPage}
                                        disabled={previewPageNum <= 1}
                                        aria-label="Previous page"
                                    >
                                        <ChevronLeft size={18} />
                                    </button>
                                    <button
                                        type="button"
                                        className="wm-stage-arrow next"
                                        onClick={goToNextPage}
                                        disabled={previewPageNum >= activePreviewFile.pageCount}
                                        aria-label="Next page"
                                    >
                                        <ChevronRight size={18} />
                                    </button>
                                </>
                            )}

                            {previewLoading ? (
                                <div className="wm-preview-state">
                                    <RotateCw className="spin" size={20} />
                                    <span>Rendering page {previewPageNum}...</span>
                                </div>
                            ) : previewData ? (
                                <div className="wm-preview-page">
                                    <img
                                        ref={previewImgRef}
                                        src={previewData.dataUrl}
                                        alt={`PDF page ${previewPageNum} preview`}
                                        className="wm-preview-img"
                                        onLoad={updatePreviewScaleRatio}
                                    />

                                    {/* Text Watermark Layer (Exact 1:1 Scale & Weight) */}
                                    {previewPageInRange && watermarkType === 'text' && watermarkText.trim() && (
                                        <div
                                            style={{
                                                position: 'absolute',
                                                top: '50%',
                                                left: '50%',
                                                transform: `translate(-50%, -50%) rotate(${-watermarkRotation}deg)`,
                                                color: watermarkColor,
                                                opacity: watermarkOpacity,
                                                fontSize: `${watermarkSize * previewScaleRatio}px`,
                                                fontFamily: previewFontFamily,
                                                whiteSpace: 'nowrap',
                                                pointerEvents: 'none',
                                                fontWeight: 'normal',
                                                textAlign: 'center',
                                                zIndex: 10,
                                                lineHeight: 1
                                            }}
                                        >
                                            {watermarkText}
                                        </div>
                                    )}

                                    {/* Logo Watermark Layer (Exact 1:1 Scale) */}
                                    {previewPageInRange && watermarkType === 'image' && imagePreviewUrl && (
                                        <img
                                            src={imagePreviewUrl}
                                            alt="Watermark logo"
                                            style={{
                                                position: 'absolute',
                                                top: '50%',
                                                left: '50%',
                                                transform: 'translate(-50%, -50%)',
                                                width: imageWatermark?.width
                                                    ? `${imageWatermark.width * watermarkImageScale * previewScaleRatio}px`
                                                    : 'auto',
                                                height: imageWatermark?.height
                                                    ? `${imageWatermark.height * watermarkImageScale * previewScaleRatio}px`
                                                    : 'auto',
                                                maxWidth: 'none',
                                                maxHeight: 'none',
                                                opacity: watermarkImageOpacity,
                                                pointerEvents: 'none',
                                                zIndex: 10
                                            }}
                                        />
                                    )}

                                    {/* Page Number Overlay (Exact 1:1 Scale) */}
                                    {previewPageInRange && previewNumbering.enabled && previewNumbering.text && (
                                        <div style={getPreviewNumberStyle(pageNumberPosition)}>
                                            {previewNumbering.text}
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <div className="wm-preview-state">
                                    <span>Preview unavailable</span>
                                </div>
                            )}
                        </div>
                    </section>

                    {/* Tools & Options Sidebar */}
                    <aside className="wm-sidebar">
                        <div className="wm-card wm-sidebar-card">
                            <div className="wm-tabs">
                                <button
                                    type="button"
                                    onClick={() => setActiveTab('watermark')}
                                    className={`wm-tab-btn ${activeTab === 'watermark' ? 'is-active' : ''}`}
                                >
                                    Watermark
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setActiveTab('numbering')}
                                    className={`wm-tab-btn ${activeTab === 'numbering' ? 'is-active' : ''}`}
                                >
                                    Page Numbers
                                </button>
                            </div>

                            {activeTab === 'watermark' && (
                                <div className="wm-panel">
                                    <div className="wm-type-switch">
                                        <button
                                            type="button"
                                            onClick={() => setWatermarkType('text')}
                                            className={`wm-type-btn ${watermarkType === 'text' ? 'is-active' : ''}`}
                                        >
                                            <Type size={14} />
                                            <span>Text</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setWatermarkType('image')}
                                            className={`wm-type-btn ${watermarkType === 'image' ? 'is-active' : ''}`}
                                        >
                                            <ImageIcon size={14} />
                                            <span>Logo</span>
                                        </button>
                                    </div>

                                    {watermarkType === 'text' ? (
                                        <div className="wm-form-grid">
                                            <div className="wm-field wm-span-2">
                                                <label className="wm-label">Text &amp; Color</label>
                                                <div className="wm-color-row">
                                                    <input
                                                        type="text"
                                                        value={watermarkText}
                                                        onChange={(e) => setWatermarkText(e.target.value)}
                                                        placeholder="CONFIDENTIAL"
                                                        className="wm-input"
                                                    />
                                                    <input
                                                        type="color"
                                                        value={watermarkColor}
                                                        onChange={(e) => setWatermarkColor(e.target.value)}
                                                        className="wm-color-swatch"
                                                        title="Watermark Color"
                                                    />
                                                </div>
                                            </div>

                                            <div className="wm-field">
                                                <label className="wm-label">Font</label>
                                                <SmoothSelect
                                                    value={watermarkFont}
                                                    onChange={setWatermarkFont}
                                                    options={FONT_OPTIONS}
                                                    ariaLabel="Font Family"
                                                />
                                            </div>

                                            <div className="wm-field">
                                                <label className="wm-label">Size (pt)</label>
                                                <input
                                                    type="number"
                                                    min="8"
                                                    max="200"
                                                    value={watermarkSize}
                                                    onChange={(e) => setWatermarkSize(Math.max(8, parseInt(e.target.value, 10) || 12))}
                                                    className="wm-input"
                                                />
                                            </div>

                                            <div className="wm-field">
                                                <div className="wm-range-head">
                                                    <label className="wm-label">Rotation</label>
                                                    <span className="wm-range-val">{watermarkRotation}°</span>
                                                </div>
                                                <input
                                                    type="range"
                                                    min="-180"
                                                    max="180"
                                                    value={watermarkRotation}
                                                    onChange={(e) => setWatermarkRotation(parseInt(e.target.value, 10))}
                                                    className="wm-range"
                                                />
                                            </div>

                                            <div className="wm-field">
                                                <div className="wm-range-head">
                                                    <label className="wm-label">Opacity</label>
                                                    <span className="wm-range-val">{Math.round(watermarkOpacity * 100)}%</span>
                                                </div>
                                                <input
                                                    type="range"
                                                    min="0.05"
                                                    max="1.0"
                                                    step="0.05"
                                                    value={watermarkOpacity}
                                                    onChange={(e) => setWatermarkOpacity(parseFloat(e.target.value))}
                                                    className="wm-range"
                                                />
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="wm-form-grid">
                                            <div className="wm-field wm-span-2">
                                                <label className="wm-label">Logo Image</label>
                                                <div
                                                    onClick={() => imageInputRef.current?.click()}
                                                    className="wm-logo-picker"
                                                >
                                                    <input
                                                        type="file"
                                                        ref={imageInputRef}
                                                        onChange={handleImageSelect}
                                                        accept="image/png, image/jpeg"
                                                        style={{ display: 'none' }}
                                                    />
                                                    {imageWatermark && imagePreviewUrl ? (
                                                        <div className="wm-logo-preview-row">
                                                            <img src={imagePreviewUrl} alt="Logo" className="wm-logo-thumb" />
                                                            <span className="wm-logo-name">{imageWatermark.name}</span>
                                                        </div>
                                                    ) : (
                                                        <span className="wm-logo-placeholder">Select PNG or JPEG</span>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="wm-field">
                                                <div className="wm-range-head">
                                                    <label className="wm-label">Scale</label>
                                                    <span className="wm-range-val">{watermarkImageScale}x</span>
                                                </div>
                                                <input
                                                    type="range"
                                                    min="0.1"
                                                    max="2.5"
                                                    step="0.05"
                                                    value={watermarkImageScale}
                                                    onChange={(e) => setWatermarkImageScale(parseFloat(e.target.value))}
                                                    className="wm-range"
                                                />
                                            </div>

                                            <div className="wm-field">
                                                <div className="wm-range-head">
                                                    <label className="wm-label">Opacity</label>
                                                    <span className="wm-range-val">{Math.round(watermarkImageOpacity * 100)}%</span>
                                                </div>
                                                <input
                                                    type="range"
                                                    min="0.05"
                                                    max="1.0"
                                                    step="0.05"
                                                    value={watermarkImageOpacity}
                                                    onChange={(e) => setWatermarkImageOpacity(parseFloat(e.target.value))}
                                                    className="wm-range"
                                                />
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}

                            {activeTab === 'numbering' && (
                                <div className="wm-panel">
                                    <label className="wm-toggle-row">
                                        <span>Enable Page Numbers</span>
                                        <input
                                            type="checkbox"
                                            checked={addPageNumbers}
                                            onChange={(e) => setAddPageNumbers(e.target.checked)}
                                            className="wm-switch-input"
                                        />
                                        <span className="wm-switch-track" />
                                    </label>

                                    {addPageNumbers && (
                                        <div className="wm-form-grid" style={{ marginTop: '0.65rem' }}>
                                            <div className="wm-field">
                                                <label className="wm-label">Position</label>
                                                <SmoothSelect
                                                    value={pageNumberPosition}
                                                    onChange={setPageNumberPosition}
                                                    options={POSITION_OPTIONS}
                                                    ariaLabel="Page Number Position"
                                                />
                                            </div>

                                            <div className="wm-field">
                                                <label className="wm-label">Format</label>
                                                <SmoothSelect
                                                    value={pageNumberFormat}
                                                    onChange={setPageNumberFormat}
                                                    options={FORMAT_OPTIONS}
                                                    ariaLabel="Page Number Format"
                                                />
                                            </div>

                                            <div className="wm-field">
                                                <label className="wm-label">Size (pt)</label>
                                                <input
                                                    type="number"
                                                    min="6"
                                                    max="72"
                                                    value={pageNumberSize}
                                                    onChange={(e) => setPageNumberSize(Math.max(6, parseInt(e.target.value, 10) || 8))}
                                                    className="wm-input"
                                                />
                                            </div>

                                            {!(files.length > 1 && multiNumberMode === 'custom') ? (
                                                <div className="wm-field">
                                                    <label className="wm-label">Start At</label>
                                                    <input
                                                        type="number"
                                                        min="1"
                                                        value={pageNumberStart}
                                                        onChange={(e) => setPageNumberStart(Math.max(1, parseInt(e.target.value, 10) || 1))}
                                                        className="wm-input"
                                                    />
                                                </div>
                                            ) : (
                                                <div className="wm-field">
                                                    <label className="wm-label">Multi-PDF</label>
                                                    <SmoothSelect
                                                        value={multiNumberMode}
                                                        onChange={setMultiNumberMode}
                                                        options={MULTI_NUMBER_OPTIONS}
                                                        ariaLabel="Multi-PDF Numbering Mode"
                                                    />
                                                </div>
                                            )}

                                            <div className="wm-field">
                                                <label className="wm-label">Color</label>
                                                <div className="wm-color-row">
                                                    <input
                                                        type="color"
                                                        value={pageNumberColor}
                                                        onChange={(e) => setPageNumberColor(e.target.value)}
                                                        className="wm-color-swatch"
                                                    />
                                                    <input
                                                        type="text"
                                                        value={pageNumberColor}
                                                        onChange={(e) => setPageNumberColor(e.target.value)}
                                                        className="wm-input wm-hex-input"
                                                    />
                                                </div>
                                            </div>

                                            <div className="wm-field">
                                                <label className="wm-label">Border</label>
                                                <label className="wm-toggle-row is-compact">
                                                    <span>Box</span>
                                                    <input
                                                        type="checkbox"
                                                        checked={addNumberBorder}
                                                        onChange={(e) => setAddNumberBorder(e.target.checked)}
                                                        className="wm-switch-input"
                                                    />
                                                    <span className="wm-switch-track" />
                                                </label>
                                            </div>

                                            {files.length > 1 && multiNumberMode !== 'custom' && (
                                                <div className="wm-field wm-span-2">
                                                    <label className="wm-label">Multi-PDF Numbering</label>
                                                    <SmoothSelect
                                                        value={multiNumberMode}
                                                        onChange={setMultiNumberMode}
                                                        options={MULTI_NUMBER_OPTIONS}
                                                        ariaLabel="Multi-PDF Numbering Mode"
                                                    />
                                                </div>
                                            )}

                                            {files.length > 1 && multiNumberMode === 'custom' && (
                                                <div className="wm-field wm-span-2">
                                                    <label className="wm-label">Per-PDF Start Number</label>
                                                    <div className="wm-per-pdf-list">
                                                        {files.map((file) => {
                                                            const isPreviewed = file.id === activePreviewFile?.id;
                                                            return (
                                                                <div
                                                                    key={file.id}
                                                                    className={`wm-per-pdf-row ${isPreviewed ? 'is-active' : ''}`}
                                                                    onClick={() => {
                                                                        setPreviewFileId(file.id);
                                                                        setPreviewPageNum(1);
                                                                    }}
                                                                >
                                                                    <input
                                                                        type="checkbox"
                                                                        checked={file.numberEnabled !== false}
                                                                        onClick={(e) => e.stopPropagation()}
                                                                        onChange={(e) =>
                                                                            updateFileNumberSetting(file.id, {
                                                                                numberEnabled: e.target.checked
                                                                            })
                                                                        }
                                                                        className="wm-per-pdf-check"
                                                                        title="Enable page numbers for this PDF"
                                                                    />
                                                                    <span className="wm-per-pdf-name" title={file.name}>
                                                                        {file.name}
                                                                    </span>
                                                                    <input
                                                                        type="number"
                                                                        min="1"
                                                                        disabled={file.numberEnabled === false}
                                                                        value={file.numberStart ?? 1}
                                                                        onClick={(e) => e.stopPropagation()}
                                                                        onChange={(e) =>
                                                                            updateFileNumberSetting(file.id, {
                                                                                numberStart: Math.max(1, parseInt(e.target.value, 10) || 1)
                                                                            })
                                                                        }
                                                                        className="wm-input wm-per-pdf-start"
                                                                        aria-label={`Starting page for ${file.name}`}
                                                                    />
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Output Options */}
                            <div className="wm-output-section">
                                <div className="wm-output-grid">
                                    <div className="wm-field">
                                        <label className="wm-label">Pages</label>
                                        <SmoothSelect
                                            value={pageFilterMode}
                                            onChange={setPageFilterMode}
                                            options={PAGE_FILTER_OPTIONS}
                                            ariaLabel="Apply To Pages"
                                        />
                                    </div>

                                    <div className="wm-field">
                                        <label className="wm-label">Filename</label>
                                        <div className="wm-suffix-group">
                                            <input
                                                type="text"
                                                value={outputName}
                                                onChange={(e) => setOutputName(e.target.value)}
                                                placeholder="watermarked"
                                                className="wm-input wm-suffix-input"
                                            />
                                            <span className="wm-suffix-tag">
                                                {files.length > 1 ? '.zip' : '.pdf'}
                                            </span>
                                        </div>
                                    </div>

                                    {pageFilterMode === 'custom' && (
                                        <div className="wm-field wm-span-2">
                                            <input
                                                type="text"
                                                value={customPageRange}
                                                onChange={(e) => setCustomPageRange(e.target.value)}
                                                placeholder="e.g. 1-3, 5, 8"
                                                className="wm-input"
                                            />
                                        </div>
                                    )}
                                </div>

                                <button
                                    type="button"
                                    className="wm-primary-btn"
                                    onClick={handleApplyWatermark}
                                    disabled={processing || files.length === 0}
                                >
                                    {processing ? (
                                        <RotateCw className="spin" size={15} />
                                    ) : (
                                        <>
                                            <Download size={15} />
                                            <span>Apply &amp; Download</span>
                                        </>
                                    )}
                                </button>

                                {files.length > 0 && (
                                    <ToolChainActions
                                        currentToolId="pdf-watermark"
                                        fileCount={files.length}
                                        disabled={processing || files.length === 0}
                                        title="Apply & send to"
                                        onPrepareFiles={() => handleApplyWatermark({ skipDownload: true })}
                                    />
                                )}
                            </div>
                        </div>
                    </aside>
                </div>
            )}

            {/* Creative Upload Progress Visual Overlay */}
            {uploading && createPortal(
                <div className="wm-modal-overlay">
                    <div className="wm-upload-card">
                        <div className="wm-upload-visual">
                            <svg className="wm-progress-ring" viewBox="0 0 100 100" aria-hidden="true">
                                <defs>
                                    <linearGradient id="wmRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                                        <stop offset="0%" stopColor="#8b5cf6" />
                                        <stop offset="100%" stopColor="#6366f1" />
                                    </linearGradient>
                                </defs>
                                <circle cx="50" cy="50" r={ringRadius} className="wm-ring-bg" />
                                <circle
                                    cx="50"
                                    cy="50"
                                    r={ringRadius}
                                    className="wm-ring-fill"
                                    stroke="url(#wmRingGrad)"
                                    strokeDasharray={ringCircumference}
                                    strokeDashoffset={ringOffset}
                                />
                            </svg>

                            <div className="wm-scan-doc">
                                <div className="wm-scan-lines">
                                    <span />
                                    <span className="short" />
                                    <span />
                                </div>
                                <div className={`wm-scan-seal ${uploadProgress >= 60 ? 'is-stamped' : ''}`}>
                                    {uploadStep === 'done' ? <Check size={12} strokeWidth={3} /> : 'PDF'}
                                </div>
                                <div className="wm-scan-beam" />
                            </div>
                        </div>

                        <div className="wm-upload-badge-row">
                            <span className="wm-upload-count">
                                File {uploadMeta.current} of {uploadMeta.total}
                            </span>
                            {uploadMeta.fileSize > 0 && (
                                <span className="wm-upload-size">{formatBytes(uploadMeta.fileSize)}</span>
                            )}
                        </div>

                        <h3 className="wm-upload-title">
                            {uploadStep === 'done' ? 'Ready to Edit' : 'Preparing Document'}
                        </h3>
                        <p className="wm-upload-status">{uploadStatus}</p>

                        <div className="wm-depth-progress-wrap">
                            <div className="wm-depth-progress-track">
                                <div className="wm-depth-progress-fill" style={{ width: `${uploadProgress}%` }}>
                                    <span className="wm-depth-progress-glow" />
                                </div>
                            </div>
                            <span className="wm-depth-progress-pct">{uploadProgress}%</span>
                        </div>

                        <div className="wm-upload-stages">
                            {uploadStages.map((st, idx) => {
                                const isDone = idx < activeStageIndex;
                                const isCurrent = idx === activeStageIndex;
                                return (
                                    <div
                                        key={st.key}
                                        className={`wm-stage-pill ${isDone ? 'is-done' : ''} ${isCurrent ? 'is-current' : ''}`}
                                    >
                                        <span className="wm-stage-dot">
                                            {isDone ? <Check size={10} strokeWidth={3} /> : idx + 1}
                                        </span>
                                        <span>{st.label}</span>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {error && createPortal(
                <div className="error-toast pop-in">
                    <AlertCircle color="#ef4444" size={20} />
                    <span>{error}</span>
                    <button onClick={() => setError(null)} className="toast-close-btn"><X size={18} /></button>
                </div>,
                document.body
            )}

            {success && createPortal(
                <div className="success-toast pop-in">
                    <Check color="#10b981" size={20} />
                    <span>{success}</span>
                </div>,
                document.body
            )}

            {processing && createPortal(
                <div className="wm-modal-overlay">
                    <div className="wm-upload-card">
                        <div className="wm-modal-spinner">
                            <Sparkles size={22} />
                        </div>
                        <h3 className="wm-upload-title">Applying Watermark</h3>
                        <p className="wm-upload-status">{processStatus}</p>
                        <div className="wm-depth-progress-wrap">
                            <div className="wm-depth-progress-track">
                                <div className="wm-depth-progress-fill" style={{ width: `${processProgress}%` }}>
                                    <span className="wm-depth-progress-glow" />
                                </div>
                            </div>
                            <span className="wm-depth-progress-pct">{processProgress}%</span>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            <style>{`
                .wm-page {
                    width: 100%;
                    padding: 0.85rem 1.5rem 2.5rem;
                    box-sizing: border-box;
                    --wm-depth-raised: 6px 6px 14px rgba(163, 177, 198, 0.28),
                                       -6px -6px 14px rgba(255, 255, 255, 0.95);
                    --wm-depth-raised-sm: 3px 3px 8px rgba(163, 177, 198, 0.26),
                                          -3px -3px 8px rgba(255, 255, 255, 0.95);
                    --wm-depth-inset: inset 3px 3px 7px rgba(163, 177, 198, 0.28),
                                      inset -3px -3px 7px rgba(255, 255, 255, 0.9);
                    --wm-depth-inset-lg: inset 5px 5px 12px rgba(163, 177, 198, 0.34),
                                         inset -5px -5px 12px rgba(255, 255, 255, 0.95);
                }

                /* Full-Width Header with Bare Icons */
                .wm-header {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    height: 46px;
                    padding: 0 0.85rem;
                    background: linear-gradient(145deg, #ffffff 0%, #f8fafc 100%);
                    border: 1px solid rgba(255, 255, 255, 0.9);
                    border-radius: 12px;
                    box-shadow: var(--wm-depth-raised);
                    margin-bottom: 1rem;
                }
                .wm-header-left {
                    display: flex;
                    align-items: center;
                    gap: 0.55rem;
                }
                .wm-bare-icon-btn {
                    width: 30px;
                    height: 30px;
                    border-radius: 50%;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    color: #475569;
                    background: transparent;
                    border: none;
                    cursor: pointer;
                    transition: background 0.15s, color 0.15s;
                    flex-shrink: 0;
                }
                .wm-bare-icon-btn:hover {
                    background: rgba(15, 23, 42, 0.05);
                    color: #0f172a;
                }
                .wm-header-brand {
                    display: flex;
                    align-items: center;
                    gap: 0.45rem;
                }
                .wm-brand-icon {
                    color: #7c3aed;
                    flex-shrink: 0;
                }
                .wm-title {
                    font-size: 0.96rem;
                    font-weight: 700;
                    color: #0f172a;
                    margin: 0;
                    line-height: 1.2;
                    letter-spacing: -0.01em;
                }
                .wm-clear-btn {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.3rem;
                    height: 30px;
                    padding: 0 0.65rem;
                    border-radius: 8px;
                    background: transparent;
                    color: #dc2626;
                    border: none;
                    font-size: 0.78rem;
                    font-weight: 600;
                    cursor: pointer;
                    transition: background 0.15s;
                }
                .wm-clear-btn:hover {
                    background: #fef2f2;
                }

                /* Empty State */
                .wm-empty-wrap {
                    width: 100%;
                    display: flex;
                    flex-direction: column;
                    gap: 1rem;
                }
                .wm-dropzone {
                    position: relative;
                    height: 220px;
                    border: 1.5px solid rgba(139, 92, 246, 0.22);
                    border-radius: 16px;
                    background: radial-gradient(circle at center, #ffffff 0%, #f8fafc 100%);
                    box-shadow: var(--wm-depth-inset-lg);
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    text-align: center;
                    padding: 1.5rem;
                    cursor: pointer;
                    overflow: hidden;
                    transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
                }
                .wm-dropzone::before {
                    content: '';
                    position: absolute;
                    inset: 12px;
                    border: 1.5px dashed rgba(139, 92, 246, 0.26);
                    border-radius: 11px;
                    pointer-events: none;
                    transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
                }
                .wm-dropzone:hover,
                .wm-dropzone.is-dragging {
                    border-color: rgba(139, 92, 246, 0.48);
                    background: radial-gradient(circle at center, #ffffff 0%, #f5f3ff 100%);
                }
                .wm-dropzone:hover::before,
                .wm-dropzone.is-dragging::before {
                    inset: 8px;
                    border-color: rgba(139, 92, 246, 0.52);
                }

                .wm-hero-emblem {
                    position: relative;
                    width: 82px;
                    height: 62px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    margin-bottom: 0.85rem;
                }
                .wm-paper-card {
                    position: absolute;
                    width: 34px;
                    height: 44px;
                    background: #ffffff;
                    border: 1px solid rgba(139, 92, 246, 0.16);
                    border-radius: 6px;
                    box-shadow: var(--wm-depth-raised-sm);
                    transition: transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
                    pointer-events: none;
                }
                .wm-paper-back {
                    left: 6px;
                    top: 8px;
                    transform: rotate(-11deg);
                    padding: 8px 6px;
                    display: flex;
                    flex-direction: column;
                    gap: 4px;
                }
                .wm-mini-line {
                    display: block;
                    height: 3px;
                    width: 100%;
                    border-radius: 2px;
                    background: #e2e8f0;
                }
                .wm-mini-line.short { width: 65%; }
                .wm-paper-front {
                    right: 6px;
                    top: 8px;
                    transform: rotate(11deg);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                }
                .wm-mini-stamp {
                    font-size: 0.65rem;
                    font-weight: 800;
                    color: #8b5cf6;
                    opacity: 0.7;
                    border: 1px solid rgba(139, 92, 246, 0.35);
                    border-radius: 3px;
                    padding: 1px 4px;
                    transform: rotate(-12deg);
                }
                .wm-dropzone:hover .wm-paper-back,
                .wm-dropzone.is-dragging .wm-paper-back {
                    transform: translate(-6px, -3px) rotate(-17deg);
                }
                .wm-dropzone:hover .wm-paper-front,
                .wm-dropzone.is-dragging .wm-paper-front {
                    transform: translate(6px, -3px) rotate(17deg);
                }
                .wm-dropzone-icon {
                    position: relative;
                    z-index: 2;
                    width: 46px;
                    height: 46px;
                    border-radius: 12px;
                    background: #ffffff;
                    color: #7c3aed;
                    border: 1px solid rgba(139, 92, 246, 0.16);
                    box-shadow: var(--wm-depth-raised);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    transition: transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1), color 0.2s;
                }
                .wm-dropzone:hover .wm-dropzone-icon,
                .wm-dropzone.is-dragging .wm-dropzone-icon {
                    transform: translateY(-4px) scale(1.05);
                    color: #6d28d9;
                }
                .wm-dropzone-title {
                    font-size: 1rem;
                    font-weight: 700;
                    color: #0f172a;
                    margin: 0 0 0.25rem 0;
                    line-height: 1.3;
                    position: relative;
                    z-index: 2;
                }
                .wm-dropzone-title span { color: #7c3aed; }
                .wm-dropzone-sub {
                    font-size: 0.8125rem;
                    color: #64748b;
                    margin: 0;
                    line-height: 1.4;
                    position: relative;
                    z-index: 2;
                }

                /* Capability Strip */
                .wm-capabilities {
                    display: grid;
                    grid-template-columns: repeat(3, 1fr);
                    gap: 1rem;
                }
                .wm-cap-item {
                    display: flex;
                    align-items: center;
                    gap: 0.75rem;
                    padding: 0.85rem 1.05rem;
                    background: linear-gradient(145deg, #ffffff 0%, #f8fafc 100%);
                    border: 1px solid rgba(255, 255, 255, 0.9);
                    border-radius: 13px;
                    box-shadow: var(--wm-depth-raised);
                    transition: transform 0.2s ease;
                }
                .wm-cap-item:hover { transform: translateY(-2px); }
                .wm-cap-bare-icon { flex-shrink: 0; }
                .wm-cap-bare-icon.is-purple { color: #7c3aed; }
                .wm-cap-bare-icon.is-blue { color: #2563eb; }
                .wm-cap-bare-icon.is-green { color: #059669; }
                .wm-cap-text { min-width: 0; }
                .wm-cap-text h3 {
                    font-size: 0.82rem;
                    font-weight: 700;
                    color: #0f172a;
                    margin: 0;
                    line-height: 1.25;
                }
                .wm-cap-text p {
                    font-size: 0.72rem;
                    color: #64748b;
                    margin: 0.1rem 0 0 0;
                    line-height: 1.25;
                }

                /* Studio Grid: Desktop 3-col, Mobile/Tablet Preview -> Docs -> Tools */
                .wm-workspace-grid {
                    display: grid;
                    grid-template-columns: 1fr;
                    gap: 0.85rem;
                    align-items: start;
                }
                .wm-preview-card { order: 1; }
                .wm-docs-card { order: 2; }
                .wm-sidebar { order: 3; }

                @media (min-width: 769px) and (max-width: 1099px) {
                    .wm-workspace-grid {
                        grid-template-columns: minmax(0, 1fr) 330px;
                    }
                    .wm-preview-card { order: 1; }
                    .wm-sidebar { order: 2; grid-row: span 2; }
                    .wm-docs-card { order: 3; }
                }
                @media (min-width: 1100px) {
                    .wm-workspace-grid {
                        grid-template-columns: 260px minmax(0, 1fr) 355px;
                        gap: 1rem;
                        align-items: stretch;
                    }
                    .wm-docs-card { order: 1; }
                    .wm-preview-card { order: 2; }
                    .wm-sidebar { order: 3; }
                }

                /* Shared Card with Depth */
                .wm-card {
                    background: linear-gradient(145deg, #ffffff 0%, #f8fafc 100%);
                    border: 1px solid rgba(255, 255, 255, 0.9);
                    border-radius: 13px;
                    box-shadow: var(--wm-depth-raised);
                    overflow: hidden;
                }
                .wm-card.is-dragging {
                    border-color: #8b5cf6;
                    box-shadow: 0 0 0 3px rgba(139, 92, 246, 0.15), var(--wm-depth-raised);
                }
                .wm-card-header {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.6rem;
                    padding: 0.55rem 0.85rem;
                    border-bottom: 1px solid rgba(226, 232, 240, 0.7);
                }
                .wm-card-title {
                    font-size: 0.8rem;
                    font-weight: 700;
                    color: #0f172a;
                    flex-shrink: 0;
                }

                /* Documents Rail */
                .wm-docs-card {
                    display: flex;
                    flex-direction: column;
                }
                .wm-add-btn {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.25rem;
                    height: 26px;
                    padding: 0 0.5rem;
                    border-radius: 7px;
                    background: transparent;
                    color: #7c3aed;
                    border: none;
                    font-size: 0.75rem;
                    font-weight: 600;
                    cursor: pointer;
                    flex-shrink: 0;
                    transition: background 0.15s;
                }
                .wm-add-btn:hover { background: #f5f3ff; }
                .wm-file-list {
                    display: flex;
                    flex-direction: column;
                    flex: 1;
                    max-height: 440px;
                    overflow-y: auto;
                }
                .wm-file-row {
                    display: flex;
                    align-items: center;
                    gap: 0.55rem;
                    padding: 0.6rem 0.85rem;
                    border-bottom: 1px solid rgba(226, 232, 240, 0.6);
                    cursor: pointer;
                    transition: background 0.15s;
                }
                .wm-file-row:last-child { border-bottom: none; }
                .wm-file-row:hover { background: rgba(248, 250, 252, 0.9); }
                .wm-file-row.is-active {
                    background: #faf5ff;
                    box-shadow: inset 3px 0 0 #8b5cf6;
                }
                .wm-file-bare-icon {
                    color: #7c3aed;
                    flex-shrink: 0;
                }
                .wm-file-info {
                    flex: 1;
                    min-width: 0;
                }
                .wm-file-name {
                    font-size: 0.78rem;
                    font-weight: 600;
                    color: #0f172a;
                    margin: 0;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }
                .wm-file-meta {
                    font-size: 0.68rem;
                    color: #64748b;
                    margin: 0.1rem 0 0 0;
                }
                .wm-file-remove {
                    width: 24px;
                    height: 24px;
                    border-radius: 6px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    color: #94a3b8;
                    background: transparent;
                    border: none;
                    cursor: pointer;
                    flex-shrink: 0;
                    transition: background 0.15s, color 0.15s;
                }
                .wm-file-remove:hover {
                    background: #fee2e2;
                    color: #dc2626;
                }

                /* Center Preview Card */
                .wm-preview-card {
                    display: flex;
                    flex-direction: column;
                }
                .wm-preview-head-left {
                    display: flex;
                    align-items: center;
                    gap: 0.45rem;
                    min-width: 0;
                    flex: 1;
                }
                .wm-pill-meta {
                    font-size: 0.68rem;
                    font-weight: 600;
                    color: #64748b;
                    background: #f1f5f9;
                    box-shadow: var(--wm-depth-inset);
                    padding: 0.16rem 0.5rem;
                    border-radius: 999px;
                    max-width: 180px;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }
                .wm-skip-pill {
                    font-size: 0.64rem;
                    font-weight: 600;
                    color: #b45309;
                    background: #fef3c7;
                    padding: 0.14rem 0.45rem;
                    border-radius: 999px;
                    flex-shrink: 0;
                }
                .wm-page-stepper {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.2rem;
                    background: #f1f5f9;
                    box-shadow: var(--wm-depth-inset);
                    padding: 2px 4px;
                    border-radius: 999px;
                    flex-shrink: 0;
                }
                .wm-step-btn {
                    width: 22px;
                    height: 22px;
                    border-radius: 50%;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    color: #475569;
                    background: transparent;
                    border: none;
                    cursor: pointer;
                    transition: background 0.15s, color 0.15s;
                }
                .wm-step-btn:hover:not(:disabled) {
                    background: #ffffff;
                    color: #0f172a;
                }
                .wm-step-btn:disabled {
                    opacity: 0.35;
                    cursor: not-allowed;
                }
                .wm-step-label {
                    font-size: 0.68rem;
                    font-weight: 700;
                    color: #334155;
                    padding: 0 0.25rem;
                    font-variant-numeric: tabular-nums;
                    white-space: nowrap;
                }

                .wm-preview-stage {
                    position: relative;
                    flex: 1;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    background: #eef2f6;
                    box-shadow: var(--wm-depth-inset-lg);
                    min-height: 410px;
                    padding: 1.15rem 2.75rem;
                    touch-action: pan-y;
                    user-select: none;
                }
                .wm-stage-arrow {
                    position: absolute;
                    top: 50%;
                    transform: translateY(-50%);
                    width: 34px;
                    height: 34px;
                    border-radius: 50%;
                    background: rgba(255, 255, 255, 0.92);
                    border: 1px solid rgba(255, 255, 255, 0.95);
                    box-shadow: var(--wm-depth-raised-sm);
                    color: #334155;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    z-index: 15;
                    transition: all 0.16s ease;
                }
                .wm-stage-arrow.prev { left: 0.65rem; }
                .wm-stage-arrow.next { right: 0.65rem; }
                .wm-stage-arrow:hover:not(:disabled) {
                    background: #ffffff;
                    color: #7c3aed;
                    transform: translateY(-50%) scale(1.06);
                }
                .wm-stage-arrow:disabled {
                    opacity: 0.3;
                    cursor: not-allowed;
                    box-shadow: none;
                }

                .wm-preview-state {
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    gap: 0.45rem;
                    color: #64748b;
                    font-size: 0.78rem;
                    font-weight: 600;
                }
                /* Sharp paper corners — zero border radius */
                .wm-preview-page {
                    position: relative;
                    display: inline-block;
                    max-width: 100%;
                    background: #ffffff;
                    box-shadow: 0 10px 28px rgba(15, 23, 42, 0.16), 0 2px 6px rgba(15, 23, 42, 0.08);
                    border-radius: 0px;
                    overflow: hidden;
                }
                .wm-preview-img {
                    display: block;
                    max-width: 100%;
                    max-height: 420px;
                    width: auto;
                    height: auto;
                    border-radius: 0px;
                    user-select: none;
                    pointer-events: none;
                }

                /* Right Controls Sidebar */
                .wm-sidebar {
                    position: relative;
                    z-index: 20;
                }
                .wm-sidebar-card {
                    padding: 0.9rem;
                    overflow: visible;
                    height: 100%;
                    display: flex;
                    flex-direction: column;
                    box-sizing: border-box;
                }
                .wm-panel { flex: 1; }
                .wm-tabs {
                    display: grid;
                    grid-template-columns: 1fr 1fr;
                    gap: 4px;
                    padding: 3px;
                    background: #eef2f6;
                    box-shadow: var(--wm-depth-inset);
                    border-radius: 10px;
                    margin-bottom: 0.8rem;
                }
                .wm-tab-btn {
                    height: 31px;
                    border: none;
                    border-radius: 7px;
                    background: transparent;
                    color: #64748b;
                    font-size: 0.76rem;
                    font-weight: 600;
                    cursor: pointer;
                    transition: all 0.18s;
                }
                .wm-tab-btn.is-active {
                    background: #ffffff;
                    color: #0f172a;
                    box-shadow: var(--wm-depth-raised-sm);
                }

                .wm-type-switch {
                    display: grid;
                    grid-template-columns: 1fr 1fr;
                    gap: 0.45rem;
                    margin-bottom: 0.75rem;
                }
                .wm-type-btn {
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    gap: 0.35rem;
                    height: 32px;
                    border-radius: 8px;
                    border: 1px solid rgba(255, 255, 255, 0.85);
                    background: #f8fafc;
                    box-shadow: var(--wm-depth-raised-sm);
                    color: #64748b;
                    font-size: 0.76rem;
                    font-weight: 600;
                    cursor: pointer;
                    transition: all 0.18s;
                }
                .wm-type-btn.is-active {
                    border-color: rgba(139, 92, 246, 0.35);
                    background: #f5f3ff;
                    color: #6d28d9;
                    box-shadow: var(--wm-depth-inset);
                }

                .wm-form-grid {
                    display: grid;
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                    gap: 0.65rem;
                }
                .wm-output-grid {
                    display: grid;
                    grid-template-columns: 0.85fr 1.15fr;
                    gap: 0.65rem;
                }
                .wm-field {
                    display: flex;
                    flex-direction: column;
                    gap: 0.28rem;
                    min-width: 0;
                }
                .wm-span-2 { grid-column: span 2; }
                .wm-label {
                    font-size: 0.69rem;
                    font-weight: 600;
                    color: #475569;
                }
                .wm-input {
                    width: 100%;
                    height: 34px;
                    padding: 0 0.6rem;
                    border: 1px solid rgba(226, 232, 240, 0.6);
                    border-radius: 8px;
                    background: #f8fafc;
                    box-shadow: var(--wm-depth-inset);
                    color: #0f172a;
                    font-size: 0.78rem;
                    font-weight: 500;
                    outline: none;
                    transition: border-color 0.15s, background 0.15s, box-shadow 0.15s;
                    box-sizing: border-box;
                }
                .wm-input:focus {
                    border-color: #8b5cf6;
                    background: #ffffff;
                    box-shadow: var(--wm-depth-inset), 0 0 0 2px rgba(139, 92, 246, 0.14);
                }

                /* Smooth Custom Filter Dropdown UI */
                .wm-dropdown {
                    position: relative;
                    width: 100%;
                }
                .wm-dropdown-trigger {
                    width: 100%;
                    height: 34px;
                    padding: 0 0.55rem 0 0.65rem;
                    border: 1px solid rgba(226, 232, 240, 0.65);
                    border-radius: 8px;
                    background: #f8fafc;
                    box-shadow: var(--wm-depth-inset);
                    color: #0f172a;
                    font-size: 0.78rem;
                    font-weight: 500;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.35rem;
                    cursor: pointer;
                    transition: border-color 0.15s, background 0.15s, box-shadow 0.15s;
                    box-sizing: border-box;
                }
                .wm-dropdown-trigger:hover {
                    background: #ffffff;
                    border-color: rgba(139, 92, 246, 0.35);
                }
                .wm-dropdown.is-open .wm-dropdown-trigger {
                    border-color: #8b5cf6;
                    background: #ffffff;
                    box-shadow: var(--wm-depth-inset), 0 0 0 2px rgba(139, 92, 246, 0.14);
                }
                .wm-dropdown-value {
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    min-width: 0;
                    text-align: left;
                }
                .wm-dropdown-chevron {
                    color: #64748b;
                    flex-shrink: 0;
                    transition: transform 0.2s cubic-bezier(0.4, 0, 0.2, 1), color 0.15s;
                }
                .wm-dropdown.is-open .wm-dropdown-chevron {
                    transform: rotate(180deg);
                    color: #7c3aed;
                }
                .wm-dropdown-menu {
                    position: absolute;
                    top: calc(100% + 5px);
                    left: 0;
                    min-width: max(100%, 170px);
                    padding: 4px;
                    background: #ffffff;
                    border: 1px solid rgba(226, 232, 240, 0.9);
                    border-radius: 10px;
                    box-shadow: 0 12px 28px rgba(15, 23, 42, 0.12), 0 2px 6px rgba(15, 23, 42, 0.06);
                    z-index: 80;
                    display: flex;
                    flex-direction: column;
                    gap: 2px;
                    transform-origin: top center;
                    animation: wmDropReveal 0.16s cubic-bezier(0.16, 1, 0.3, 1);
                }
                @keyframes wmDropReveal {
                    from { opacity: 0; transform: translateY(-4px) scale(0.97); }
                    to { opacity: 1; transform: translateY(0) scale(1); }
                }
                .wm-dropdown-item {
                    width: 100%;
                    padding: 0.42rem 0.55rem;
                    border: none;
                    border-radius: 7px;
                    background: transparent;
                    color: #334155;
                    font-size: 0.76rem;
                    font-weight: 500;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.4rem;
                    cursor: pointer;
                    text-align: left;
                    transition: background 0.12s, color 0.12s;
                }
                .wm-dropdown-item:hover {
                    background: #f8fafc;
                    color: #0f172a;
                }
                .wm-dropdown-item.is-selected {
                    background: #f5f3ff;
                    color: #6d28d9;
                    font-weight: 600;
                }
                .wm-dropdown-item-label {
                    flex: 1;
                    min-width: 0;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }
                .wm-dropdown-item-hint {
                    font-size: 0.66rem;
                    color: #94a3b8;
                    font-weight: 500;
                    flex-shrink: 0;
                }
                .wm-dropdown-item.is-selected .wm-dropdown-item-hint { color: #8b5cf6; }
                .wm-dropdown-check { color: #7c3aed; flex-shrink: 0; }

                /* Per-PDF Custom Numbering List */
                .wm-per-pdf-list {
                    display: flex;
                    flex-direction: column;
                    gap: 0.35rem;
                    max-height: 112px;
                    overflow-y: auto;
                    padding: 0.35rem;
                    background: #f1f5f9;
                    box-shadow: var(--wm-depth-inset);
                    border-radius: 9px;
                }
                .wm-per-pdf-row {
                    display: flex;
                    align-items: center;
                    gap: 0.45rem;
                    padding: 0.3rem 0.45rem;
                    background: #ffffff;
                    border-radius: 7px;
                    border: 1px solid transparent;
                    cursor: pointer;
                    transition: border-color 0.15s, background 0.15s;
                }
                .wm-per-pdf-row.is-active {
                    border-color: rgba(139, 92, 246, 0.4);
                    background: #faf5ff;
                }
                .wm-per-pdf-check {
                    width: 14px;
                    height: 14px;
                    accent-color: #7c3aed;
                    cursor: pointer;
                    flex-shrink: 0;
                }
                .wm-per-pdf-name {
                    flex: 1;
                    min-width: 0;
                    font-size: 0.72rem;
                    font-weight: 600;
                    color: #0f172a;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }
                .wm-per-pdf-start {
                    width: 54px;
                    height: 26px;
                    padding: 0 0.35rem;
                    font-size: 0.72rem;
                    text-align: center;
                    flex-shrink: 0;
                }

                .wm-color-row {
                    display: flex;
                    align-items: center;
                    gap: 0.4rem;
                }
                .wm-color-swatch {
                    width: 34px;
                    height: 34px;
                    padding: 2px;
                    border: 1px solid rgba(255, 255, 255, 0.9);
                    border-radius: 8px;
                    background: #ffffff;
                    box-shadow: var(--wm-depth-raised-sm);
                    cursor: pointer;
                    flex-shrink: 0;
                }
                .wm-hex-input {
                    text-transform: uppercase;
                    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
                    font-size: 0.72rem;
                    padding: 0 0.45rem;
                }

                .wm-range-head {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                }
                .wm-range-val {
                    font-size: 0.69rem;
                    font-weight: 600;
                    color: #0f172a;
                    font-variant-numeric: tabular-nums;
                }
                .wm-range {
                    width: 100%;
                    height: 18px;
                    margin: 0;
                    accent-color: #7c3aed;
                    cursor: pointer;
                }

                /* Logo Picker */
                .wm-logo-picker {
                    height: 48px;
                    border: 1.5px dashed rgba(139, 92, 246, 0.3);
                    border-radius: 8px;
                    background: #f8fafc;
                    box-shadow: var(--wm-depth-inset);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    padding: 0 0.65rem;
                    cursor: pointer;
                    transition: border-color 0.15s, background 0.15s;
                }
                .wm-logo-picker:hover {
                    border-color: #8b5cf6;
                    background: #faf5ff;
                }
                .wm-logo-placeholder {
                    font-size: 0.75rem;
                    font-weight: 500;
                    color: #64748b;
                }
                .wm-logo-preview-row {
                    display: flex;
                    align-items: center;
                    gap: 0.5rem;
                    width: 100%;
                    min-width: 0;
                }
                .wm-logo-thumb {
                    width: 30px;
                    height: 30px;
                    object-fit: contain;
                    border-radius: 5px;
                    background: #ffffff;
                    box-shadow: var(--wm-depth-raised-sm);
                    flex-shrink: 0;
                }
                .wm-logo-name {
                    font-size: 0.74rem;
                    font-weight: 600;
                    color: #0f172a;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }

                /* Toggle Switch */
                .wm-toggle-row {
                    position: relative;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    padding: 0.48rem 0.65rem;
                    background: #f8fafc;
                    border: 1px solid rgba(255, 255, 255, 0.9);
                    box-shadow: var(--wm-depth-raised-sm);
                    border-radius: 8px;
                    cursor: pointer;
                    font-size: 0.76rem;
                    font-weight: 600;
                    color: #0f172a;
                }
                .wm-toggle-row.is-compact {
                    height: 34px;
                    padding: 0 0.6rem;
                }
                .wm-switch-input {
                    position: absolute;
                    opacity: 0;
                    width: 0;
                    height: 0;
                }
                .wm-switch-track {
                    position: relative;
                    width: 32px;
                    height: 18px;
                    border-radius: 999px;
                    background: #cbd5e1;
                    box-shadow: inset 1px 1px 3px rgba(0, 0, 0, 0.15);
                    transition: background 0.2s;
                    flex-shrink: 0;
                }
                .wm-switch-track::after {
                    content: '';
                    position: absolute;
                    top: 2px;
                    left: 2px;
                    width: 14px;
                    height: 14px;
                    border-radius: 50%;
                    background: #ffffff;
                    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
                    transition: transform 0.2s;
                }
                .wm-switch-input:checked + .wm-switch-track { background: #7c3aed; }
                .wm-switch-input:checked + .wm-switch-track::after { transform: translateX(14px); }

                /* Output Section */
                .wm-output-section {
                    margin-top: 0.85rem;
                    padding-top: 0.85rem;
                    border-top: 1px solid rgba(226, 232, 240, 0.8);
                }
                .wm-suffix-group {
                    display: flex;
                    align-items: center;
                    height: 34px;
                    border: 1px solid rgba(226, 232, 240, 0.6);
                    border-radius: 8px;
                    background: #f8fafc;
                    box-shadow: var(--wm-depth-inset);
                    overflow: hidden;
                }
                .wm-suffix-group:focus-within {
                    border-color: #8b5cf6;
                    background: #ffffff;
                    box-shadow: var(--wm-depth-inset), 0 0 0 2px rgba(139, 92, 246, 0.14);
                }
                .wm-suffix-input {
                    border: none !important;
                    background: transparent !important;
                    box-shadow: none !important;
                    height: 100%;
                    border-radius: 0;
                }
                .wm-suffix-tag {
                    padding: 0 0.45rem;
                    height: 100%;
                    display: flex;
                    align-items: center;
                    background: #eef2f6;
                    border-left: 1px solid rgba(226, 232, 240, 0.8);
                    font-size: 0.7rem;
                    font-weight: 600;
                    color: #64748b;
                    flex-shrink: 0;
                }

                .wm-primary-btn {
                    margin-top: 0.8rem;
                    width: 100%;
                    height: 40px;
                    border-radius: 10px;
                    border: none;
                    background: linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%);
                    color: #ffffff;
                    font-size: 0.82rem;
                    font-weight: 600;
                    box-shadow: 0 5px 15px rgba(124, 58, 237, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.25);
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    gap: 0.45rem;
                    cursor: pointer;
                    transition: all 0.2s ease;
                }
                .wm-primary-btn:hover:not(:disabled) {
                    background: linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%);
                    box-shadow: 0 8px 22px rgba(124, 58, 237, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.3);
                    transform: translateY(-1px);
                }
                .wm-primary-btn:disabled {
                    background: #cbd5e1;
                    color: #64748b;
                    box-shadow: none;
                    cursor: not-allowed;
                }

                /* Creative Upload Progress Modal */
                .wm-modal-overlay {
                    position: fixed;
                    inset: 0;
                    background: rgba(15, 23, 42, 0.52);
                    backdrop-filter: blur(8px);
                    -webkit-backdrop-filter: blur(8px);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    padding: 1rem;
                    z-index: 200000;
                    animation: wmFadeIn 0.18s ease-out;
                }
                @keyframes wmFadeIn {
                    from { opacity: 0; }
                    to { opacity: 1; }
                }
                .wm-upload-card {
                    width: 100%;
                    max-width: 370px;
                    background: linear-gradient(145deg, #ffffff 0%, #f8fafc 100%);
                    border: 1px solid rgba(255, 255, 255, 0.95);
                    border-radius: 20px;
                    padding: 1.85rem 1.65rem 1.5rem;
                    text-align: center;
                    box-shadow: 0 24px 50px rgba(15, 23, 42, 0.22),
                                inset 0 1px 0 rgba(255, 255, 255, 1);
                }

                .wm-upload-visual {
                    position: relative;
                    width: 104px;
                    height: 104px;
                    margin: 0 auto 1.1rem;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                }
                .wm-progress-ring {
                    position: absolute;
                    inset: 0;
                    width: 100%;
                    height: 100%;
                    transform: rotate(-90deg);
                }
                .wm-ring-bg {
                    fill: none;
                    stroke: #e2e8f0;
                    stroke-width: 5;
                }
                .wm-ring-fill {
                    fill: none;
                    stroke-width: 5;
                    stroke-linecap: round;
                    transition: stroke-dashoffset 0.25s ease;
                    filter: drop-shadow(0 0 6px rgba(139, 92, 246, 0.35));
                }

                .wm-scan-doc {
                    position: relative;
                    width: 48px;
                    height: 60px;
                    background: #ffffff;
                    border: 1px solid rgba(139, 92, 246, 0.22);
                    border-radius: 7px;
                    box-shadow: 4px 4px 10px rgba(163, 177, 198, 0.35),
                                -3px -3px 8px rgba(255, 255, 255, 0.95);
                    padding: 10px 8px;
                    display: flex;
                    flex-direction: column;
                    justify-content: space-between;
                    overflow: hidden;
                }
                .wm-scan-lines {
                    display: flex;
                    flex-direction: column;
                    gap: 4px;
                }
                .wm-scan-lines span {
                    display: block;
                    height: 3px;
                    width: 100%;
                    background: #e2e8f0;
                    border-radius: 2px;
                }
                .wm-scan-lines span.short { width: 68%; }
                .wm-scan-seal {
                    align-self: center;
                    font-size: 0.56rem;
                    font-weight: 800;
                    letter-spacing: 0.04em;
                    color: #94a3b8;
                    border: 1px dashed #cbd5e1;
                    border-radius: 4px;
                    padding: 2px 5px;
                    transform: rotate(-8deg);
                    transition: all 0.25s ease;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                }
                .wm-scan-seal.is-stamped {
                    color: #7c3aed;
                    background: #f5f3ff;
                    border: 1px solid rgba(139, 92, 246, 0.45);
                    transform: rotate(-8deg) scale(1.06);
                }
                .wm-scan-beam {
                    position: absolute;
                    left: 0;
                    right: 0;
                    height: 3px;
                    background: linear-gradient(90deg, transparent, #8b5cf6, transparent);
                    box-shadow: 0 0 10px rgba(139, 92, 246, 0.75);
                    animation: wmScanSweep 1.35s ease-in-out infinite;
                }
                @keyframes wmScanSweep {
                    0% { top: 4px; opacity: 0.4; }
                    50% { top: calc(100% - 7px); opacity: 1; }
                    100% { top: 4px; opacity: 0.4; }
                }

                .wm-upload-badge-row {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 0.45rem;
                    margin-bottom: 0.55rem;
                }
                .wm-upload-count,
                .wm-upload-size {
                    font-size: 0.68rem;
                    font-weight: 700;
                    padding: 0.18rem 0.55rem;
                    border-radius: 999px;
                }
                .wm-upload-count { background: #f5f3ff; color: #7c3aed; }
                .wm-upload-size { background: #f1f5f9; color: #475569; }
                .wm-upload-title {
                    font-size: 1.02rem;
                    font-weight: 700;
                    color: #0f172a;
                    margin: 0 0 0.25rem 0;
                }
                .wm-upload-status {
                    font-size: 0.78rem;
                    color: #64748b;
                    margin: 0 0 1.15rem 0;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }

                .wm-depth-progress-wrap {
                    display: flex;
                    align-items: center;
                    gap: 0.65rem;
                }
                .wm-depth-progress-track {
                    flex: 1;
                    height: 10px;
                    background: #eef2f6;
                    border-radius: 999px;
                    box-shadow: inset 2px 2px 4px rgba(163, 177, 198, 0.35),
                                inset -2px -2px 4px rgba(255, 255, 255, 0.9);
                    overflow: hidden;
                    padding: 1.5px;
                }
                .wm-depth-progress-fill {
                    position: relative;
                    height: 100%;
                    border-radius: 999px;
                    background: linear-gradient(90deg, #8b5cf6 0%, #6366f1 100%);
                    transition: width 0.2s ease;
                    overflow: hidden;
                }
                .wm-depth-progress-glow {
                    position: absolute;
                    top: 0;
                    right: 0;
                    width: 18px;
                    height: 100%;
                    background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.65));
                }
                .wm-depth-progress-pct {
                    font-size: 0.78rem;
                    font-weight: 700;
                    color: #7c3aed;
                    min-width: 36px;
                    text-align: right;
                    font-variant-numeric: tabular-nums;
                }

                .wm-upload-stages {
                    margin-top: 1.15rem;
                    padding-top: 0.9rem;
                    border-top: 1px solid rgba(226, 232, 240, 0.8);
                    display: grid;
                    grid-template-columns: repeat(3, 1fr);
                    gap: 0.45rem;
                }
                .wm-stage-pill {
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    gap: 0.35rem;
                    padding: 0.35rem 0.45rem;
                    border-radius: 8px;
                    font-size: 0.7rem;
                    font-weight: 600;
                    color: #94a3b8;
                    background: #f8fafc;
                    box-shadow: inset 1px 1px 3px rgba(163, 177, 198, 0.2),
                                inset -1px -1px 3px rgba(255, 255, 255, 0.85);
                    transition: all 0.2s;
                }
                .wm-stage-dot {
                    width: 16px;
                    height: 16px;
                    border-radius: 50%;
                    background: #e2e8f0;
                    color: #64748b;
                    font-size: 0.62rem;
                    font-weight: 700;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                }
                .wm-stage-pill.is-current { color: #6d28d9; background: #f5f3ff; }
                .wm-stage-pill.is-current .wm-stage-dot { background: #7c3aed; color: #ffffff; }
                .wm-stage-pill.is-done { color: #059669; background: #ecfdf5; }
                .wm-stage-pill.is-done .wm-stage-dot { background: #10b981; color: #ffffff; }

                .wm-modal-spinner {
                    width: 50px;
                    height: 50px;
                    margin: 0 auto 1rem;
                    border-radius: 14px;
                    background: #f5f3ff;
                    color: #7c3aed;
                    box-shadow: 4px 4px 10px rgba(163, 177, 198, 0.3),
                                -4px -4px 10px rgba(255, 255, 255, 0.95);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                }

                .spin {
                    animation: wm-spin 1s linear infinite;
                }
                @keyframes wm-spin {
                    from { transform: rotate(0deg); }
                    to { transform: rotate(360deg); }
                }

                /* Tablet & Mobile Responsiveness */
                @media (max-width: 768px) {
                    .wm-page {
                        padding: 0.5rem 0.75rem 3rem;
                    }
                    .wm-header {
                        position: sticky;
                        top: 0.5rem;
                        z-index: 50;
                        height: 44px;
                        margin-bottom: 0.75rem;
                    }
                    .wm-title { font-size: 0.9rem; }
                    .wm-clear-btn span { display: none; }
                    .wm-clear-btn {
                        width: 30px;
                        padding: 0;
                        justify-content: center;
                    }
                    .wm-dropzone { height: 185px; }
                    .wm-capabilities {
                        grid-template-columns: 1fr;
                        gap: 0.55rem;
                    }
                    .wm-preview-stage {
                        min-height: 245px;
                        padding: 0.75rem 2.25rem;
                    }
                    .wm-preview-img {
                        max-height: 240px;
                    }
                    .wm-stage-arrow {
                        width: 28px;
                        height: 28px;
                    }
                    .wm-stage-arrow.prev { left: 0.35rem; }
                    .wm-stage-arrow.next { right: 0.35rem; }
                    .wm-pill-meta { max-width: 110px; }

                    /* Compact Documents strip shortly below Preview on mobile */
                    .wm-docs-card .wm-card-header {
                        padding: 0.45rem 0.75rem;
                    }
                    .wm-file-list {
                        max-height: 112px;
                    }
                    .wm-file-row {
                        padding: 0.42rem 0.75rem;
                    }
                }
            `}</style>
        </main>
    );
};

export default PdfWatermark;
