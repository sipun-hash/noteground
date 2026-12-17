import SEO from '../../components/SEO';
import { buildToolStructuredData } from '../../utils/seoSchemas';
import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { createPortal } from 'react-dom';
import {
    ChevronLeft, ChevronRight, X, Type, Image as ImageIcon, FileText,
    Check, AlertCircle, RotateCw, Hash, Download, Plus, Sparkles,
    ArrowRight, Eye, Minimize2, Lock, Unlock
} from 'lucide-react';
import JSZip from 'jszip';
import { StandardFonts, rgb } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import { configurePdfWorker } from '../../utils/pdfWorker';
import { loadEditablePdfDoc } from '../../utils/pdfLoadSafe';
import { measurePdfTextSafe, drawPdfTextSafe } from '../../utils/pdfTextSafe';
import {
    isPdfFile,
    formatBytesCompact,
    canvasToThumbnailUrl
} from '../../utils/pdfMergeHelpers';
import { consumeHandoffFiles, getChainTargets, setHandoffFiles } from '../../services/toolHandoffStore';

configurePdfWorker(pdfjsLib);

const FONT_OPTIONS = [
    { value: 'Helvetica', label: 'Helvetica' },
    { value: 'TimesRoman', label: 'Times Serif' },
    { value: 'Courier', label: 'Courier' }
];

const POSITION_OPTIONS = [
    { value: 'Top Left', label: 'Top L' },
    { value: 'Top Center', label: 'Top C' },
    { value: 'Top Right', label: 'Top R' },
    { value: 'Bottom Left', label: 'Bot L' },
    { value: 'Bottom Center', label: 'Bot C' },
    { value: 'Bottom Right', label: 'Bot R' }
];

const FORMAT_OPTIONS = [
    { value: 'Page X of Y', label: 'Page 1 of 5' },
    { value: 'Page 0X of 0Y', label: 'Page 01 of 05' },
    { value: 'X / Y', label: '1 / 5' },
    { value: '0X / 0Y', label: '01 / 05' },
    { value: 'X', label: '1' },
    { value: '0X', label: '01' }
];

const PAGE_FILTER_OPTIONS = [
    { value: 'all', label: 'All' },
    { value: 'odd', label: 'Odd' },
    { value: 'even', label: 'Even' },
    { value: 'custom', label: 'Range' }
];

const MULTI_NUMBER_OPTIONS = [
    { value: 'restart', label: 'Restart 1..N' },
    { value: 'continuous', label: 'Continuous' },
    { value: 'custom', label: 'Per PDF' }
];

const TOOL_CARD_META = {
    'pdf-viewer': { icon: Eye, desc: 'Read & annotate' },
    'pdf-compressor': { icon: Minimize2, desc: 'Reduce file size' },
    'pdf-protect': { icon: Lock, desc: 'Set password lock' },
    'pdf-unlock': { icon: Unlock, desc: 'Remove security' }
};

const PdfWatermark = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const fileInputRef = useRef(null);
    const imageInputRef = useRef(null);
    const previewImgRef = useRef(null);
    const previewCacheRef = useRef(new Map());
    const pdfDocCacheRef = useRef(new Map());
    const touchStartRef = useRef(null);
    const resultUrlRef = useRef(null);

    const [files, setFiles] = useState([]);
    const [uploading, setUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [uploadStatus, setUploadStatus] = useState('');

    const [processing, setProcessing] = useState(false);
    const [processProgress, setProcessProgress] = useState(0);
    const [processStatus, setProcessStatus] = useState('');
    const [error, setError] = useState(null);
    const [success, setSuccess] = useState(null);
    const [isDraggingOver, setIsDraggingOver] = useState(false);

    // Completion & tool handoff state
    const [completeResult, setCompleteResult] = useState(null);
    const [handoffBusyId, setHandoffBusyId] = useState(null);

    // Sidebar tabs
    const [activeTab, setActiveTab] = useState('watermark'); // 'watermark' | 'numbering'
    const [watermarkType, setWatermarkType] = useState('text'); // 'text' | 'image'

    // Text watermark config
    const [watermarkText, setWatermarkText] = useState('CONFIDENTIAL');
    const [watermarkFont, setWatermarkFont] = useState('Helvetica');
    const [watermarkSize, setWatermarkSize] = useState(48);
    const [watermarkColor, setWatermarkColor] = useState('#8b5cf6');
    const [watermarkRotation, setWatermarkRotation] = useState(45);
    const [watermarkOpacity, setWatermarkOpacity] = useState(0.22);

    // Logo watermark config
    const [imageWatermark, setImageWatermark] = useState(null);
    const [watermarkImageScale, setWatermarkImageScale] = useState(0.5);
    const [watermarkImageOpacity, setWatermarkImageOpacity] = useState(0.25);
    const [imagePreviewUrl, setImagePreviewUrl] = useState(null);

    // Page numbering config
    const [addPageNumbers, setAddPageNumbers] = useState(false);
    const [pageNumberPosition, setPageNumberPosition] = useState('Bottom Center');
    const [pageNumberFormat, setPageNumberFormat] = useState('Page X of Y');
    const [pageNumberSize, setPageNumberSize] = useState(11);
    const [pageNumberColor, setPageNumberColor] = useState('#475569');
    const [pageNumberStart, setPageNumberStart] = useState(1);
    const [addNumberBorder, setAddNumberBorder] = useState(false);
    const [multiNumberMode, setMultiNumberMode] = useState('restart');

    // Page range & output
    const [pageFilterMode, setPageFilterMode] = useState('all');
    const [customPageRange, setCustomPageRange] = useState('1-3');
    const [outputName, setOutputName] = useState('watermarked_document');

    const effectivePageRange = pageFilterMode === 'custom' ? customPageRange : pageFilterMode;

    // Live preview state
    const [previewData, setPreviewData] = useState(null);
    const [previewFileId, setPreviewFileId] = useState(null);
    const [previewPageNum, setPreviewPageNum] = useState(1);
    const [previewLoading, setPreviewLoading] = useState(false);
    const [previewScaleRatio, setPreviewScaleRatio] = useState(0.5);

    const activePreviewIndex = files.findIndex((f) => f.id === previewFileId);
    const activePreviewFile = activePreviewIndex >= 0 ? files[activePreviewIndex] : files[0];
    const resolvedPreviewFileIdx = activePreviewIndex >= 0 ? activePreviewIndex : 0;

    const revokeResultUrl = () => {
        if (resultUrlRef.current && typeof URL?.revokeObjectURL === 'function') {
            URL.revokeObjectURL(resultUrlRef.current);
            resultUrlRef.current = null;
        }
    };

    const clearCaches = useCallback(() => {
        if (typeof URL?.revokeObjectURL === 'function') {
            for (const entry of previewCacheRef.current.values()) {
                if (entry?.isObjectUrl && entry?.url) {
                    URL.revokeObjectURL(entry.url);
                }
            }
        }
        previewCacheRef.current.clear();

        for (const doc of pdfDocCacheRef.current.values()) {
            doc?.destroy?.();
        }
        pdfDocCacheRef.current.clear();
    }, []);

    useEffect(() => {
        return () => {
            if (imagePreviewUrl && typeof URL?.revokeObjectURL === 'function') {
                URL.revokeObjectURL(imagePreviewUrl);
            }
            revokeResultUrl();
            clearCaches();
        };
    }, [imagePreviewUrl, clearCaches]);

    // Render cached PDF.js page cleanly reusing cached PDFDocumentProxy
    const loadPreviewPage = async (fileObj, pageNumber = 1) => {
        try {
            let pdf = pdfDocCacheRef.current.get(fileObj.id);
            if (!pdf) {
                pdf = await pdfjsLib.getDocument({ data: fileObj.bytes.slice(0) }).promise;
                pdfDocCacheRef.current.set(fileObj.id, pdf);
            }

            const safePage = Math.min(Math.max(1, pageNumber), pdf.numPages);
            const page = await pdf.getPage(safePage);
            const baseViewport = page.getViewport({ scale: 1 });
            const scale = Math.min(1.5, Math.max(0.9, 760 / Math.max(1, baseViewport.width)));
            const viewport = page.getViewport({ scale });

            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(viewport.width));
            canvas.height = Math.max(1, Math.round(viewport.height));
            const ctx = canvas.getContext('2d', { alpha: false });
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            await page.render({ canvasContext: ctx, viewport }).promise;
            page.cleanup?.();

            const { url, isObjectUrl } = await canvasToThumbnailUrl(canvas);
            return {
                url,
                isObjectUrl,
                width: canvas.width,
                height: canvas.height,
                ptWidth: baseViewport.width,
                ptHeight: baseViewport.height,
                pageNumber: safePage
            };
        } catch (err) {
            console.error('Preview render failed:', err);
            return null;
        }
    };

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

    useEffect(() => {
        if (files.length === 0) {
            setPreviewData(null);
            setPreviewFileId(null);
            setPreviewPageNum(1);
            return undefined;
        }

        const targetFile = files.find((f) => f.id === previewFileId) || files[0];
        if (targetFile.id !== previewFileId) {
            setPreviewFileId(targetFile.id);
            setPreviewPageNum(1);
            return undefined;
        }

        const safePage = Math.min(Math.max(1, previewPageNum), targetFile.pageCount || 1);
        if (safePage !== previewPageNum) {
            setPreviewPageNum(safePage);
            return undefined;
        }

        const cacheKey = `${targetFile.id}:${safePage}`;
        const cached = previewCacheRef.current.get(cacheKey);
        if (cached) {
            setPreviewData(cached);
            setPreviewLoading(false);
            return undefined;
        }

        let cancelled = false;
        setPreviewLoading(true);
        loadPreviewPage(targetFile, safePage).then((data) => {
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

    useEffect(() => {
        if (!activePreviewFile || activePreviewFile.pageCount <= 1) return undefined;
        const handleKeyDown = (e) => {
            const tag = document.activeElement?.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
            if (e.key === 'ArrowLeft') setPreviewPageNum((prev) => Math.max(1, prev - 1));
            else if (e.key === 'ArrowRight') setPreviewPageNum((prev) => Math.min(activePreviewFile.pageCount, prev + 1));
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [activePreviewFile]);

    const goToPrevPage = () => setPreviewPageNum((prev) => Math.max(1, prev - 1));
    const goToNextPage = () => {
        if (!activePreviewFile) return;
        setPreviewPageNum((prev) => Math.min(activePreviewFile.pageCount, prev + 1));
    };

    const handlePreviewTouchStart = (e) => {
        if (e.touches.length !== 1) return;
        touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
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

    const processSelectedFiles = async (selectedFiles) => {
        if (!selectedFiles || selectedFiles.length === 0) return;

        const validCandidates = selectedFiles.filter((f) => {
            const valid = isPdfFile(f);
            if (!valid) {
                setError(`"${f.name}" is not a PDF.`);
                setTimeout(() => setError(null), 3000);
            }
            return valid;
        });

        if (validCandidates.length === 0) {
            if (fileInputRef.current) fileInputRef.current.value = '';
            return;
        }

        setCompleteResult(null);
        setUploading(true);
        setUploadProgress(8);
        setUploadStatus(`Reading ${validCandidates[0].name}...`);

        const newFiles = [];
        for (let i = 0; i < validCandidates.length; i++) {
            const file = validCandidates[i];
            setUploadStatus(`Loading ${file.name}...`);
            try {
                const arrayBuffer = await file.arrayBuffer();
                const bytes = new Uint8Array(arrayBuffer);
                const pdfDoc = await loadEditablePdfDoc(bytes, file.name);
                const pageCount = pdfDoc.getPageCount();
                const fileId = `wm-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

                newFiles.push({
                    id: fileId,
                    name: file.name,
                    size: file.size,
                    pageCount,
                    bytes,
                    numberEnabled: true,
                    numberStart: 1
                });
                setUploadProgress(Math.round(((i + 1) / validCandidates.length) * 100));
            } catch (err) {
                console.error('Error reading file:', err);
                setError(err?.message || `Failed to read "${file.name}".`);
                setTimeout(() => setError(null), 3000);
            }
        }

        if (newFiles.length > 0) {
            setFiles((prev) => {
                const merged = [...prev, ...newFiles];
                if (prev.length === 0 && newFiles.length === 1) {
                    setOutputName(`${newFiles[0].name.replace(/\.pdf$/i, '')}_watermarked`);
                } else if (merged.length > 1) {
                    setOutputName('watermarked_documents');
                }
                return merged;
            });
        }

        setUploading(false);
        setUploadProgress(0);
        setUploadStatus('');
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
    }, [location.search, navigate]);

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

        const lowerType = (file.type || '').toLowerCase();
        const lowerName = (file.name || '').toLowerCase();
        const isPng = lowerType.includes('png') || lowerName.endsWith('.png');
        const isJpg = lowerType.includes('jpeg') || lowerType.includes('jpg') || /\.jpe?g$/i.test(lowerName);

        if (!isPng && !isJpg) {
            setError('Please upload a PNG or JPEG logo image.');
            setTimeout(() => setError(null), 3000);
            return;
        }

        try {
            const buffer = await file.arrayBuffer();
            if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
            const objectUrl = URL.createObjectURL(file);

            const img = new Image();
            img.onload = () => {
                setImagePreviewUrl(objectUrl);
                setImageWatermark({
                    bytes: new Uint8Array(buffer),
                    isPng,
                    name: file.name,
                    width: img.naturalWidth || 200,
                    height: img.naturalHeight || 200
                });
            };
            img.onerror = () => {
                setImagePreviewUrl(objectUrl);
                setImageWatermark({
                    bytes: new Uint8Array(buffer),
                    isPng,
                    name: file.name,
                    width: 200,
                    height: 200
                });
            };
            img.src = objectUrl;
        } catch (err) {
            console.error('Image loading failed:', err);
            setError('Failed to load logo image.');
            setTimeout(() => setError(null), 3000);
        } finally {
            if (imageInputRef.current) imageInputRef.current.value = '';
        }
    };

    const removeFile = (id) => {
        for (const [key, entry] of Array.from(previewCacheRef.current.entries())) {
            if (key.startsWith(`${id}:`)) {
                if (entry?.isObjectUrl && entry?.url) URL.revokeObjectURL(entry.url);
                previewCacheRef.current.delete(key);
            }
        }
        const doc = pdfDocCacheRef.current.get(id);
        if (doc) {
            doc.destroy?.();
            pdfDocCacheRef.current.delete(id);
        }
        setFiles((prev) => prev.filter((f) => f.id !== id));
    };

    const updateFileNumberSetting = (id, patch) => {
        setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, ...patch } : f)));
    };

    const handleClearAll = () => {
        clearCaches();
        revokeResultUrl();
        setFiles([]);
        setImageWatermark(null);
        setPreviewData(null);
        setPreviewFileId(null);
        setPreviewPageNum(1);
        setCompleteResult(null);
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

    const isPageInRange = (pageNum, _totalPages, rangeStr) => {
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
        } catch {
            return false;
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

    const getNumberingForFilePage = (fileObj, fileIndex, pageIndexInFile) => {
        if (!addPageNumbers || !fileObj) return { enabled: false, text: '' };

        if (files.length > 1 && multiNumberMode === 'custom') {
            if (fileObj.numberEnabled === false) return { enabled: false, text: '' };
            const start = Math.max(1, parseInt(fileObj.numberStart, 10) || 1);
            return {
                enabled: true,
                text: formatPageNumber(start + pageIndexInFile, fileObj.pageCount, pageNumberFormat)
            };
        }

        if (files.length > 1 && multiNumberMode === 'continuous') {
            const priorPages = files
                .slice(0, fileIndex)
                .reduce((sum, f) => sum + (f.pageCount || 0), 0);
            const combinedTotal = files.reduce((sum, f) => sum + (f.pageCount || 0), 0);
            return {
                enabled: true,
                text: formatPageNumber(pageNumberStart + priorPages + pageIndexInFile, combinedTotal, pageNumberFormat)
            };
        }

        return {
            enabled: true,
            text: formatPageNumber(pageNumberStart + pageIndexInFile, fileObj.pageCount, pageNumberFormat)
        };
    };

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

    const triggerBlobDownload = (url, fileName) => {
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const handleApplyWatermark = async () => {
        if (files.length === 0) return;
        if (watermarkType === 'image' && !imageWatermark) {
            setError('Please upload a logo image first.');
            setTimeout(() => setError(null), 3000);
            return;
        }

        setProcessing(true);
        setProcessProgress(5);
        setProcessStatus('Applying watermark...');
        setError(null);

        try {
            const processedFilesData = [];

            for (let fileIdx = 0; fileIdx < files.length; fileIdx++) {
                const fileObj = files[fileIdx];
                setProcessStatus(`Processing ${fileObj.name}...`);

                const pdfDoc = await loadEditablePdfDoc(fileObj.bytes, fileObj.name);
                let fontRef = StandardFonts.Helvetica;
                if (watermarkFont === 'Courier') fontRef = StandardFonts.Courier;
                else if (watermarkFont === 'TimesRoman') fontRef = StandardFonts.TimesRoman;

                const fontEmbedded = await pdfDoc.embedFont(fontRef);
                const numberingFont = await pdfDoc.embedFont(StandardFonts.Helvetica);

                let imgEmbedded = null;
                if (watermarkType === 'image' && imageWatermark) {
                    imgEmbedded = imageWatermark.isPng
                        ? await pdfDoc.embedPng(imageWatermark.bytes)
                        : await pdfDoc.embedJpg(imageWatermark.bytes);
                }

                const pages = pdfDoc.getPages();
                const totalPages = pages.length;

                for (let idx = 0; idx < pages.length; idx++) {
                    const page = pages[idx];
                    const pageNum = idx + 1;
                    if (!isPageInRange(pageNum, totalPages, effectivePageRange)) continue;

                    const { width, height } = page.getSize();

                    if (watermarkType === 'text' && watermarkText.trim()) {
                        const rgbColor = hexToRgbColor(watermarkColor);
                        const { width: textWidth, height: capHeight } = measurePdfTextSafe({
                            text: watermarkText,
                            size: watermarkSize,
                            font: fontEmbedded,
                            fontFamily: watermarkFont
                        });
                        const rad = (parseFloat(watermarkRotation) * Math.PI) / 180;

                        const drawX = width / 2 - ((textWidth / 2) * Math.cos(rad) - (capHeight / 2) * Math.sin(rad));
                        const drawY = height / 2 - ((textWidth / 2) * Math.sin(rad) + (capHeight / 2) * Math.cos(rad));

                        await drawPdfTextSafe({
                            pdfDoc,
                            page,
                            text: watermarkText,
                            x: drawX,
                            y: drawY,
                            size: watermarkSize,
                            font: fontEmbedded,
                            color: rgbColor,
                            opacity: parseFloat(watermarkOpacity),
                            rotateDeg: parseFloat(watermarkRotation),
                            fontFamily: watermarkFont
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
                        const { width: textWidth } = measurePdfTextSafe({
                            text,
                            size: pageNumberSize,
                            font: numberingFont,
                            fontFamily: 'Helvetica'
                        });
                        const coords = getPageNumberCoords(pageNumberPosition, width, height, textWidth, pageNumberSize);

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

                        await drawPdfTextSafe({
                            pdfDoc,
                            page,
                            text,
                            x: coords.x,
                            y: coords.y,
                            size: pageNumberSize,
                            font: numberingFont,
                            color: rgbColor
                        });
                    }
                }

                const savedBytes = await pdfDoc.save();
                processedFilesData.push({
                    name: `${fileObj.name.replace(/\.[^/.]+$/, '')}_watermarked.pdf`,
                    bytes: savedBytes,
                    pageCount: totalPages
                });

                setProcessProgress(Math.round(((fileIdx + 1) / files.length) * 100));
            }

            revokeResultUrl();
            let downloadBlob;
            let finalFileName;
            const outFiles = processedFilesData.map((item) => new File([item.bytes], item.name, {
                type: 'application/pdf',
                lastModified: Date.now()
            }));

            if (processedFilesData.length === 1) {
                const rawBase = (outputName || '').trim().replace(/\.pdf$/i, '');
                finalFileName = rawBase ? `${rawBase}.pdf` : processedFilesData[0].name;
                downloadBlob = new Blob([processedFilesData[0].bytes], { type: 'application/pdf' });
            } else {
                setProcessStatus('Packaging ZIP...');
                const zip = new JSZip();
                processedFilesData.forEach((item) => zip.file(item.name, item.bytes));
                downloadBlob = await zip.generateAsync({ type: 'blob' });
                const rawBase = (outputName || 'watermarked_documents').trim().replace(/\.(zip|pdf)$/i, '') || 'watermarked_documents';
                finalFileName = `${rawBase}.zip`;
            }

            const url = URL.createObjectURL(downloadBlob);
            resultUrlRef.current = url;
            triggerBlobDownload(url, finalFileName);

            const totalOutPages = processedFilesData.reduce((sum, f) => sum + f.pageCount, 0);
            setCompleteResult({
                fileName: finalFileName,
                fileCount: processedFilesData.length,
                pageCount: totalOutPages,
                sizeBytes: downloadBlob.size,
                outFiles,
                previewThumb: previewData?.url || null
            });
            setSuccess('Watermarked PDF downloaded!');
            setTimeout(() => setSuccess(null), 2600);
        } catch (err) {
            console.error('Watermark generation failed:', err);
            setError(`Failed: ${err.message || 'Could not process PDF'}`);
        } finally {
            setProcessing(false);
            setProcessStatus('');
        }
    };

    const handleDownloadAgain = () => {
        if (!completeResult || !resultUrlRef.current) return;
        triggerBlobDownload(resultUrlRef.current, completeResult.fileName);
    };

    const chainTools = useMemo(
        () => getChainTargets('pdf-watermark', completeResult?.outFiles?.length || files.length || 1),
        [completeResult?.outFiles?.length, files.length]
    );

    const handleSendToTool = async (tool) => {
        if (!completeResult?.outFiles?.length || handoffBusyId) return;
        setHandoffBusyId(tool.id);
        try {
            setHandoffFiles(completeResult.outFiles, 'pdf-watermark');
            navigate(`${tool.route}?handoff=1`);
        } catch (err) {
            setError(err.message || 'Could not pass PDF to selected tool.');
        } finally {
            setHandoffBusyId(null);
        }
    };

    const previewFontFamily =
        watermarkFont === 'TimesRoman'
            ? 'Times New Roman, serif'
            : watermarkFont === 'Courier'
            ? 'Courier New, monospace'
            : 'Helvetica, Arial, sans-serif';

    return (
        <main className="container pop-in pdf-watermark-container">
            <SEO
                title="PDF Watermark - Add Text/Image & Page Numbers Free"
                description="Add visual text/image watermarks and dynamic page numbers to PDF documents. Customize position, opacity, and styling online on Noteground."
                canonicalPath="/workspace/pdf-watermark"
                structuredData={buildToolStructuredData({
                    name: 'PDF Watermark - Add Text/Image & Page Numbers Free',
                    description: 'Add visual text/image watermarks and dynamic page numbers to PDF documents. Customize position, opacity, and styling online on Noteground.',
                    path: '/workspace/pdf-watermark'
                })}
            />

            <header className="wm-header">
                <div className="wm-header-left">
                    <button
                        type="button"
                        onClick={() => (completeResult ? setCompleteResult(null) : navigate('/workspace'))}
                        className="wm-bare-back-btn"
                        aria-label={completeResult ? 'Back to Editor' : 'Back to Workspace'}
                        title="Back"
                    >
                        <ChevronLeft size={20} strokeWidth={2.1} />
                    </button>
                    <div className="wm-header-brand">
                        <Type size={17} strokeWidth={2} className="wm-brand-icon" />
                        <h1 className="wm-title">PDF Watermark</h1>
                    </div>
                </div>

                {files.length > 0 && (
                    <button
                        type="button"
                        onClick={handleClearAll}
                        className="wm-bare-clear-btn"
                        title="Clear all files"
                    >
                        <X size={14} strokeWidth={2.1} />
                        <span>{completeResult ? 'New PDF' : 'Clear'}</span>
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

            {completeResult ? (
                <section className="wm-complete-wrap" aria-label="Watermarked PDF Ready">
                    <div className="wm-complete-card">
                        <div className="wm-complete-top">
                            <span className="wm-complete-badge">
                                <Check size={13} strokeWidth={2.5} />
                                <span>Download Complete</span>
                            </span>
                            <h2 className="wm-complete-heading">Your watermarked output is ready</h2>
                        </div>

                        <div className="wm-final-file-well">
                            <div className="wm-final-file-row">
                                <div className="wm-final-thumb">
                                    {completeResult.previewThumb ? (
                                        <img src={completeResult.previewThumb} alt={`${completeResult.fileName} cover`} />
                                    ) : (
                                        <FileText size={20} color="#8b5cf6" />
                                    )}
                                </div>
                                <div className="wm-final-meta-col">
                                    <p className="wm-final-filename">{completeResult.fileName}</p>
                                    <p className="wm-final-specs">
                                        {completeResult.fileCount} {completeResult.fileCount === 1 ? 'PDF' : 'PDFs'} · {completeResult.pageCount} pages · {formatBytesCompact(completeResult.sizeBytes)}
                                    </p>
                                </div>
                            </div>
                        </div>

                        <div className="wm-complete-actions">
                            <button
                                type="button"
                                onClick={handleDownloadAgain}
                                className="wm-export-btn wm-download-again-btn"
                            >
                                <Download size={15} />
                                <span>Download Again</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setCompleteResult(null)}
                                className="wm-secondary-pill-btn"
                            >
                                <ChevronLeft size={14} />
                                <span>Edit Watermark</span>
                            </button>
                        </div>
                    </div>

                    <div className="wm-other-tools-section">
                        <div className="wm-other-tools-header">
                            <h3>Other Tools</h3>
                            <button
                                type="button"
                                onClick={() => navigate('/workspace')}
                                className="wm-all-tools-link"
                            >
                                <span>All Tools</span>
                                <ArrowRight size={13} />
                            </button>
                        </div>

                        <div className="wm-other-tools-grid">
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
                                        className="wm-other-tool-card"
                                    >
                                        <span className="wm-other-tool-icon">
                                            {isBusy ? <RotateCw size={16} className="spin" /> : <ToolIcon size={16} strokeWidth={2} />}
                                        </span>
                                        <span className="wm-other-tool-text">
                                            <strong>{tool.label}</strong>
                                            <span>{meta.desc}</span>
                                        </span>
                                        <ArrowRight size={13} className="wm-other-tool-arrow" />
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </section>
            ) : files.length === 0 ? (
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
                                <Type size={20} strokeWidth={2} />
                            </div>
                        </div>

                        <h2 className="wm-dropzone-title">
                            Drop PDFs here or <span>browse</span>
                        </h2>
                        <p className="wm-dropzone-sub">
                            Stamp text watermarks, logos &amp; page numbers locally
                        </p>
                    </div>

                    <div className="wm-capabilities">
                        <div className="wm-cap-item">
                            <Type size={14} className="wm-cap-bare-icon is-violet" />
                            <div className="wm-cap-text">
                                <h3>Text Watermark</h3>
                                <p>Font, angle &amp; opacity</p>
                            </div>
                        </div>
                        <div className="wm-cap-item">
                            <ImageIcon size={14} className="wm-cap-bare-icon is-blue" />
                            <div className="wm-cap-text">
                                <h3>Logo Overlay</h3>
                                <p>PNG or JPEG scaling</p>
                            </div>
                        </div>
                        <div className="wm-cap-item">
                            <Hash size={14} className="wm-cap-bare-icon is-green" />
                            <div className="wm-cap-text">
                                <h3>Page Numbers</h3>
                                <p>Corner &amp; format control</p>
                            </div>
                        </div>
                    </div>
                </section>
            ) : (
                <div className="pdfwm-layout-grid has-files">
                    <div className="pdfwm-main">
                        {/* Horizontal Single-Row Files Strip */}
                        <section className="wm-files-section">
                            <div className="wm-section-bar">
                                <div className="wm-section-title-group">
                                    <h2 className="wm-section-title">Files</h2>
                                    <span className="wm-count-badge">{files.length} PDF{files.length === 1 ? '' : 's'}</span>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => fileInputRef.current?.click()}
                                    className="wm-add-pill-btn"
                                >
                                    <Plus size={13} /> Add PDFs
                                </button>
                            </div>

                            <div
                                className={`wm-files-well ${isDraggingOver ? 'is-dragging' : ''}`}
                                onDragOver={handleDragOver}
                                onDragLeave={handleDragLeave}
                                onDrop={handleDrop}
                            >
                                <div className="wm-files-track">
                                    {files.map((f) => {
                                        const isActive = f.id === activePreviewFile?.id;
                                        return (
                                            <div
                                                key={f.id}
                                                onClick={() => {
                                                    setPreviewFileId(f.id);
                                                    setPreviewPageNum(1);
                                                }}
                                                className={`wm-file-card ${isActive ? 'is-active' : ''}`}
                                            >
                                                <span className="wm-file-icon">
                                                    <FileText size={15} strokeWidth={2} />
                                                </span>
                                                <div className="wm-file-details">
                                                    <p className="wm-file-name" title={f.name}>{f.name}</p>
                                                    <p className="wm-file-meta">{f.pageCount}p · {formatBytesCompact(f.size)}</p>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        removeFile(f.id);
                                                    }}
                                                    className="wm-file-remove-btn"
                                                    aria-label={`Remove ${f.name}`}
                                                >
                                                    <X size={13} />
                                                </button>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        </section>

                        {(uploading || processing) && (
                            <div className="wm-inline-progress" role="status" aria-live="polite">
                                <div className="wm-inline-progress-top">
                                    <div className="wm-loader-head">
                                        <div className="wm-loader-emblem" aria-hidden="true">
                                            <Sparkles size={14} />
                                            <span className="wm-loader-scan" />
                                        </div>
                                        <span className="wm-loader-title">
                                            {processing ? processStatus || 'Applying watermark...' : uploadStatus || 'Loading PDF...'}
                                        </span>
                                    </div>
                                    <span className="wm-inline-progress-pct">
                                        {processing ? processProgress : uploadProgress}%
                                    </span>
                                </div>
                                <div className="wm-inline-track">
                                    <div
                                        className="wm-inline-fill"
                                        style={{ width: `${Math.max(8, processing ? processProgress : uploadProgress)}%` }}
                                    />
                                </div>
                            </div>
                        )}

                        {/* Live Preview Stage */}
                        <section className="wm-preview-section">
                            <div className="wm-section-bar">
                                <div className="wm-section-title-group">
                                    <h2 className="wm-section-title">Live Preview</h2>
                                    {!previewPageInRange && <span className="wm-skip-pill">Skipped page</span>}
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
                                            P{previewPageNum} / {activePreviewFile.pageCount}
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
                                className="wm-preview-well"
                                onTouchStart={handlePreviewTouchStart}
                                onTouchEnd={handlePreviewTouchEnd}
                            >
                                {previewLoading ? (
                                    <div className="wm-preview-state">
                                        <RotateCw className="spin" size={20} color="#8b5cf6" />
                                        <span>Rendering Page {previewPageNum}...</span>
                                    </div>
                                ) : previewData ? (
                                    <div className="wm-preview-page">
                                        <img
                                            ref={previewImgRef}
                                            src={previewData.url}
                                            alt={`PDF page ${previewPageNum} preview`}
                                            className="wm-preview-img"
                                            onLoad={updatePreviewScaleRatio}
                                        />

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
                    </div>

                    {/* Right: Controls & Export Sidebar */}
                    <aside className="pdfwm-sidebar">
                        <div className="wm-summary-card">
                            <div className="wm-seg-tabs">
                                <button
                                    type="button"
                                    className={`wm-seg-tab ${activeTab === 'watermark' ? 'active' : ''}`}
                                    onClick={() => setActiveTab('watermark')}
                                >
                                    Watermark
                                </button>
                                <button
                                    type="button"
                                    className={`wm-seg-tab ${activeTab === 'numbering' ? 'active' : ''}`}
                                    onClick={() => setActiveTab('numbering')}
                                >
                                    Page Numbers
                                </button>
                            </div>

                            {activeTab === 'watermark' ? (
                                <div className="wm-tab-body">
                                    <div className="wm-field-group">
                                        <div className="wm-option-row two">
                                            <button
                                                type="button"
                                                className={`wm-option-pill ${watermarkType === 'text' ? 'active' : ''}`}
                                                onClick={() => setWatermarkType('text')}
                                            >
                                                <Type size={13} /> <span>Text</span>
                                            </button>
                                            <button
                                                type="button"
                                                className={`wm-option-pill ${watermarkType === 'image' ? 'active' : ''}`}
                                                onClick={() => setWatermarkType('image')}
                                            >
                                                <ImageIcon size={13} /> <span>Logo</span>
                                            </button>
                                        </div>
                                    </div>

                                    {watermarkType === 'text' ? (
                                        <>
                                            <div className="wm-field-group">
                                                <label className="wm-field-label" htmlFor="wm-text-input">Watermark text</label>
                                                <div className="wm-color-row">
                                                    <input
                                                        id="wm-text-input"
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

                                            <div className="wm-field-group">
                                                <label className="wm-field-label">Font</label>
                                                <div className="wm-option-row three">
                                                    {FONT_OPTIONS.map((f) => (
                                                        <button
                                                            key={f.value}
                                                            type="button"
                                                            className={`wm-option-pill ${watermarkFont === f.value ? 'active' : ''}`}
                                                            onClick={() => setWatermarkFont(f.value)}
                                                        >
                                                            {f.label}
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>

                                            <div className="wm-two-col">
                                                <div className="wm-field-group">
                                                    <div className="wm-slider-head">
                                                        <label className="wm-field-label">Size</label>
                                                        <span className="wm-slider-val">{watermarkSize}pt</span>
                                                    </div>
                                                    <input
                                                        type="range"
                                                        min="10"
                                                        max="140"
                                                        value={watermarkSize}
                                                        onChange={(e) => setWatermarkSize(parseInt(e.target.value, 10) || 48)}
                                                        className="wm-range"
                                                    />
                                                </div>
                                                <div className="wm-field-group">
                                                    <div className="wm-slider-head">
                                                        <label className="wm-field-label">Opacity</label>
                                                        <span className="wm-slider-val">{Math.round(watermarkOpacity * 100)}%</span>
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

                                            <div className="wm-field-group">
                                                <div className="wm-slider-head">
                                                    <label className="wm-field-label">Rotation</label>
                                                    <span className="wm-slider-val">{watermarkRotation}°</span>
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
                                        </>
                                    ) : (
                                        <>
                                            <div className="wm-field-group">
                                                <label className="wm-field-label">Logo PNG / JPG</label>
                                                <button
                                                    type="button"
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
                                                        <span className="wm-logo-preview-row">
                                                            <img src={imagePreviewUrl} alt="Logo" className="wm-logo-thumb" />
                                                            <span>{imageWatermark.name}</span>
                                                        </span>
                                                    ) : (
                                                        <span className="wm-logo-placeholder">Choose PNG or JPG logo</span>
                                                    )}
                                                </button>
                                            </div>

                                            <div className="wm-two-col">
                                                <div className="wm-field-group">
                                                    <div className="wm-slider-head">
                                                        <label className="wm-field-label">Scale</label>
                                                        <span className="wm-slider-val">{watermarkImageScale}x</span>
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
                                                <div className="wm-field-group">
                                                    <div className="wm-slider-head">
                                                        <label className="wm-field-label">Opacity</label>
                                                        <span className="wm-slider-val">{Math.round(watermarkImageOpacity * 100)}%</span>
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
                                        </>
                                    )}
                                </div>
                            ) : (
                                <div className="wm-tab-body">
                                    <label className="wm-toggle-row">
                                        <span>Enable Page Numbers</span>
                                        <input
                                            type="checkbox"
                                            checked={addPageNumbers}
                                            onChange={(e) => setAddPageNumbers(e.target.checked)}
                                        />
                                    </label>

                                    {addPageNumbers && (
                                        <>
                                            <div className="wm-field-group">
                                                <label className="wm-field-label">Position</label>
                                                <div className="wm-option-row three">
                                                    {POSITION_OPTIONS.map((p) => (
                                                        <button
                                                            key={p.value}
                                                            type="button"
                                                            className={`wm-option-pill ${pageNumberPosition === p.value ? 'active' : ''}`}
                                                            onClick={() => setPageNumberPosition(p.value)}
                                                        >
                                                            {p.label}
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>

                                            <div className="wm-field-group">
                                                <label className="wm-field-label">Format</label>
                                                <div className="wm-option-row three">
                                                    {FORMAT_OPTIONS.map((f) => (
                                                        <button
                                                            key={f.value}
                                                            type="button"
                                                            className={`wm-option-pill ${pageNumberFormat === f.value ? 'active' : ''}`}
                                                            onClick={() => setPageNumberFormat(f.value)}
                                                        >
                                                            {f.value}
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>

                                            <div className="wm-two-col">
                                                <div className="wm-field-group">
                                                    <label className="wm-field-label">Size (pt)</label>
                                                    <input
                                                        type="number"
                                                        min="6"
                                                        max="72"
                                                        value={pageNumberSize}
                                                        onChange={(e) => setPageNumberSize(Math.max(6, parseInt(e.target.value, 10) || 10))}
                                                        className="wm-input"
                                                    />
                                                </div>
                                                <div className="wm-field-group">
                                                    <label className="wm-field-label">Start #</label>
                                                    <input
                                                        type="number"
                                                        min="1"
                                                        value={pageNumberStart}
                                                        disabled={files.length > 1 && multiNumberMode === 'custom'}
                                                        onChange={(e) => setPageNumberStart(Math.max(1, parseInt(e.target.value, 10) || 1))}
                                                        className="wm-input"
                                                    />
                                                </div>
                                            </div>

                                            <div className="wm-two-col">
                                                <div className="wm-field-group">
                                                    <label className="wm-field-label">Color</label>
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
                                                            className="wm-input"
                                                        />
                                                    </div>
                                                </div>
                                                <div className="wm-field-group">
                                                    <label className="wm-field-label">Badge Box</label>
                                                    <label className="wm-toggle-row compact">
                                                        <span>Box</span>
                                                        <input
                                                            type="checkbox"
                                                            checked={addNumberBorder}
                                                            onChange={(e) => setAddNumberBorder(e.target.checked)}
                                                        />
                                                    </label>
                                                </div>
                                            </div>

                                            {files.length > 1 && (
                                                <div className="wm-field-group">
                                                    <label className="wm-field-label">Multi-PDF sequence</label>
                                                    <div className="wm-option-row three">
                                                        {MULTI_NUMBER_OPTIONS.map((opt) => (
                                                            <button
                                                                key={opt.value}
                                                                type="button"
                                                                className={`wm-option-pill ${multiNumberMode === opt.value ? 'active' : ''}`}
                                                                onClick={() => setMultiNumberMode(opt.value)}
                                                            >
                                                                {opt.label}
                                                            </button>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}

                                            {files.length > 1 && multiNumberMode === 'custom' && (
                                                <div className="wm-per-pdf-list">
                                                    {files.map((f) => (
                                                        <div key={f.id} className="wm-per-pdf-row">
                                                            <input
                                                                type="checkbox"
                                                                checked={f.numberEnabled !== false}
                                                                onChange={(e) => updateFileNumberSetting(f.id, { numberEnabled: e.target.checked })}
                                                            />
                                                            <span title={f.name}>{f.name}</span>
                                                            <input
                                                                type="number"
                                                                min="1"
                                                                disabled={f.numberEnabled === false}
                                                                value={f.numberStart ?? 1}
                                                                onChange={(e) => updateFileNumberSetting(f.id, {
                                                                    numberStart: Math.max(1, parseInt(e.target.value, 10) || 1)
                                                                })}
                                                                className="wm-input wm-per-start"
                                                            />
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </>
                                    )}
                                </div>
                            )}

                            <div className="wm-export-divider" />

                            <div className="wm-field-group">
                                <label className="wm-field-label">Apply to pages</label>
                                <div className="wm-option-row four">
                                    {PAGE_FILTER_OPTIONS.map((opt) => (
                                        <button
                                            key={opt.value}
                                            type="button"
                                            className={`wm-option-pill ${pageFilterMode === opt.value ? 'active' : ''}`}
                                            onClick={() => setPageFilterMode(opt.value)}
                                        >
                                            {opt.label}
                                        </button>
                                    ))}
                                </div>
                                {pageFilterMode === 'custom' && (
                                    <input
                                        type="text"
                                        value={customPageRange}
                                        onChange={(e) => setCustomPageRange(e.target.value)}
                                        placeholder="e.g. 1-3, 5, 8"
                                        className="wm-input"
                                        style={{ marginTop: '0.45rem' }}
                                    />
                                )}
                            </div>

                            <div className="wm-field-group">
                                <label className="wm-field-label" htmlFor="wm-output-name">File name</label>
                                <div className="wm-filename-row">
                                    <input
                                        id="wm-output-name"
                                        type="text"
                                        value={outputName}
                                        onChange={(e) => setOutputName(e.target.value)}
                                        placeholder="watermarked_document"
                                        className="wm-input"
                                    />
                                    <span className="wm-ext-badge">{files.length > 1 ? '.zip' : '.pdf'}</span>
                                </div>
                            </div>

                            <button
                                type="button"
                                className={`wm-export-btn ${processing ? 'is-processing' : ''}`}
                                onClick={handleApplyWatermark}
                                disabled={processing || files.length === 0}
                            >
                                {processing ? (
                                    <>
                                        <RotateCw className="spin" size={15} />
                                        <span>Applying {processProgress}%</span>
                                    </>
                                ) : (
                                    <>
                                        <Download size={15} />
                                        <span>Apply &amp; Download</span>
                                    </>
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

            <style>{`
                /* PDF Watermark - Workspace Violet Depth UI Palette */
                .pdf-watermark-container {
                    min-height: 100vh;
                    min-height: 100svh;
                    display: flex;
                    flex-direction: column;
                    padding-top: 0.75rem;
                    padding-bottom: 3.5rem;
                    --wm-depth-card: 0 10px 26px -14px rgba(15, 23, 42, 0.14), 0 4px 12px -6px rgba(139, 92, 246, 0.16), inset 0 1px 0 #ffffff;
                    --wm-depth-inset-lg: inset 0 4px 10px rgba(139, 92, 246, 0.1), inset 0 -1px 0 rgba(255, 255, 255, 0.88);
                    --wm-depth-inset-sm: inset 0 2px 5px rgba(139, 92, 246, 0.08);
                }

                .wm-header {
                    position: sticky; top: 0; z-index: 40; display: flex; align-items: center; justify-content: space-between;
                    gap: 0.75rem; padding: 0.45rem 0 0.75rem; margin-bottom: 0.85rem;
                    background: linear-gradient(180deg, rgba(248, 250, 252, 0.96) 72%, rgba(248, 250, 252, 0) 100%);
                    backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
                }
                .wm-header-left { display: flex; align-items: center; gap: 0.5rem; min-width: 0; }
                .wm-bare-back-btn {
                    width: 30px; height: 30px; padding: 0; border: none; border-radius: 999px; background: transparent;
                    color: #334155; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
                    flex-shrink: 0; transition: transform 0.16s ease, color 0.16s ease;
                }
                .wm-bare-back-btn:hover { color: #8b5cf6; transform: translateX(-1px); }
                .wm-header-brand { display: inline-flex; align-items: center; gap: 0.45rem; min-width: 0; }
                .wm-brand-icon { color: #8b5cf6; flex-shrink: 0; }
                .wm-title { font-size: 1.05rem; font-weight: 550; color: #0f172a; margin: 0; line-height: 1.2; letter-spacing: -0.015em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .wm-bare-clear-btn {
                    display: inline-flex; align-items: center; gap: 0.28rem; padding: 0.25rem 0.2rem; border: none;
                    background: transparent; color: #8b5cf6; font-size: 0.78rem; font-weight: 500; cursor: pointer;
                    flex-shrink: 0; transition: opacity 0.16s ease, transform 0.16s ease;
                }
                .wm-bare-clear-btn:hover { opacity: 0.8; transform: translateY(-1px); }

                /* Empty State Dropzone */
                .wm-empty-wrap { width: 100%; max-width: 680px; margin: auto; display: flex; flex-direction: column; gap: 1rem; }
                .wm-dropzone {
                    position: relative; height: 164px; border: 1.5px dashed rgba(139, 92, 246, 0.34); border-radius: 22px;
                    background: linear-gradient(135deg, rgb(245, 240, 255) 0%, rgb(235, 224, 254) 52%, rgb(242, 236, 255) 100%);
                    display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center;
                    padding: 1.15rem 1.25rem; cursor: pointer;
                    box-shadow: var(--wm-depth-inset-lg), 0 12px 26px -16px rgba(139, 92, 246, 0.24);
                    transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.2s ease, box-shadow 0.2s ease;
                    overflow: hidden;
                }
                .wm-dropzone::before { content: ''; position: absolute; inset: 8px; border-radius: 16px; border: 1px dashed rgba(139, 92, 246, 0.16); pointer-events: none; }
                .wm-dropzone:hover, .wm-dropzone.is-dragging { transform: translateY(-2px); border-color: #8b5cf6; box-shadow: var(--wm-depth-inset-lg), 0 18px 34px -14px rgba(139, 92, 246, 0.32); }
                .wm-hero-emblem { position: relative; width: 82px; height: 50px; display: flex; align-items: center; justify-content: center; margin-bottom: 0.65rem; }
                .wm-paper-card {
                    position: absolute; width: 32px; height: 38px; border-radius: 6px; background: #ffffff;
                    border: 1px solid rgba(139, 92, 246, 0.2); box-shadow: 0 6px 14px -6px rgba(15, 23, 42, 0.16);
                    padding: 5px 4px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px;
                    transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
                }
                .wm-paper-back { transform: translate(-18px, 3px) rotate(-13deg); opacity: 0.9; }
                .wm-paper-front { transform: translate(18px, 3px) rotate(13deg); opacity: 0.94; }
                .wm-mini-line { display: block; height: 3px; width: 100%; border-radius: 2px; background: #e2e8f0; }
                .wm-mini-line.short { width: 65%; }
                .wm-mini-stamp { font-size: 0.56rem; font-weight: 700; color: #8b5cf6; }
                .wm-dropzone:hover .wm-paper-back, .wm-dropzone.is-dragging .wm-paper-back { transform: translate(-22px, 0) rotate(-17deg); }
                .wm-dropzone:hover .wm-paper-front, .wm-dropzone.is-dragging .wm-paper-front { transform: translate(22px, 0) rotate(17deg); }
                .wm-dropzone-icon {
                    position: relative; z-index: 2; width: 44px; height: 44px; border-radius: 13px;
                    background: linear-gradient(135deg, #a78bfa 0%, #8b5cf6 100%); color: #ffffff;
                    border: 1px solid rgba(255, 255, 255, 0.35);
                    box-shadow: 0 8px 18px -6px rgba(139, 92, 246, 0.38), inset 0 1px 0 rgba(255, 255, 255, 0.32);
                    display: flex; align-items: center; justify-content: center;
                }
                .wm-dropzone-title { font-size: 1rem; font-weight: 550; color: #0f172a; margin: 0 0 0.2rem; line-height: 1.3; position: relative; z-index: 2; }
                .wm-dropzone-title span { color: #8b5cf6; }
                .wm-dropzone-sub { font-size: 0.78rem; font-weight: 450; color: #475569; margin: 0; line-height: 1.4; position: relative; z-index: 2; }

                .wm-capabilities { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.5rem; width: 100%; }
                .wm-cap-item {
                    display: inline-flex; align-items: center; justify-content: center; gap: 0.38rem; padding: 0.42rem 0.55rem;
                    background: linear-gradient(180deg, #ffffff 0%, rgb(248, 245, 255) 100%);
                    border: 1px solid rgba(139, 92, 246, 0.14); border-radius: 999px;
                    box-shadow: 0 4px 10px -6px rgba(139, 92, 246, 0.14), inset 0 1px 0 #ffffff; min-width: 0;
                }
                .wm-cap-bare-icon { flex-shrink: 0; }
                .wm-cap-bare-icon.is-violet { color: #8b5cf6; }
                .wm-cap-bare-icon.is-blue { color: #3b82f6; }
                .wm-cap-bare-icon.is-green { color: #10b981; }
                .wm-cap-text { min-width: 0; }
                .wm-cap-text h3 { font-size: 0.72rem; font-weight: 500; color: #334155; margin: 0; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .wm-cap-text p { display: none; }

                /* Responsive 2-Col Studio Layout */
                .pdfwm-layout-grid { display: grid; grid-template-columns: 1fr; gap: 1.2rem; align-items: start; max-width: 100%; overflow: hidden; }
                .pdfwm-main { max-width: 100%; overflow: hidden; min-width: 0; }
                .pdfwm-sidebar { min-width: 0; width: 100%; }
                @media (min-width: 960px) {
                    .pdfwm-layout-grid.has-files { grid-template-columns: minmax(0, 1fr) 310px; }
                }

                .wm-section-bar { display: flex; align-items: center; justify-content: space-between; gap: 0.65rem; margin-bottom: 0.6rem; }
                .wm-section-title-group { display: flex; align-items: center; gap: 0.45rem; min-width: 0; }
                .wm-section-title { margin: 0; font-size: 0.86rem; font-weight: 550; color: #0f172a; }
                .wm-count-badge { font-size: 0.68rem; font-weight: 550; color: #8b5cf6; background: rgba(139, 92, 246, 0.1); padding: 0.15rem 0.52rem; border-radius: 999px; }
                .wm-skip-pill { font-size: 0.66rem; font-weight: 550; color: #d97706; background: #fef3c7; padding: 0.15rem 0.48rem; border-radius: 999px; }
                .wm-add-pill-btn {
                    display: inline-flex; align-items: center; gap: 0.3rem; padding: 0.35rem 0.78rem; border-radius: 999px;
                    border: 1px solid rgba(139, 92, 246, 0.22); background: linear-gradient(135deg, rgba(139, 92, 246, 0.1) 0%, rgba(139, 92, 246, 0.18) 100%);
                    color: #8b5cf6; font-size: 0.72rem; font-weight: 550; cursor: pointer;
                }

                .wm-files-well {
                    background: linear-gradient(135deg, rgb(245, 240, 255) 0%, rgb(235, 224, 254) 52%, rgb(242, 236, 255) 100%);
                    border: 1.5px solid rgba(139, 92, 246, 0.16); border-radius: 18px; padding: 0.62rem;
                    box-shadow: var(--wm-depth-inset-lg); overflow-x: auto; overflow-y: hidden; -webkit-overflow-scrolling: touch;
                }
                .wm-files-track { display: flex; flex-direction: row; flex-wrap: nowrap; gap: 0.6rem; width: max-content; min-width: 100%; align-items: stretch; touch-action: pan-x; }
                .wm-file-card {
                    flex: 0 0 220px; width: 220px; display: flex; align-items: center; gap: 0.55rem; padding: 0.52rem 0.65rem;
                    background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.08); border-left: 3px solid transparent; border-radius: 0;
                    cursor: pointer; box-shadow: 0 4px 10px -8px rgba(15, 23, 42, 0.12); transition: border-color 0.15s ease;
                }
                .wm-file-card.is-active { border-left-color: #8b5cf6; box-shadow: 0 6px 14px -8px rgba(139, 92, 246, 0.24); }
                .wm-file-icon { color: #8b5cf6; display: flex; align-items: center; flex-shrink: 0; }
                .wm-file-details { flex: 1; min-width: 0; }
                .wm-file-name { font-size: 0.76rem; font-weight: 550; color: #0f172a; margin: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .wm-file-meta { font-size: 0.65rem; font-weight: 450; color: #64748b; margin: 0.06rem 0 0; }
                .wm-file-remove-btn {
                    width: 22px; height: 22px; border-radius: 999px; border: none; background: transparent; color: #94a3b8;
                    display: flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0;
                }
                .wm-file-remove-btn:hover { color: #8b5cf6; background: rgba(139, 92, 246, 0.1); }

                /* Non-blocking Inline Progress Banner */
                .wm-inline-progress {
                    background: linear-gradient(135deg, #ffffff 0%, rgb(248, 245, 255) 55%, rgb(241, 234, 254) 100%);
                    border: 1px solid rgba(139, 92, 246, 0.18); border-radius: 16px; padding: 0.7rem 0.9rem; margin-top: 0.85rem;
                    box-shadow: 0 10px 22px -12px rgba(139, 92, 246, 0.2), inset 0 1px 0 #ffffff;
                }
                .wm-inline-progress-top { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; margin-bottom: 0.5rem; }
                .wm-loader-head { display: flex; align-items: center; gap: 0.55rem; min-width: 0; flex: 1; }
                .wm-loader-emblem { position: relative; width: 28px; height: 28px; border-radius: 8px; background: rgba(139, 92, 246, 0.1); color: #8b5cf6; display: flex; align-items: center; justify-content: center; overflow: hidden; }
                .wm-loader-scan { position: absolute; left: 2px; right: 2px; height: 2px; background: #8b5cf6; animation: wmScanBeam 1.2s ease-in-out infinite; }
                .wm-loader-title { font-size: 0.75rem; font-weight: 550; color: #0f172a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .wm-inline-progress-pct { font-size: 0.72rem; font-weight: 600; color: #8b5cf6; }
                .wm-inline-track { width: 100%; height: 6px; border-radius: 999px; background: rgba(139, 92, 246, 0.12); overflow: hidden; }
                .wm-inline-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, #c4b5fd 0%, #a78bfa 45%, #8b5cf6 100%); transition: width 0.2s ease; }
                @keyframes wmScanBeam { 0%, 100% { top: 4px; opacity: 0.4; } 50% { top: calc(100% - 6px); opacity: 1; } }

                /* Live WYSIWYG Preview Stage */
                .wm-preview-section { margin-top: 1.15rem; }
                .wm-page-stepper { display: inline-flex; align-items: center; gap: 0.35rem; background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.1); border-radius: 999px; padding: 0.18rem 0.35rem; }
                .wm-step-btn { width: 24px; height: 24px; border-radius: 999px; border: none; background: transparent; color: #475569; display: flex; align-items: center; justify-content: center; cursor: pointer; }
                .wm-step-btn:disabled { opacity: 0.35; cursor: not-allowed; }
                .wm-step-label { font-size: 0.7rem; font-weight: 550; color: #334155; padding: 0 0.25rem; }
                .wm-preview-well {
                    background: linear-gradient(135deg, rgb(245, 240, 255) 0%, rgb(235, 224, 254) 52%, rgb(242, 236, 255) 100%);
                    border: 1.5px solid rgba(139, 92, 246, 0.16); border-radius: 18px; padding: 1.1rem;
                    box-shadow: var(--wm-depth-inset-lg); display: flex; align-items: center; justify-content: center; min-height: 360px;
                }
                .wm-preview-page {
                    position: relative; display: inline-flex; background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.1);
                    border-radius: 0; overflow: hidden; box-shadow: 0 12px 28px -12px rgba(15, 23, 42, 0.22);
                }
                .wm-preview-img { display: block; max-width: 100%; max-height: 440px; width: auto; height: auto; object-fit: contain; }
                .wm-preview-state { display: flex; flex-direction: column; align-items: center; gap: 0.5rem; color: #64748b; font-size: 0.76rem; font-weight: 500; }

                /* Sidebar Controls */
                .wm-summary-card {
                    background: linear-gradient(180deg, #ffffff 0%, rgb(249, 247, 255) 100%);
                    border: 1px solid rgba(139, 92, 246, 0.16); border-radius: 20px; padding: 1.1rem;
                    box-shadow: var(--wm-depth-card); position: sticky; top: 3.4rem; width: 100%; box-sizing: border-box;
                }
                .wm-seg-tabs {
                    display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.3rem; padding: 0.28rem;
                    border-radius: 13px; background: linear-gradient(135deg, rgb(245, 240, 255) 0%, rgb(235, 224, 254) 100%);
                    box-shadow: var(--wm-depth-inset-sm); margin-bottom: 0.9rem;
                }
                .wm-seg-tab { border: none; border-radius: 9px; padding: 0.44rem 0.4rem; background: transparent; color: #475569; font-size: 0.73rem; font-weight: 550; cursor: pointer; transition: all 0.16s ease; }
                .wm-seg-tab.active { background: #ffffff; color: #8b5cf6; box-shadow: 0 4px 10px -4px rgba(139, 92, 246, 0.25), inset 0 1px 0 #ffffff; }

                .wm-field-group { margin-bottom: 0.82rem; }
                .wm-field-label { display: block; font-size: 0.69rem; font-weight: 500; color: #475569; margin-bottom: 0.32rem; }
                .wm-two-col { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.55rem; }
                .wm-input {
                    width: 100%; min-width: 0; padding: 0.46rem 0.62rem; font-size: 0.76rem; font-weight: 500;
                    border: 1px solid rgba(15, 23, 42, 0.12); border-radius: 10px; outline: none; color: #0f172a; background: #ffffff; box-sizing: border-box;
                }
                .wm-input:focus { border-color: #8b5cf6; box-shadow: 0 0 0 3px rgba(139, 92, 246, 0.12); }
                .wm-color-row { display: flex; align-items: center; gap: 0.38rem; }
                .wm-color-swatch { width: 34px; height: 32px; border: 1px solid rgba(15, 23, 42, 0.12); border-radius: 9px; padding: 2px; background: #ffffff; cursor: pointer; flex-shrink: 0; }

                .wm-option-row { display: grid; gap: 0.3rem; }
                .wm-option-row.two { grid-template-columns: repeat(2, minmax(0, 1fr)); }
                .wm-option-row.three { grid-template-columns: repeat(3, minmax(0, 1fr)); }
                .wm-option-row.four { grid-template-columns: repeat(4, minmax(0, 1fr)); }
                .wm-option-pill {
                    background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.1); border-radius: 10px;
                    padding: 0.38rem 0.25rem; font-size: 0.67rem; font-weight: 500; color: #475569; cursor: pointer;
                    display: inline-flex; align-items: center; justify-content: center; gap: 0.25rem; transition: all 0.15s ease;
                    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
                }
                .wm-option-pill:hover { border-color: rgba(139, 92, 246, 0.32); color: #8b5cf6; }
                .wm-option-pill.active { background: linear-gradient(135deg, #a78bfa 0%, #8b5cf6 100%); color: #ffffff; border-color: transparent; font-weight: 550; }

                .wm-slider-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.2rem; }
                .wm-slider-head .wm-field-label { margin-bottom: 0; }
                .wm-slider-val { font-size: 0.67rem; font-weight: 600; color: #8b5cf6; }
                .wm-range { width: 100%; accent-color: #8b5cf6; cursor: pointer; }

                .wm-logo-picker {
                    width: 100%; padding: 0.55rem 0.7rem; border: 1.5px dashed rgba(139, 92, 246, 0.3); border-radius: 12px;
                    background: rgb(248, 245, 255); color: #64748b; font-size: 0.73rem; font-weight: 500; cursor: pointer;
                    display: flex; align-items: center; justify-content: center;
                }
                .wm-logo-preview-row { display: inline-flex; align-items: center; gap: 0.5rem; color: #0f172a; }
                .wm-logo-thumb { width: 24px; height: 24px; object-fit: contain; }

                .wm-toggle-row {
                    display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; margin-bottom: 0.75rem;
                    background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.08); border-radius: 11px;
                    padding: 0.45rem 0.68rem; font-size: 0.73rem; font-weight: 550; color: #334155; cursor: pointer;
                }
                .wm-toggle-row.compact { margin-bottom: 0; padding: 0.38rem 0.55rem; }
                .wm-toggle-row input { accent-color: #8b5cf6; width: 15px; height: 15px; cursor: pointer; }

                .wm-per-pdf-list { display: flex; flex-direction: column; gap: 0.35rem; margin-bottom: 0.75rem; max-height: 140px; overflow-y: auto; }
                .wm-per-pdf-row { display: flex; align-items: center; gap: 0.4rem; font-size: 0.7rem; color: #334155; }
                .wm-per-pdf-row span { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .wm-per-start { width: 52px !important; padding: 0.25rem 0.35rem !important; text-align: center; }

                .wm-export-divider { height: 1px; background: rgba(15, 23, 42, 0.07); margin: 0.75rem 0; }
                .wm-filename-row { display: flex; align-items: center; gap: 0.4rem; }
                .wm-ext-badge { font-size: 0.68rem; font-weight: 550; color: #8b5cf6; background: rgba(139, 92, 246, 0.1); padding: 0.4rem 0.55rem; border-radius: 10px; flex-shrink: 0; }

                .wm-export-btn {
                    width: 100%; border: none; padding: 0.74rem 1rem; font-weight: 550;
                    display: flex; align-items: center; justify-content: center; gap: 7px;
                    cursor: pointer; transition: all 0.2s ease; font-size: 0.82rem; border-radius: 999px; color: #ffffff;
                    background: linear-gradient(135deg, #a78bfa 0%, #8b5cf6 100%);
                    box-shadow: 0 8px 18px -6px rgba(139, 92, 246, 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.32);
                }
                .wm-export-btn:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 10px 22px -6px rgba(139, 92, 246, 0.44), inset 0 1px 0 rgba(255, 255, 255, 0.32); }
                .wm-export-btn:disabled { opacity: 0.45; cursor: not-allowed; background: #cbd5e1 !important; box-shadow: none !important; color: #64748b !important; }

                /* Post-Download Completion & Other Tools */
                .wm-complete-wrap { width: 100%; max-width: 720px; margin: 0.75rem auto 0; display: flex; flex-direction: column; gap: 1.5rem; }
                .wm-complete-card {
                    background: linear-gradient(180deg, #ffffff 0%, rgb(249, 247, 255) 100%);
                    border: 1px solid rgba(139, 92, 246, 0.16); border-radius: 22px; padding: 1.35rem;
                    box-shadow: var(--wm-depth-card); display: flex; flex-direction: column; gap: 1rem;
                }
                .wm-complete-top { display: flex; flex-direction: column; align-items: flex-start; gap: 0.45rem; }
                .wm-complete-badge { display: inline-flex; align-items: center; gap: 0.35rem; padding: 0.28rem 0.72rem; border-radius: 999px; background: #ecfdf5; border: 1px solid rgba(16, 185, 129, 0.22); color: #059669; font-size: 0.72rem; font-weight: 550; }
                .wm-complete-heading { margin: 0; font-size: 1.12rem; font-weight: 600; color: #0f172a; letter-spacing: -0.015em; }
                .wm-final-file-well {
                    background: linear-gradient(135deg, rgb(245, 240, 255) 0%, rgb(235, 224, 254) 52%, rgb(242, 236, 255) 100%);
                    border: 1px solid rgba(139, 92, 246, 0.16); border-radius: 16px; padding: 0.85rem; box-shadow: var(--wm-depth-inset-lg);
                }
                .wm-final-file-row { background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.08); border-radius: 0; padding: 0.7rem 0.85rem; display: flex; align-items: center; gap: 0.85rem; box-shadow: 0 6px 14px -8px rgba(15, 23, 42, 0.12); }
                .wm-final-thumb { width: 44px; height: 58px; border: 1px solid rgba(15, 23, 42, 0.1); border-radius: 0; background: #f8fafc; display: flex; align-items: center; justify-content: center; overflow: hidden; flex-shrink: 0; }
                .wm-final-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
                .wm-final-meta-col { min-width: 0; flex: 1; }
                .wm-final-filename { margin: 0 0 0.22rem; font-size: 0.92rem; font-weight: 600; color: #0f172a; word-break: break-word; }
                .wm-final-specs { margin: 0; font-size: 0.74rem; font-weight: 450; color: #64748b; }
                .wm-complete-actions { display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap; }
                .wm-download-again-btn { flex: 1; min-width: 170px; }
                .wm-secondary-pill-btn {
                    display: inline-flex; align-items: center; justify-content: center; gap: 0.32rem; padding: 0.72rem 1.05rem;
                    border-radius: 999px; border: 1px solid rgba(15, 23, 42, 0.12); background: #ffffff; color: #334155;
                    font-size: 0.8rem; font-weight: 550; cursor: pointer; transition: all 0.18s ease;
                }
                .wm-secondary-pill-btn:hover { border-color: rgba(139, 92, 246, 0.35); color: #8b5cf6; }

                .wm-other-tools-section { display: flex; flex-direction: column; gap: 0.72rem; }
                .wm-other-tools-header { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
                .wm-other-tools-header h3 { margin: 0; font-size: 0.9rem; font-weight: 550; color: #0f172a; }
                .wm-all-tools-link { display: inline-flex; align-items: center; gap: 0.28rem; border: none; background: transparent; color: #8b5cf6; font-size: 0.76rem; font-weight: 550; cursor: pointer; padding: 0.2rem 0.1rem; }
                .wm-other-tools-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(195px, 1fr)); gap: 0.65rem; }
                .wm-other-tool-card {
                    display: flex; align-items: center; gap: 0.65rem; padding: 0.72rem 0.85rem; background: #ffffff;
                    border: 1px solid rgba(15, 23, 42, 0.08); border-radius: 16px;
                    box-shadow: 0 6px 16px -10px rgba(15, 23, 42, 0.12), inset 0 1px 0 #ffffff; cursor: pointer; text-align: left;
                    transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
                }
                .wm-other-tool-card:hover { transform: translateY(-2px); border-color: rgba(139, 92, 246, 0.3); box-shadow: 0 10px 22px -10px rgba(139, 92, 246, 0.22); }
                .wm-other-tool-icon { width: 34px; height: 34px; border-radius: 10px; background: rgba(139, 92, 246, 0.1); color: #8b5cf6; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
                .wm-other-tool-text { display: flex; flex-direction: column; min-width: 0; flex: 1; }
                .wm-other-tool-text strong { font-size: 0.78rem; font-weight: 550; color: #0f172a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .wm-other-tool-text span { font-size: 0.67rem; font-weight: 450; color: #64748b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .wm-other-tool-arrow { color: #94a3b8; flex-shrink: 0; }

                .error-toast { position: fixed; bottom: 2rem; left: 50%; transform: translateX(-50%); background: #ffffff; padding: 0.85rem 1.35rem; border-radius: 14px; box-shadow: 0 20px 40px rgba(15, 23, 42, 0.14); display: flex; align-items: center; gap: 10px; z-index: 10000; border: 1px solid #fee2e2; font-size: 0.82rem; }
                .success-toast { position: fixed; bottom: 2rem; left: 50%; transform: translateX(-50%); color: #ffffff; padding: 0.78rem 1.35rem; border-radius: 999px; display: flex; align-items: center; gap: 10px; z-index: 10000; font-size: 0.82rem; font-weight: 550; box-shadow: 0 20px 40px rgba(15, 23, 42, 0.2); background: #0f172a; }
                .toast-close-btn { background: none; border: none; color: #94a3b8; cursor: pointer; }
                .spin { animation: spin 1s linear infinite; }
                @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }

                @media (max-width: 768px) {
                    .pdf-watermark-container { padding-top: 0 !important; padding-bottom: 5.5rem !important; }
                    .wm-header { margin: 0 -0.75rem 0.85rem; padding: calc(env(safe-area-inset-top, 0px) + 0.65rem) 0.75rem 0.65rem; }
                    .wm-title { font-size: 0.94rem; }
                    .wm-dropzone { height: 148px; }
                    .wm-cap-item { padding: 0.38rem 0.42rem; gap: 0.3rem; }
                    .wm-cap-text h3 { font-size: 0.66rem; }
                    .wm-files-well { padding: 0.55rem; border-radius: 16px; }
                    .wm-preview-well { padding: 0.72rem; border-radius: 16px; min-height: 260px; }
                    .wm-preview-img { max-height: 300px; }
                    .wm-summary-card { position: static; margin-top: 0.25rem; padding: 1rem; }
                    .wm-complete-card { padding: 1rem; border-radius: 18px; }
                    .wm-other-tools-grid { grid-template-columns: 1fr; }
                }
            `}</style>
        </main>
    );
};

export default PdfWatermark;
