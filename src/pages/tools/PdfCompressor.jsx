import SEO from '../../components/SEO';
import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
    ChevronLeft, ChevronRight, ChevronDown, Upload, FileText, Download,
    RefreshCw, AlertCircle, Check, X,
    Maximize2, Sparkles, Scale
} from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument } from 'pdf-lib';
import { consumeHandoffFiles } from '../../services/toolHandoffStore';
import ToolChainActions from '../../components/ToolChainActions';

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
        <div className={`pc-dropdown ${open ? 'is-open' : ''}`} ref={containerRef}>
            <button
                type="button"
                className="pc-dropdown-trigger"
                onClick={() => setOpen((prev) => !prev)}
                aria-haspopup="listbox"
                aria-expanded={open}
                aria-label={ariaLabel}
            >
                <span className="pc-dropdown-value">{selectedOption?.label}</span>
                <ChevronDown size={13} className="pc-dropdown-chevron" />
            </button>

            {open && (
                <div className="pc-dropdown-menu" role="listbox">
                    {options.map((opt) => {
                        const isSelected = opt.value === value;
                        return (
                            <button
                                key={opt.value}
                                type="button"
                                role="option"
                                aria-selected={isSelected}
                                className={`pc-dropdown-item ${isSelected ? 'is-selected' : ''}`}
                                onClick={() => {
                                    onChange(opt.value);
                                    setOpen(false);
                                }}
                            >
                                <span className="pc-dropdown-item-label">{opt.label}</span>
                                {isSelected && <Check size={12} className="pc-dropdown-check" />}
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

const UNIT_OPTIONS = [
    { value: 'KB', label: 'KB' },
    { value: 'MB', label: 'MB' }
];

const PdfCompressor = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const [file, setFile] = useState(null);
    const [originalSize, setOriginalSize] = useState(0);
    const [pageCount, setPageCount] = useState(0);
    const [thumbnails, setThumbnails] = useState([]);
    const [optimizedThumbnails, setOptimizedThumbnails] = useState([]);

    // User-driven target size (starts empty with placeholder, no auto-compression)
    const [targetSize, setTargetSize] = useState('');
    const [sizeUnit, setSizeUnit] = useState('KB');

    // Optimized PDF stats
    const [optimizedUrl, setOptimizedUrl] = useState('');
    const [optimizedSize, setOptimizedSize] = useState(0);
    const [optimizedQuality, setOptimizedQuality] = useState(null);
    const [optimizedScale, setOptimizedScale] = useState(null);

    const [outputName, setOutputName] = useState('compressed_document');
    const [processing, setProcessing] = useState(false);
    const [loading, setLoading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [loadingStatus, setLoadingStatus] = useState('');
    const [success, setSuccess] = useState(null);
    const [error, setError] = useState(null);
    const [currentStep, setCurrentStep] = useState('metadata'); // 'metadata' | 'compressing' | 'finalizing'
    const [isDraggingOver, setIsDraggingOver] = useState(false);

    // Fullscreen Preview Modal State: { source: 'original' | 'optimized', index: number } | null
    const [fullscreenPage, setFullscreenPage] = useState(null);
    const [highResPreviewUrl, setHighResPreviewUrl] = useState(null);
    const touchStartRef = useRef(null);

    const fileInputRef = useRef(null);
    const pdfDocRef = useRef(null);
    const sourceCanvasesRef = useRef([]);
    const optimizedBlobRef = useRef(null);

    useEffect(() => {
        return () => {
            if (optimizedUrl) URL.revokeObjectURL(optimizedUrl);
        };
    }, [optimizedUrl]);

    // Lock body scroll & keyboard navigation when fullscreen preview is open
    useEffect(() => {
        if (!fullscreenPage) {
            document.body.style.overflow = '';
            setHighResPreviewUrl(null);
            return;
        }
        document.body.style.overflow = 'hidden';

        const total = fullscreenPage.source === 'optimized'
            ? optimizedThumbnails.length
            : thumbnails.length;

        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                setFullscreenPage(null);
            } else if (e.key === 'ArrowLeft') {
                setFullscreenPage(prev => (prev && prev.index > 0 ? { ...prev, index: prev.index - 1 } : prev));
            } else if (e.key === 'ArrowRight') {
                setFullscreenPage(prev => (prev && prev.index < total - 1 ? { ...prev, index: prev.index + 1 } : prev));
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => {
            document.body.style.overflow = '';
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [fullscreenPage, thumbnails.length, optimizedThumbnails.length]);

    // Render crisp high-resolution page when viewing original page in fullscreen
    useEffect(() => {
        if (!fullscreenPage || fullscreenPage.source !== 'original' || !pdfDocRef.current) {
            setHighResPreviewUrl(null);
            return;
        }
        let cancelled = false;
        setHighResPreviewUrl(null);
        pdfDocRef.current.getPage(fullscreenPage.index + 1).then(async (page) => {
            const viewport = page.getViewport({ scale: 1.8 });
            const canvas = document.createElement('canvas');
            canvas.width = viewport.width;
            canvas.height = viewport.height;
            const context = canvas.getContext('2d');
            context.fillStyle = '#ffffff';
            context.fillRect(0, 0, canvas.width, canvas.height);
            await page.render({ canvasContext: context, viewport }).promise;
            if (!cancelled) {
                setHighResPreviewUrl(canvas.toDataURL('image/webp'));
            }
        }).catch(() => {});
        return () => {
            cancelled = true;
        };
    }, [fullscreenPage]);

    const processSelectedFile = async (selectedFile) => {
        if (!selectedFile || (selectedFile.type !== 'application/pdf' && !selectedFile.name.toLowerCase().endsWith('.pdf'))) {
            setError("Please upload a valid PDF document.");
            setTimeout(() => setError(null), 3000);
            return;
        }

        setError(null);
        setSuccess(null);
        setLoading(true);
        setProcessing(false);
        setUploadProgress(5);
        setCurrentStep('metadata');
        setLoadingStatus(`Reading ${selectedFile.name}...`);

        optimizedBlobRef.current = null;
        setOptimizedUrl('');
        setOptimizedSize(0);
        setOptimizedThumbnails([]);
        setOptimizedQuality(null);
        setOptimizedScale(null);
        setTargetSize('');
        setSizeUnit('KB');

        setFile(selectedFile);
        setOriginalSize(selectedFile.size);
        sourceCanvasesRef.current = [];

        const rawName = selectedFile.name.replace(/\.pdf$/i, '') || 'compressed_document';
        setOutputName(`${rawName}_compressed`);

        try {
            const arrayBuffer = await selectedFile.arrayBuffer();
            const data = new Uint8Array(arrayBuffer);
            const loadingTask = pdfjsLib.getDocument({ data });
            const pdf = await loadingTask.promise;

            pdfDocRef.current = pdf;
            setPageCount(pdf.numPages);

            const thumbs = [];
            for (let i = 1; i <= pdf.numPages; i++) {
                setLoadingStatus(`Rendering page ${i} of ${pdf.numPages}...`);
                const page = await pdf.getPage(i);
                const viewport = page.getViewport({ scale: 0.65 });
                const canvas = document.createElement('canvas');
                canvas.width = viewport.width;
                canvas.height = viewport.height;
                const context = canvas.getContext('2d');
                context.fillStyle = '#ffffff';
                context.fillRect(0, 0, canvas.width, canvas.height);

                await page.render({ canvasContext: context, viewport }).promise;
                thumbs.push(canvas.toDataURL('image/jpeg', 0.85));
                setUploadProgress(Math.max(8, Math.round((i / pdf.numPages) * 95)));
            }
            setThumbnails(thumbs);
            setUploadProgress(100);
            setLoadingStatus('All pages ready');
            await new Promise(resolve => setTimeout(resolve, 280));
        } catch (err) {
            console.error("PDF Parsing failed:", err);
            setError("Failed to open or load PDF document.");
            setFile(null);
        } finally {
            setLoading(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    const handoffLoadedRef = useRef(false);
    useEffect(() => {
        if (handoffLoadedRef.current) return;
        const params = new URLSearchParams(location.search);
        if (!params.get('handoff')) return;
        handoffLoadedRef.current = true;
        const handoff = consumeHandoffFiles();
        if (handoff?.files?.[0]) {
            processSelectedFile(handoff.files[0]);
        }
        navigate('/workspace/pdf-compressor', { replace: true });
    });

    const handleFileSelect = (e) => {
        const selectedFile = e.target.files?.[0];
        if (selectedFile) processSelectedFile(selectedFile);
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
        const droppedFile = e.dataTransfer?.files?.[0];
        if (droppedFile) processSelectedFile(droppedFile);
    };

    // Render PDF pages once at base 1.6x resolution for fast multi-pass binary search
    const ensureSourceCanvases = async (pdfjsDoc) => {
        if (sourceCanvasesRef.current.length === pdfjsDoc.numPages) {
            return sourceCanvasesRef.current;
        }
        const rendered = [];
        for (let i = 1; i <= pdfjsDoc.numPages; i++) {
            setLoadingStatus(`Preparing page ${i} of ${pdfjsDoc.numPages}...`);
            const page = await pdfjsDoc.getPage(i);
            const originalViewport = page.getViewport({ scale: 1.0 });
            const maxDim = Math.max(originalViewport.width, originalViewport.height);
            const baseScale = Math.min(1.6, 1800 / Math.max(1, maxDim));
            const viewport = page.getViewport({ scale: baseScale });

            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(viewport.width));
            canvas.height = Math.max(1, Math.round(viewport.height));
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            await page.render({ canvasContext: ctx, viewport }).promise;
            rendered.push({
                canvas,
                ptWidth: originalViewport.width,
                ptHeight: originalViewport.height
            });
            setUploadProgress(Math.max(8, Math.round((i / pdfjsDoc.numPages) * 28)));
        }
        sourceCanvasesRef.current = rendered;
        return rendered;
    };

    const buildPdfFromCanvases = async (sourcePages, scale, quality) => {
        const outPdfDoc = await PDFDocument.create();
        const pagePreviews = [];
        const scratch = document.createElement('canvas');
        const scratchCtx = scratch.getContext('2d');

        for (let i = 0; i < sourcePages.length; i++) {
            const { canvas: srcCanvas, ptWidth, ptHeight } = sourcePages[i];
            const targetW = Math.max(120, Math.round(srcCanvas.width * scale));
            const targetH = Math.max(120, Math.round(srcCanvas.height * scale));

            scratch.width = targetW;
            scratch.height = targetH;
            scratchCtx.fillStyle = '#ffffff';
            scratchCtx.fillRect(0, 0, targetW, targetH);
            scratchCtx.imageSmoothingEnabled = true;
            scratchCtx.imageSmoothingQuality = 'high';
            scratchCtx.drawImage(srcCanvas, 0, 0, targetW, targetH);

            const jpegDataUrl = scratch.toDataURL('image/jpeg', quality);
            pagePreviews.push(jpegDataUrl);

            const base64Data = jpegDataUrl.split(',')[1];
            const imageBytes = Uint8Array.from(atob(base64Data), c => c.charCodeAt(0));
            const embeddedImage = await outPdfDoc.embedJpg(imageBytes);
            const outPage = outPdfDoc.addPage([ptWidth, ptHeight]);

            outPage.drawImage(embeddedImage, {
                x: 0,
                y: 0,
                width: ptWidth,
                height: ptHeight
            });
        }

        const pdfBytes = await outPdfDoc.save();
        return {
            blob: new Blob([pdfBytes], { type: 'application/pdf' }),
            pagePreviews,
            scale,
            quality
        };
    };

    const mapParamToScaleQuality = (t) => {
        const clamped = Math.max(0, Math.min(1, t));
        if (clamped >= 0.55) {
            const u = (clamped - 0.55) / 0.45;
            return {
                scale: 0.85 + 0.15 * u,
                quality: 0.52 + 0.42 * u
            };
        }
        const u = clamped / 0.55;
        return {
            scale: 0.22 + 0.63 * u,
            quality: 0.10 + 0.42 * u
        };
    };

    const handleCompress = async () => {
        const numericTarget = parseFloat(targetSize);
        if (!file || !numericTarget || numericTarget <= 0) {
            setError("Enter a valid target file size.");
            setTimeout(() => setError(null), 3000);
            return;
        }

        setProcessing(true);
        setUploadProgress(5);
        setCurrentStep('compressing');
        setLoadingStatus('Analyzing...');
        setError(null);

        try {
            const pdfjsDoc = pdfDocRef.current || await (async () => {
                const arrayBuffer = await file.arrayBuffer();
                const data = new Uint8Array(arrayBuffer);
                const loadingTask = pdfjsLib.getDocument({ data });
                const pdf = await loadingTask.promise;
                pdfDocRef.current = pdf;
                return pdf;
            })();

            const targetBytes = Math.round(numericTarget * (sizeUnit === 'KB' ? 1000 : 1000 * 1000));

            if (targetBytes >= originalSize) {
                setCurrentStep('finalizing');
                setLoadingStatus('Already within target size');
                setUploadProgress(100);
                await new Promise(resolve => setTimeout(resolve, 200));

                optimizedBlobRef.current = file;
                setOptimizedUrl(URL.createObjectURL(file));
                setOptimizedSize(file.size);
                setOptimizedScale(1.0);
                setOptimizedQuality(1.0);
                setOptimizedThumbnails(thumbnails);
                return;
            }

            const sourcePages = await ensureSourceCanvases(pdfjsDoc);
            const targetLabel = `${numericTarget} ${sizeUnit}`;

            // Probe highest quality first (t = 1.0)
            setLoadingStatus(`Fitting to ${targetLabel} · Pass 1...`);
            setUploadProgress(35);
            await new Promise(r => setTimeout(r, 0));

            const maxParams = mapParamToScaleQuality(1.0);
            let probeMax = await buildPdfFromCanvases(sourcePages, maxParams.scale, maxParams.quality);
            let bestUnder = probeMax.blob.size <= targetBytes ? probeMax : null;
            let smallestOverall = probeMax;

            // If 1.6x quality is already smaller than targetBytes, optionally try 1.25x scale for closer crispness
            if (bestUnder && bestUnder.blob.size < targetBytes * 0.85) {
                setLoadingStatus(`Refining crispness near ${targetLabel}...`);
                setUploadProgress(65);
                await new Promise(r => setTimeout(r, 0));
                const ultraCrisp = await buildPdfFromCanvases(sourcePages, 1.25, 0.96);
                if (ultraCrisp.blob.size <= targetBytes && ultraCrisp.blob.size > bestUnder.blob.size) {
                    bestUnder = ultraCrisp;
                }
            } else if (!bestUnder) {
                // Binary search across continuous [0.0, 1.0] to match targetBytes closely
                let lo = 0.0;
                let hi = 1.0;
                const maxIterations = 7;

                for (let iter = 1; iter <= maxIterations; iter++) {
                    const mid = (lo + hi) / 2;
                    const { scale, quality } = mapParamToScaleQuality(mid);

                    setLoadingStatus(`Fitting ${targetLabel} · Pass ${iter}/${maxIterations} (${formatBytes(smallestOverall.blob.size)})`);
                    setUploadProgress(35 + Math.round((iter / maxIterations) * 58));
                    await new Promise(r => setTimeout(r, 0));

                    const candidate = await buildPdfFromCanvases(sourcePages, scale, quality);
                    if (candidate.blob.size < smallestOverall.blob.size) {
                        smallestOverall = candidate;
                    }

                    if (candidate.blob.size <= targetBytes) {
                        if (!bestUnder || candidate.blob.size > bestUnder.blob.size) {
                            bestUnder = candidate;
                        }
                        lo = mid;
                        if (candidate.blob.size >= targetBytes * 0.96) {
                            break;
                        }
                    } else {
                        hi = mid;
                    }
                }

                // Ultra-low fallback if target is extremely tight
                if (!bestUnder) {
                    setLoadingStatus(`Applying maximum reduction for ${targetLabel}...`);
                    setUploadProgress(95);
                    await new Promise(r => setTimeout(r, 0));
                    const ultraLow = await buildPdfFromCanvases(sourcePages, 0.16, 0.06);
                    if (ultraLow.blob.size < smallestOverall.blob.size) {
                        smallestOverall = ultraLow;
                    }
                    if (ultraLow.blob.size <= targetBytes) {
                        bestUnder = ultraLow;
                    }
                }
            }

            const chosen = bestUnder || smallestOverall;

            setCurrentStep('finalizing');
            setLoadingStatus('Finalizing optimized PDF...');
            setUploadProgress(100);
            await new Promise(resolve => setTimeout(resolve, 300));

            const useOriginal = chosen.blob.size > originalSize;
            const finalBlob = useOriginal ? file : chosen.blob;
            optimizedBlobRef.current = finalBlob;

            setOptimizedUrl(URL.createObjectURL(finalBlob));
            setOptimizedSize(finalBlob.size);
            setOptimizedScale(useOriginal ? 1.0 : chosen.scale);
            setOptimizedQuality(useOriginal ? 1.0 : chosen.quality);
            setOptimizedThumbnails(useOriginal ? thumbnails : chosen.pagePreviews);
        } catch (err) {
            console.error("PDF compression failure:", err);
            setError("An error occurred during PDF optimization.");
        } finally {
            setProcessing(false);
        }
    };

    const handleDownload = () => {
        const blobToDownload = optimizedBlobRef.current;
        if (!blobToDownload && !optimizedUrl) return;

        const finalName = `${outputName.trim().replace(/\.pdf$/i, '') || 'compressed_document'}.pdf`;
        const downloadUrl = blobToDownload ? URL.createObjectURL(blobToDownload) : optimizedUrl;
        const link = document.createElement('a');
        link.href = downloadUrl;
        link.download = finalName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        if (blobToDownload) {
            setTimeout(() => URL.revokeObjectURL(downloadUrl), 1500);
        }

        setSuccess("Downloaded.");
        setTimeout(() => setSuccess(null), 3000);
    };

    const reset = () => {
        if (optimizedUrl) URL.revokeObjectURL(optimizedUrl);
        optimizedBlobRef.current = null;
        setFile(null);
        setOriginalSize(0);
        setPageCount(0);
        setThumbnails([]);
        setOptimizedThumbnails([]);
        setOptimizedUrl('');
        setOptimizedSize(0);
        setOptimizedQuality(null);
        setOptimizedScale(null);
        setTargetSize('');
        setFullscreenPage(null);
        setError(null);
        setSuccess(null);
        pdfDocRef.current = null;
        sourceCanvasesRef.current = [];
        setCurrentStep('metadata');
        setUploadProgress(0);
    };

    const formatBytes = (bytes) => {
        if (!bytes) return '0 B';
        const k = 1000;
        if (bytes < k) return `${bytes} B`;
        if (bytes < k * k) return `${parseFloat((bytes / k).toFixed(2))} KB`;
        return `${parseFloat((bytes / (k * k)).toFixed(2))} MB`;
    };

    const compressionPercent = () => {
        if (!originalSize || !optimizedSize) return 0;
        const diff = originalSize - optimizedSize;
        const percent = (diff / originalSize) * 100;
        return percent > 0 ? Math.round(percent) : 0;
    };

    const suggestedKb = originalSize ? Math.max(50, Math.round((originalSize / 1000) * 0.6)) : 300;
    const suggestedPlaceholder = sizeUnit === 'KB'
        ? `e.g. ${suggestedKb}`
        : `e.g. ${Math.max(0.1, (suggestedKb / 1000).toFixed(1))}`;

    const ringRadius = 42;
    const ringCircumference = 2 * Math.PI * ringRadius;
    const ringOffset = ringCircumference - (uploadProgress / 100) * ringCircumference;

    const uploadStages = processing
        ? [
            { key: 'metadata', label: 'Read' },
            { key: 'compressing', label: 'Compress' },
            { key: 'finalizing', label: 'Finalize' }
        ]
        : [
            { key: 'metadata', label: 'Read' },
            { key: 'render', label: 'Render' },
            { key: 'ready', label: 'Ready' }
        ];

    const activeStageIndex = processing
        ? uploadStages.findIndex(s => s.key === currentStep)
        : (uploadProgress >= 100 ? 2 : (uploadProgress >= 20 ? 1 : 0));

    const fullscreenList = fullscreenPage?.source === 'optimized' ? optimizedThumbnails : thumbnails;
    const fullscreenImgSrc = fullscreenPage
        ? (fullscreenPage.source === 'original' && highResPreviewUrl
            ? highResPreviewUrl
            : fullscreenList[fullscreenPage.index])
        : null;

    const handleFullscreenTouchStart = (e) => {
        if (e.touches.length !== 1) return;
        touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    };

    const handleFullscreenTouchEnd = (e) => {
        if (!touchStartRef.current || !fullscreenPage || e.changedTouches.length !== 1) return;
        const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
        const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
        touchStartRef.current = null;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) {
            if (dx < 0 && fullscreenPage.index < fullscreenList.length - 1) {
                setFullscreenPage(prev => ({ ...prev, index: prev.index + 1 }));
            } else if (dx > 0 && fullscreenPage.index > 0) {
                setFullscreenPage(prev => ({ ...prev, index: prev.index - 1 }));
            }
        }
    };

    return (
        <main className="pop-in pc-page">
            <SEO
                title="PDF Size Optimizer"
                description="Compress PDF files to your exact target KB or MB locally in your browser."
            />

            {/* Full-Width Header (No icon containers) */}
            <header className="pc-header">
                <div className="pc-header-left">
                    <button
                        type="button"
                        onClick={() => navigate('/workspace')}
                        className="pc-bare-icon-btn"
                        aria-label="Back to Workspace"
                        title="Back"
                    >
                        <ChevronLeft size={19} strokeWidth={2.2} />
                    </button>
                    <div className="pc-header-brand">
                        <FileText size={17} strokeWidth={2.2} className="pc-brand-icon" />
                        <h1 className="pc-title">PDF Optimizer</h1>
                    </div>
                </div>

                {file && (
                    <button
                        type="button"
                        onClick={reset}
                        className="pc-clear-btn"
                        title="Start over"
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
                accept="application/pdf"
                style={{ display: 'none' }}
            />

            {/* Empty State */}
            {!file ? (
                <section className="pc-empty-wrap">
                    <div
                        onClick={() => fileInputRef.current?.click()}
                        onDragOver={handleDragOver}
                        onDragLeave={handleDragLeave}
                        onDrop={handleDrop}
                        className={`pc-dropzone ${isDraggingOver ? 'is-dragging' : ''}`}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                fileInputRef.current?.click();
                            }
                        }}
                    >
                        <div className="pc-hero-emblem" aria-hidden="true">
                            <div className="pc-paper-card pc-paper-back">
                                <span className="pc-mini-line" />
                                <span className="pc-mini-line short" />
                            </div>
                            <div className="pc-paper-card pc-paper-front">
                                <span className="pc-mini-badge">KB</span>
                            </div>
                            <div className="pc-dropzone-icon">
                                <Upload size={22} strokeWidth={2.1} />
                            </div>
                        </div>

                        <h2 className="pc-dropzone-title">
                            Drop PDF or <span>browse</span>
                        </h2>
                        <p className="pc-dropzone-sub">
                            Compress to your target KB or MB
                        </p>
                    </div>

                    <div className="pc-capabilities">
                        <div className="pc-cap-item">
                            <Scale size={18} className="pc-cap-bare-icon is-rose" />
                            <div className="pc-cap-text">
                                <h3>Target Size</h3>
                                <p>Exact KB or MB</p>
                            </div>
                        </div>

                        <div className="pc-cap-item">
                            <Maximize2 size={18} className="pc-cap-bare-icon is-blue" />
                            <div className="pc-cap-text">
                                <h3>Page Preview</h3>
                                <p>Fullscreen inspect</p>
                            </div>
                        </div>

                        <div className="pc-cap-item">
                            <Sparkles size={18} className="pc-cap-bare-icon is-green" />
                            <div className="pc-cap-text">
                                <h3>Local Only</h3>
                                <p>Browser processing</p>
                            </div>
                        </div>
                    </div>
                </section>
            ) : (
                /* Full-Width Active Workspace */
                <div className="pc-workspace-grid">
                    {/* Left: Dual All-Page Comparison View */}
                    <div className="pc-compare-grid">
                        {/* Original Panel */}
                        <section className="pc-card pc-panel-card">
                            <div className="pc-card-header">
                                <span className="pc-card-title">Original ({pageCount})</span>
                                <span className="pc-pill-meta">{formatBytes(originalSize)}</span>
                            </div>

                            <div className="pc-deck-stage">
                                {thumbnails.length > 0 ? (
                                    <div className="pc-pages-grid">
                                        {thumbnails.map((url, idx) => (
                                            <button
                                                key={idx}
                                                type="button"
                                                className="pc-deck-sheet"
                                                onClick={() => setFullscreenPage({ source: 'original', index: idx })}
                                                title={`View Page ${idx + 1} fullscreen`}
                                            >
                                                <div className="pc-sheet-img-wrap">
                                                    <img src={url} alt={`Original page ${idx + 1}`} />
                                                    <span className="pc-sheet-zoom" aria-hidden="true">
                                                        <Maximize2 size={12} />
                                                    </span>
                                                </div>
                                                <span className="pc-sheet-lbl">P{idx + 1}</span>
                                            </button>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="pc-preview-state">
                                        <RefreshCw className="spin" size={20} />
                                        <span>Rendering pages...</span>
                                    </div>
                                )}
                            </div>

                            <div className="pc-panel-footer">
                                <span>{pageCount} pages</span>
                                <span className="pc-footer-name" title={file.name}>{file.name}</span>
                            </div>
                        </section>

                        {/* Compressed Panel */}
                        <section className={`pc-card pc-panel-card pc-optimized-panel ${!optimizedUrl && !processing ? 'is-pending' : ''}`}>
                            <div className="pc-card-header">
                                <span className="pc-card-title">
                                    Optimized {optimizedThumbnails.length > 0 ? `(${optimizedThumbnails.length})` : ''}
                                </span>
                                <div className="pc-opt-badges">
                                    {processing ? (
                                        <span className="pc-pill-meta">{uploadProgress}%</span>
                                    ) : optimizedUrl ? (
                                        <>
                                            <span className="pc-pill-green">{formatBytes(optimizedSize)}</span>
                                            {Number(compressionPercent()) > 0 && (
                                                <span className="pc-pill-save">-{compressionPercent()}%</span>
                                            )}
                                        </>
                                    ) : (
                                        <span className="pc-pill-meta">Pending</span>
                                    )}
                                </div>
                            </div>

                            <div className="pc-deck-stage">
                                {processing ? (
                                    <div className="pc-preview-state">
                                        <RefreshCw className="spin" size={20} style={{ color: '#e11d48' }} />
                                        <span>{loadingStatus || 'Compressing...'}</span>
                                        <div className="pc-inline-progress-track">
                                            <div className="pc-inline-progress-fill" style={{ width: `${uploadProgress}%` }} />
                                        </div>
                                    </div>
                                ) : optimizedThumbnails.length > 0 ? (
                                    <div className="pc-pages-grid">
                                        {optimizedThumbnails.map((url, idx) => (
                                            <button
                                                key={idx}
                                                type="button"
                                                className="pc-deck-sheet"
                                                onClick={() => setFullscreenPage({ source: 'optimized', index: idx })}
                                                title={`View Optimized Page ${idx + 1} fullscreen`}
                                            >
                                                <div className="pc-sheet-img-wrap">
                                                    <img src={url} alt={`Optimized page ${idx + 1}`} />
                                                    <span className="pc-sheet-zoom" aria-hidden="true">
                                                        <Maximize2 size={12} />
                                                    </span>
                                                </div>
                                                <span className="pc-sheet-lbl">P{idx + 1}</span>
                                            </button>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="pc-preview-state">
                                        <Scale size={20} style={{ color: '#94a3b8' }} />
                                        <span>Set size &amp; compress</span>
                                    </div>
                                )}
                            </div>

                            {optimizedScale !== null && optimizedQuality !== null && (
                                <div className="pc-panel-footer">
                                    <span>Scale {Math.round(optimizedScale * 100)}%</span>
                                    <span>Quality {Math.round(optimizedQuality * 100)}%</span>
                                </div>
                            )}
                        </section>
                    </div>

                    {/* Right: Target Size Console */}
                    <aside className="pc-sidebar">
                        <div className="pc-card pc-sidebar-card">
                            <div className="pc-panel">
                                <div className="pc-form-grid">
                                    <div className="pc-field pc-span-2">
                                        <label className="pc-label">Target Size</label>
                                        <div className="pc-target-row">
                                            <input
                                                type="number"
                                                min="0.01"
                                                step="any"
                                                className="pc-input"
                                                value={targetSize}
                                                placeholder={suggestedPlaceholder}
                                                onChange={(e) => {
                                                    const val = e.target.value;
                                                    if (val === '') {
                                                        setTargetSize('');
                                                    } else {
                                                        const parsed = parseFloat(val);
                                                        if (!isNaN(parsed)) {
                                                            setTargetSize(val);
                                                        }
                                                    }
                                                }}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Enter' && Number(targetSize) > 0) {
                                                        handleCompress();
                                                    }
                                                }}
                                            />
                                            <SmoothSelect
                                                value={sizeUnit}
                                                onChange={setSizeUnit}
                                                options={UNIT_OPTIONS}
                                                ariaLabel="Size Unit"
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="pc-output-section">
                                <div className="pc-field">
                                    <label className="pc-label">Filename</label>
                                    <div className="pc-suffix-group">
                                        <input
                                            type="text"
                                            className="pc-input pc-suffix-input"
                                            value={outputName}
                                            onChange={(e) => setOutputName(e.target.value)}
                                            placeholder="compressed"
                                        />
                                        <span className="pc-suffix-tag">.pdf</span>
                                    </div>
                                </div>

                                <div className={`pc-action-row ${optimizedUrl ? 'has-two' : ''}`}>
                                    <button
                                        type="button"
                                        className={`pc-primary-btn ${optimizedUrl ? 'is-ready' : ''}`}
                                        onClick={handleCompress}
                                        disabled={processing || !targetSize || Number(targetSize) <= 0}
                                    >
                                        <RefreshCw className={processing ? 'spin' : ''} size={14} />
                                        <span>{processing ? `Compressing ${uploadProgress}%` : (optimizedUrl ? 'Re-compress' : 'Compress')}</span>
                                    </button>

                                    {optimizedUrl && (
                                        <button
                                            type="button"
                                            className="pc-download-btn"
                                            onClick={handleDownload}
                                            disabled={processing}
                                        >
                                            <Download size={14} />
                                            <span>Download</span>
                                        </button>
                                    )}
                                </div>

                                {optimizedUrl && (
                                    <ToolChainActions
                                        currentToolId="pdf-compressor"
                                        fileCount={1}
                                        disabled={processing}
                                        title="Send compressed PDF to"
                                        onPrepareFiles={async () => {
                                            const blob = optimizedBlobRef.current;
                                            if (!blob) return [];
                                            const finalName = `${outputName.trim().replace(/\.pdf$/i, '') || 'compressed_document'}.pdf`;
                                            return [new File([blob], finalName, { type: 'application/pdf', lastModified: Date.now() })];
                                        }}
                                    />
                                )}
                            </div>
                        </div>
                    </aside>
                </div>
            )}

            {/* Fullscreen Page Preview Modal */}
            {fullscreenPage && createPortal(
                <div
                    className="pc-fullscreen-overlay"
                    onClick={() => setFullscreenPage(null)}
                    onTouchStart={handleFullscreenTouchStart}
                    onTouchEnd={handleFullscreenTouchEnd}
                >
                    <div className="pc-fullscreen-topbar" onClick={(e) => e.stopPropagation()}>
                        <span className="pc-fullscreen-badge">
                            {fullscreenPage.source === 'optimized' ? 'Optimized' : 'Original'} · Page {fullscreenPage.index + 1} of {fullscreenList.length}
                        </span>
                        <button
                            type="button"
                            className="pc-fullscreen-close"
                            onClick={() => setFullscreenPage(null)}
                            aria-label="Close fullscreen preview"
                        >
                            <X size={18} />
                        </button>
                    </div>

                    <div className="pc-fullscreen-body" onClick={(e) => e.stopPropagation()}>
                        <button
                            type="button"
                            className="pc-fs-arrow prev"
                            disabled={fullscreenPage.index <= 0}
                            onClick={() => setFullscreenPage(prev => ({ ...prev, index: prev.index - 1 }))}
                            aria-label="Previous page"
                        >
                            <ChevronLeft size={20} />
                        </button>

                        <div className="pc-fullscreen-frame">
                            {fullscreenImgSrc && (
                                <img
                                    src={fullscreenImgSrc}
                                    alt={`Fullscreen page ${fullscreenPage.index + 1}`}
                                    className="pc-fullscreen-img"
                                />
                            )}
                        </div>

                        <button
                            type="button"
                            className="pc-fs-arrow next"
                            disabled={fullscreenPage.index >= fullscreenList.length - 1}
                            onClick={() => setFullscreenPage(prev => ({ ...prev, index: prev.index + 1 }))}
                            aria-label="Next page"
                        >
                            <ChevronRight size={20} />
                        </button>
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

            {/* Creative Progress Modal Overlay */}
            {loading && createPortal(
                <div className="pc-modal-overlay">
                    <div className="pc-upload-card">
                        <div className="pc-upload-visual">
                            <svg className="pc-progress-ring" viewBox="0 0 100 100" aria-hidden="true">
                                <defs>
                                    <linearGradient id="pcRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                                        <stop offset="0%" stopColor="#f43f5e" />
                                        <stop offset="100%" stopColor="#e11d48" />
                                    </linearGradient>
                                </defs>
                                <circle cx="50" cy="50" r={ringRadius} className="pc-ring-bg" />
                                <circle
                                    cx="50"
                                    cy="50"
                                    r={ringRadius}
                                    className="pc-ring-fill"
                                    stroke="url(#pcRingGrad)"
                                    strokeDasharray={ringCircumference}
                                    strokeDashoffset={ringOffset}
                                />
                            </svg>

                            <div className="pc-scan-doc">
                                <div className="pc-scan-lines">
                                    <span />
                                    <span className="short" />
                                    <span />
                                </div>
                                <div className={`pc-scan-seal ${uploadProgress >= 60 ? 'is-stamped' : ''}`}>
                                    {uploadProgress >= 100 ? <Check size={12} strokeWidth={3} /> : 'KB'}
                                </div>
                                <div className="pc-scan-beam" />
                            </div>
                        </div>

                        {file && (
                            <div className="pc-upload-badge-row">
                                <span className="pc-upload-count">{pageCount || '...'} pages</span>
                                <span className="pc-upload-size">{formatBytes(originalSize)}</span>
                            </div>
                        )}

                        <h3 className="pc-upload-title">
                            {processing
                                ? (currentStep === 'finalizing' ? 'Finalizing PDF' : 'Optimizing Document')
                                : 'Loading Pages'}
                        </h3>
                        <p className="pc-upload-status">{loadingStatus}</p>

                        <div className="pc-depth-progress-wrap">
                            <div className="pc-depth-progress-track">
                                <div className="pc-depth-progress-fill" style={{ width: `${uploadProgress}%` }}>
                                    <span className="pc-depth-progress-glow" />
                                </div>
                            </div>
                            <span className="pc-depth-progress-pct">{uploadProgress}%</span>
                        </div>

                        <div className="pc-upload-stages">
                            {uploadStages.map((st, idx) => {
                                const isDone = idx < activeStageIndex;
                                const isCurrent = idx === activeStageIndex;
                                return (
                                    <div
                                        key={st.key}
                                        className={`pc-stage-pill ${isDone ? 'is-done' : ''} ${isCurrent ? 'is-current' : ''}`}
                                    >
                                        <span className="pc-stage-dot">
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

            <style>{`
                .pc-page {
                    width: 100%;
                    padding: 0.85rem 1.5rem 2.5rem;
                    box-sizing: border-box;
                    --pc-depth-raised: 6px 6px 14px rgba(163, 177, 198, 0.28),
                                       -6px -6px 14px rgba(255, 255, 255, 0.95);
                    --pc-depth-raised-sm: 3px 3px 8px rgba(163, 177, 198, 0.26),
                                          -3px -3px 8px rgba(255, 255, 255, 0.95);
                    --pc-depth-inset: inset 3px 3px 7px rgba(163, 177, 198, 0.28),
                                      inset -3px -3px 7px rgba(255, 255, 255, 0.9);
                    --pc-depth-inset-lg: inset 5px 5px 12px rgba(163, 177, 198, 0.34),
                                         inset -5px -5px 12px rgba(255, 255, 255, 0.95);
                }

                /* Header */
                .pc-header {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    height: 46px;
                    padding: 0 0.85rem;
                    background: linear-gradient(145deg, #ffffff 0%, #f8fafc 100%);
                    border: 1px solid rgba(255, 255, 255, 0.9);
                    border-radius: 12px;
                    box-shadow: var(--pc-depth-raised);
                    margin-bottom: 1rem;
                }
                .pc-header-left {
                    display: flex;
                    align-items: center;
                    gap: 0.55rem;
                }
                .pc-bare-icon-btn {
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
                .pc-bare-icon-btn:hover {
                    background: rgba(15, 23, 42, 0.05);
                    color: #0f172a;
                }
                .pc-header-brand {
                    display: flex;
                    align-items: center;
                    gap: 0.45rem;
                }
                .pc-brand-icon {
                    color: #e11d48;
                    flex-shrink: 0;
                }
                .pc-title {
                    font-size: 0.96rem;
                    font-weight: 700;
                    color: #0f172a;
                    margin: 0;
                    line-height: 1.2;
                    letter-spacing: -0.01em;
                }
                .pc-clear-btn {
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
                .pc-clear-btn:hover { background: #fef2f2; }

                /* Empty State */
                .pc-empty-wrap {
                    width: 100%;
                    display: flex;
                    flex-direction: column;
                    gap: 1rem;
                }
                .pc-dropzone {
                    position: relative;
                    height: 220px;
                    border: 1.5px solid rgba(244, 63, 94, 0.22);
                    border-radius: 16px;
                    background: radial-gradient(circle at center, #ffffff 0%, #f8fafc 100%);
                    box-shadow: var(--pc-depth-inset-lg);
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
                .pc-dropzone::before {
                    content: '';
                    position: absolute;
                    inset: 12px;
                    border: 1.5px dashed rgba(244, 63, 94, 0.26);
                    border-radius: 11px;
                    pointer-events: none;
                    transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
                }
                .pc-dropzone:hover,
                .pc-dropzone.is-dragging {
                    border-color: rgba(244, 63, 94, 0.48);
                    background: radial-gradient(circle at center, #ffffff 0%, #fff1f2 100%);
                }
                .pc-dropzone:hover::before,
                .pc-dropzone.is-dragging::before {
                    inset: 8px;
                    border-color: rgba(244, 63, 94, 0.52);
                }

                .pc-hero-emblem {
                    position: relative;
                    width: 82px;
                    height: 62px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    margin-bottom: 0.85rem;
                }
                .pc-paper-card {
                    position: absolute;
                    width: 34px;
                    height: 44px;
                    background: #ffffff;
                    border: 1px solid rgba(244, 63, 94, 0.16);
                    border-radius: 6px;
                    box-shadow: var(--pc-depth-raised-sm);
                    transition: transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
                    pointer-events: none;
                }
                .pc-paper-back {
                    left: 6px;
                    top: 8px;
                    transform: rotate(-11deg);
                    padding: 8px 6px;
                    display: flex;
                    flex-direction: column;
                    gap: 4px;
                }
                .pc-mini-line {
                    display: block;
                    height: 3px;
                    width: 100%;
                    border-radius: 2px;
                    background: #e2e8f0;
                }
                .pc-mini-line.short { width: 65%; }
                .pc-paper-front {
                    right: 6px;
                    top: 8px;
                    transform: rotate(11deg);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                }
                .pc-mini-badge {
                    font-size: 0.56rem;
                    font-weight: 800;
                    color: #e11d48;
                    opacity: 0.78;
                    border: 1px solid rgba(244, 63, 94, 0.35);
                    border-radius: 3px;
                    padding: 1px 4px;
                    transform: rotate(-10deg);
                }
                .pc-dropzone:hover .pc-paper-back,
                .pc-dropzone.is-dragging .pc-paper-back {
                    transform: translate(-6px, -3px) rotate(-17deg);
                }
                .pc-dropzone:hover .pc-paper-front,
                .pc-dropzone.is-dragging .pc-paper-front {
                    transform: translate(6px, -3px) rotate(17deg);
                }
                .pc-dropzone-icon {
                    position: relative;
                    z-index: 2;
                    width: 46px;
                    height: 46px;
                    border-radius: 12px;
                    background: #ffffff;
                    color: #e11d48;
                    border: 1px solid rgba(244, 63, 94, 0.16);
                    box-shadow: var(--pc-depth-raised);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    transition: transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1), color 0.2s;
                }
                .pc-dropzone:hover .pc-dropzone-icon,
                .pc-dropzone.is-dragging .pc-dropzone-icon {
                    transform: translateY(-4px) scale(1.05);
                    color: #be123c;
                }
                .pc-dropzone-title {
                    font-size: 1rem;
                    font-weight: 700;
                    color: #0f172a;
                    margin: 0 0 0.25rem 0;
                    line-height: 1.3;
                    position: relative;
                    z-index: 2;
                }
                .pc-dropzone-title span { color: #e11d48; }
                .pc-dropzone-sub {
                    font-size: 0.8125rem;
                    color: #64748b;
                    margin: 0;
                    line-height: 1.4;
                    position: relative;
                    z-index: 2;
                }

                /* Capability Strip */
                .pc-capabilities {
                    display: grid;
                    grid-template-columns: repeat(3, 1fr);
                    gap: 1rem;
                }
                .pc-cap-item {
                    display: flex;
                    align-items: center;
                    gap: 0.75rem;
                    padding: 0.85rem 1.05rem;
                    background: linear-gradient(145deg, #ffffff 0%, #f8fafc 100%);
                    border: 1px solid rgba(255, 255, 255, 0.9);
                    border-radius: 13px;
                    box-shadow: var(--pc-depth-raised);
                    transition: transform 0.2s ease;
                }
                .pc-cap-item:hover { transform: translateY(-2px); }
                .pc-cap-bare-icon { flex-shrink: 0; }
                .pc-cap-bare-icon.is-rose { color: #e11d48; }
                .pc-cap-bare-icon.is-blue { color: #2563eb; }
                .pc-cap-bare-icon.is-green { color: #059669; }
                .pc-cap-text { min-width: 0; }
                .pc-cap-text h3 {
                    font-size: 0.82rem;
                    font-weight: 700;
                    color: #0f172a;
                    margin: 0;
                    line-height: 1.25;
                }
                .pc-cap-text p {
                    font-size: 0.72rem;
                    color: #64748b;
                    margin: 0.1rem 0 0 0;
                    line-height: 1.25;
                }

                /* Active Workspace */
                .pc-workspace-grid {
                    display: grid;
                    grid-template-columns: 1fr;
                    gap: 1rem;
                    align-items: start;
                }
                @media (min-width: 960px) {
                    .pc-workspace-grid {
                        grid-template-columns: minmax(0, 1fr) 340px;
                        align-items: stretch;
                    }
                }
                .pc-compare-grid {
                    display: grid;
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                    gap: 1rem;
                    min-width: 0;
                }

                .pc-card {
                    background: linear-gradient(145deg, #ffffff 0%, #f8fafc 100%);
                    border: 1px solid rgba(255, 255, 255, 0.9);
                    border-radius: 13px;
                    box-shadow: var(--pc-depth-raised);
                    overflow: hidden;
                }
                .pc-panel-card {
                    display: flex;
                    flex-direction: column;
                }
                .pc-card-header {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.5rem;
                    padding: 0.6rem 0.9rem;
                    border-bottom: 1px solid rgba(226, 232, 240, 0.7);
                }
                .pc-card-title {
                    font-size: 0.8rem;
                    font-weight: 700;
                    color: #0f172a;
                }
                .pc-pill-meta {
                    font-size: 0.7rem;
                    font-weight: 600;
                    color: #475569;
                    background: #f1f5f9;
                    box-shadow: var(--pc-depth-inset);
                    padding: 0.16rem 0.55rem;
                    border-radius: 999px;
                    font-variant-numeric: tabular-nums;
                }
                .pc-opt-badges {
                    display: flex;
                    align-items: center;
                    gap: 0.35rem;
                }
                .pc-pill-green {
                    font-size: 0.7rem;
                    font-weight: 700;
                    color: #059669;
                    background: #ecfdf5;
                    padding: 0.16rem 0.55rem;
                    border-radius: 999px;
                    font-variant-numeric: tabular-nums;
                }
                .pc-pill-save {
                    font-size: 0.68rem;
                    font-weight: 700;
                    color: #ffffff;
                    background: #10b981;
                    padding: 0.16rem 0.45rem;
                    border-radius: 999px;
                }

                /* All-Page Single-Row Horizontal Scroll Stage */
                .pc-deck-stage {
                    flex: 1;
                    height: 255px;
                    background: #eef2f6;
                    box-shadow: var(--pc-depth-inset-lg);
                    display: flex;
                    align-items: center;
                    justify-content: flex-start;
                    overflow-x: auto;
                    overflow-y: hidden;
                    padding: 0.75rem 0.9rem;
                }
                .pc-pages-grid {
                    display: flex;
                    flex-direction: row;
                    flex-wrap: nowrap;
                    gap: 0.75rem;
                    width: max-content;
                    align-items: center;
                }
                .pc-deck-sheet {
                    flex: 0 0 116px;
                    background: #ffffff;
                    box-shadow: 0 6px 16px rgba(15, 23, 42, 0.12), 0 2px 4px rgba(15, 23, 42, 0.05);
                    border: none;
                    border-radius: 0px;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    padding: 0.3rem;
                    cursor: pointer;
                    transition: transform 0.16s ease, box-shadow 0.16s ease;
                }
                .pc-deck-sheet:hover {
                    transform: translateY(-2px);
                    box-shadow: 0 10px 22px rgba(15, 23, 42, 0.18);
                }
                .pc-sheet-img-wrap {
                    position: relative;
                    width: 100%;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    background: #ffffff;
                }
                .pc-deck-sheet img {
                    width: 100%;
                    height: 148px;
                    object-fit: contain;
                    display: block;
                    border-radius: 0px;
                }
                .pc-sheet-zoom {
                    position: absolute;
                    top: 4px;
                    right: 4px;
                    width: 22px;
                    height: 22px;
                    border-radius: 5px;
                    background: rgba(15, 23, 42, 0.72);
                    color: #ffffff;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    opacity: 0;
                    transition: opacity 0.15s;
                }
                .pc-deck-sheet:hover .pc-sheet-zoom { opacity: 1; }
                .pc-sheet-lbl {
                    font-size: 0.64rem;
                    font-weight: 600;
                    color: #64748b;
                    margin-top: 0.25rem;
                }
                .pc-preview-state {
                    margin: 0 auto;
                    align-self: center;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    gap: 0.45rem;
                    color: #64748b;
                    font-size: 0.78rem;
                    font-weight: 600;
                    text-align: center;
                    padding: 0 0.75rem;
                }
                .pc-inline-progress-track {
                    width: 150px;
                    height: 6px;
                    border-radius: 999px;
                    background: #e2e8f0;
                    box-shadow: inset 1px 1px 2px rgba(15, 23, 42, 0.12);
                    overflow: hidden;
                    margin-top: 0.15rem;
                }
                .pc-inline-progress-fill {
                    height: 100%;
                    border-radius: 999px;
                    background: linear-gradient(90deg, #f43f5e, #e11d48);
                    transition: width 0.25s ease;
                }
                .pc-panel-footer {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.65rem;
                    padding: 0.55rem 0.9rem;
                    border-top: 1px solid rgba(226, 232, 240, 0.7);
                    font-size: 0.72rem;
                    font-weight: 600;
                    color: #64748b;
                }
                .pc-footer-name {
                    max-width: 170px;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    color: #334155;
                }

                /* Sidebar Controls */
                .pc-sidebar {
                    position: relative;
                    z-index: 20;
                }
                .pc-sidebar-card {
                    padding: 0.95rem;
                    overflow: visible;
                    height: 100%;
                    display: flex;
                    flex-direction: column;
                    justify-content: space-between;
                    box-sizing: border-box;
                }

                .pc-form-grid {
                    display: grid;
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                    gap: 0.7rem;
                }
                .pc-field {
                    display: flex;
                    flex-direction: column;
                    gap: 0.28rem;
                    min-width: 0;
                }
                .pc-span-2 { grid-column: span 2; }
                .pc-label {
                    font-size: 0.7rem;
                    font-weight: 600;
                    color: #475569;
                }
                .pc-target-row {
                    display: grid;
                    grid-template-columns: minmax(0, 1fr) 84px;
                    gap: 0.5rem;
                }
                .pc-input {
                    width: 100%;
                    height: 36px;
                    padding: 0 0.65rem;
                    border: 1px solid rgba(226, 232, 240, 0.6);
                    border-radius: 8px;
                    background: #f8fafc;
                    box-shadow: var(--pc-depth-inset);
                    color: #0f172a;
                    font-size: 0.8rem;
                    font-weight: 500;
                    outline: none;
                    transition: border-color 0.15s, background 0.15s, box-shadow 0.15s;
                    box-sizing: border-box;
                }
                .pc-input:focus {
                    border-color: #f43f5e;
                    background: #ffffff;
                    box-shadow: var(--pc-depth-inset), 0 0 0 2px rgba(244, 63, 94, 0.14);
                }

                /* Smooth Custom Unit Dropdown */
                .pc-dropdown { position: relative; width: 100%; }
                .pc-dropdown-trigger {
                    width: 100%;
                    height: 36px;
                    padding: 0 0.5rem 0 0.65rem;
                    border: 1px solid rgba(226, 232, 240, 0.65);
                    border-radius: 8px;
                    background: #f8fafc;
                    box-shadow: var(--pc-depth-inset);
                    color: #0f172a;
                    font-size: 0.78rem;
                    font-weight: 600;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.25rem;
                    cursor: pointer;
                    transition: border-color 0.15s, background 0.15s, box-shadow 0.15s;
                    box-sizing: border-box;
                }
                .pc-dropdown-trigger:hover {
                    background: #ffffff;
                    border-color: rgba(244, 63, 94, 0.35);
                }
                .pc-dropdown.is-open .pc-dropdown-trigger {
                    border-color: #f43f5e;
                    background: #ffffff;
                    box-shadow: var(--pc-depth-inset), 0 0 0 2px rgba(244, 63, 94, 0.14);
                }
                .pc-dropdown-chevron {
                    color: #64748b;
                    transition: transform 0.2s cubic-bezier(0.4, 0, 0.2, 1), color 0.15s;
                }
                .pc-dropdown.is-open .pc-dropdown-chevron {
                    transform: rotate(180deg);
                    color: #e11d48;
                }
                .pc-dropdown-menu {
                    position: absolute;
                    top: calc(100% + 5px);
                    left: 0;
                    right: 0;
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
                    animation: pcDropReveal 0.16s cubic-bezier(0.16, 1, 0.3, 1);
                }
                @keyframes pcDropReveal {
                    from { opacity: 0; transform: translateY(-4px) scale(0.97); }
                    to { opacity: 1; transform: translateY(0) scale(1); }
                }
                .pc-dropdown-item {
                    width: 100%;
                    padding: 0.4rem 0.55rem;
                    border: none;
                    border-radius: 7px;
                    background: transparent;
                    color: #334155;
                    font-size: 0.76rem;
                    font-weight: 600;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    cursor: pointer;
                    transition: background 0.12s, color 0.12s;
                }
                .pc-dropdown-item:hover { background: #f8fafc; color: #0f172a; }
                .pc-dropdown-item.is-selected { background: #fff1f2; color: #e11d48; }
                .pc-dropdown-check { color: #e11d48; }

                /* Output Section */
                .pc-output-section {
                    margin-top: 0.9rem;
                    padding-top: 0.9rem;
                    border-top: 1px solid rgba(226, 232, 240, 0.8);
                }
                .pc-suffix-group {
                    display: flex;
                    align-items: center;
                    height: 36px;
                    border: 1px solid rgba(226, 232, 240, 0.6);
                    border-radius: 8px;
                    background: #f8fafc;
                    box-shadow: var(--pc-depth-inset);
                    overflow: hidden;
                }
                .pc-suffix-group:focus-within {
                    border-color: #f43f5e;
                    background: #ffffff;
                    box-shadow: var(--pc-depth-inset), 0 0 0 2px rgba(244, 63, 94, 0.14);
                }
                .pc-suffix-input {
                    border: none !important;
                    background: transparent !important;
                    box-shadow: none !important;
                    height: 100%;
                    border-radius: 0;
                }
                .pc-suffix-tag {
                    padding: 0 0.55rem;
                    height: 100%;
                    display: flex;
                    align-items: center;
                    background: #eef2f6;
                    border-left: 1px solid rgba(226, 232, 240, 0.8);
                    font-size: 0.72rem;
                    font-weight: 600;
                    color: #64748b;
                    flex-shrink: 0;
                }

                .pc-action-row {
                    margin-top: 0.85rem;
                    display: flex;
                    flex-direction: column;
                    gap: 0.6rem;
                }
                .pc-primary-btn {
                    width: 100%;
                    height: 40px;
                    border-radius: 10px;
                    border: none;
                    background: linear-gradient(135deg, #f43f5e 0%, #e11d48 100%);
                    color: #ffffff;
                    font-size: 0.82rem;
                    font-weight: 600;
                    box-shadow: 0 5px 15px rgba(225, 29, 72, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.25);
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    gap: 0.45rem;
                    cursor: pointer;
                    transition: all 0.2s ease;
                }
                .pc-primary-btn.is-ready {
                    background: #f8fafc;
                    color: #0f172a;
                    border: 1px solid rgba(255, 255, 255, 0.9);
                    box-shadow: var(--pc-depth-raised-sm);
                    height: 38px;
                }
                .pc-primary-btn:hover:not(:disabled) {
                    transform: translateY(-1px);
                }
                .pc-primary-btn:not(.is-ready):hover:not(:disabled) {
                    background: linear-gradient(135deg, #e11d48 0%, #be123c 100%);
                    box-shadow: 0 8px 22px rgba(225, 29, 72, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.3);
                }
                .pc-primary-btn:disabled {
                    background: #cbd5e1;
                    color: #64748b;
                    box-shadow: none;
                    cursor: not-allowed;
                }
                .pc-download-btn {
                    width: 100%;
                    height: 40px;
                    border-radius: 10px;
                    border: none;
                    background: linear-gradient(135deg, #10b981 0%, #059669 100%);
                    color: #ffffff;
                    font-size: 0.82rem;
                    font-weight: 600;
                    box-shadow: 0 5px 15px rgba(16, 185, 129, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.25);
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    gap: 0.45rem;
                    cursor: pointer;
                    transition: all 0.2s ease;
                }
                .pc-download-btn:hover:not(:disabled) {
                    background: linear-gradient(135deg, #059669 0%, #047857 100%);
                    transform: translateY(-1px);
                }

                /* Fullscreen Page Preview Modal */
                .pc-fullscreen-overlay {
                    position: fixed;
                    inset: 0;
                    background: rgba(15, 23, 42, 0.86);
                    backdrop-filter: blur(8px);
                    -webkit-backdrop-filter: blur(8px);
                    z-index: 250000;
                    display: flex;
                    flex-direction: column;
                    padding: 1rem;
                    box-sizing: border-box;
                }
                .pc-fullscreen-topbar {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    margin-bottom: 0.75rem;
                    flex-shrink: 0;
                }
                .pc-fullscreen-badge {
                    background: rgba(255, 255, 255, 0.14);
                    color: #ffffff;
                    font-size: 0.78rem;
                    font-weight: 600;
                    padding: 0.35rem 0.8rem;
                    border-radius: 999px;
                }
                .pc-fullscreen-close {
                    width: 34px;
                    height: 34px;
                    border-radius: 50%;
                    background: rgba(255, 255, 255, 0.14);
                    color: #ffffff;
                    border: none;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    transition: background 0.15s;
                }
                .pc-fullscreen-close:hover { background: rgba(255, 255, 255, 0.25); }
                .pc-fullscreen-body {
                    position: relative;
                    flex: 1;
                    min-height: 0;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    padding: 0 3rem;
                }
                .pc-fullscreen-frame {
                    max-width: 100%;
                    max-height: 100%;
                    background: #ffffff;
                    border-radius: 0px;
                    box-shadow: 0 24px 60px rgba(0, 0, 0, 0.5);
                    overflow: hidden;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                }
                .pc-fullscreen-img {
                    max-width: 100%;
                    max-height: calc(100vh - 96px);
                    width: auto;
                    height: auto;
                    display: block;
                    border-radius: 0px;
                    user-select: none;
                }
                .pc-fs-arrow {
                    position: absolute;
                    top: 50%;
                    transform: translateY(-50%);
                    width: 38px;
                    height: 38px;
                    border-radius: 50%;
                    background: rgba(255, 255, 255, 0.9);
                    color: #0f172a;
                    border: none;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    transition: transform 0.15s, opacity 0.15s;
                }
                .pc-fs-arrow.prev { left: 0.25rem; }
                .pc-fs-arrow.next { right: 0.25rem; }
                .pc-fs-arrow:hover:not(:disabled) { transform: translateY(-50%) scale(1.06); }
                .pc-fs-arrow:disabled { opacity: 0.3; cursor: not-allowed; }

                /* Creative Progress Modal */
                .pc-modal-overlay {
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
                    animation: pcFadeIn 0.18s ease-out;
                }
                @keyframes pcFadeIn {
                    from { opacity: 0; }
                    to { opacity: 1; }
                }
                .pc-upload-card {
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
                .pc-upload-visual {
                    position: relative;
                    width: 104px;
                    height: 104px;
                    margin: 0 auto 1.1rem;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                }
                .pc-progress-ring {
                    position: absolute;
                    inset: 0;
                    width: 100%;
                    height: 100%;
                    transform: rotate(-90deg);
                }
                .pc-ring-bg {
                    fill: none;
                    stroke: #e2e8f0;
                    stroke-width: 5;
                }
                .pc-ring-fill {
                    fill: none;
                    stroke-width: 5;
                    stroke-linecap: round;
                    transition: stroke-dashoffset 0.25s ease;
                    filter: drop-shadow(0 0 6px rgba(244, 63, 94, 0.35));
                }
                .pc-scan-doc {
                    position: relative;
                    width: 48px;
                    height: 60px;
                    background: #ffffff;
                    border: 1px solid rgba(244, 63, 94, 0.22);
                    border-radius: 7px;
                    box-shadow: 4px 4px 10px rgba(163, 177, 198, 0.35),
                                -3px -3px 8px rgba(255, 255, 255, 0.95);
                    padding: 10px 8px;
                    display: flex;
                    flex-direction: column;
                    justify-content: space-between;
                    overflow: hidden;
                }
                .pc-scan-lines {
                    display: flex;
                    flex-direction: column;
                    gap: 4px;
                }
                .pc-scan-lines span {
                    display: block;
                    height: 3px;
                    width: 100%;
                    background: #e2e8f0;
                    border-radius: 2px;
                }
                .pc-scan-lines span.short { width: 68%; }
                .pc-scan-seal {
                    align-self: center;
                    font-size: 0.56rem;
                    font-weight: 800;
                    letter-spacing: 0.04em;
                    color: #94a3b8;
                    border: 1px dashed #cbd5e1;
                    border-radius: 4px;
                    padding: 2px 5px;
                    transition: all 0.25s ease;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                }
                .pc-scan-seal.is-stamped {
                    color: #e11d48;
                    background: #fff1f2;
                    border: 1px solid rgba(244, 63, 94, 0.45);
                    transform: scale(1.06);
                }
                .pc-scan-beam {
                    position: absolute;
                    left: 0;
                    right: 0;
                    height: 3px;
                    background: linear-gradient(90deg, transparent, #f43f5e, transparent);
                    box-shadow: 0 0 10px rgba(244, 63, 94, 0.75);
                    animation: pcScanSweep 1.35s ease-in-out infinite;
                }
                @keyframes pcScanSweep {
                    0% { top: 4px; opacity: 0.4; }
                    50% { top: calc(100% - 7px); opacity: 1; }
                    100% { top: 4px; opacity: 0.4; }
                }

                .pc-upload-badge-row {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 0.45rem;
                    margin-bottom: 0.55rem;
                }
                .pc-upload-count,
                .pc-upload-size {
                    font-size: 0.68rem;
                    font-weight: 700;
                    padding: 0.18rem 0.55rem;
                    border-radius: 999px;
                }
                .pc-upload-count { background: #fff1f2; color: #e11d48; }
                .pc-upload-size { background: #f1f5f9; color: #475569; }
                .pc-upload-title {
                    font-size: 1.02rem;
                    font-weight: 700;
                    color: #0f172a;
                    margin: 0 0 0.25rem 0;
                }
                .pc-upload-status {
                    font-size: 0.78rem;
                    color: #64748b;
                    margin: 0 0 1.15rem 0;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }
                .pc-depth-progress-wrap {
                    display: flex;
                    align-items: center;
                    gap: 0.65rem;
                }
                .pc-depth-progress-track {
                    flex: 1;
                    height: 10px;
                    background: #eef2f6;
                    border-radius: 999px;
                    box-shadow: inset 2px 2px 4px rgba(163, 177, 198, 0.35),
                                inset -2px -2px 4px rgba(255, 255, 255, 0.9);
                    overflow: hidden;
                    padding: 1.5px;
                }
                .pc-depth-progress-fill {
                    position: relative;
                    height: 100%;
                    border-radius: 999px;
                    background: linear-gradient(90deg, #f43f5e 0%, #e11d48 100%);
                    transition: width 0.2s ease;
                    overflow: hidden;
                }
                .pc-depth-progress-glow {
                    position: absolute;
                    top: 0;
                    right: 0;
                    width: 18px;
                    height: 100%;
                    background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.65));
                }
                .pc-depth-progress-pct {
                    font-size: 0.78rem;
                    font-weight: 700;
                    color: #e11d48;
                    min-width: 36px;
                    text-align: right;
                    font-variant-numeric: tabular-nums;
                }
                .pc-upload-stages {
                    margin-top: 1.15rem;
                    padding-top: 0.9rem;
                    border-top: 1px solid rgba(226, 232, 240, 0.8);
                    display: grid;
                    grid-template-columns: repeat(3, 1fr);
                    gap: 0.45rem;
                }
                .pc-stage-pill {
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
                .pc-stage-dot {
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
                .pc-stage-pill.is-current { color: #be123c; background: #fff1f2; }
                .pc-stage-pill.is-current .pc-stage-dot { background: #e11d48; color: #ffffff; }
                .pc-stage-pill.is-done { color: #059669; background: #ecfdf5; }
                .pc-stage-pill.is-done .pc-stage-dot { background: #10b981; color: #ffffff; }

                .spin { animation: pc-spin 1s linear infinite; }
                @keyframes pc-spin {
                    from { transform: rotate(0deg); }
                    to { transform: rotate(360deg); }
                }

                /* Tablet & Mobile Responsiveness */
                @media (max-width: 768px) {
                    .pc-page { padding: 0.5rem 0.75rem 3rem; }
                    .pc-header {
                        position: sticky;
                        top: 0.5rem;
                        z-index: 50;
                        height: 44px;
                        margin-bottom: 0.75rem;
                    }
                    .pc-title { font-size: 0.9rem; }
                    .pc-clear-btn span { display: none; }
                    .pc-clear-btn {
                        width: 30px;
                        padding: 0;
                        justify-content: center;
                    }
                    .pc-dropzone { height: 185px; }
                    .pc-capabilities {
                        grid-template-columns: 1fr;
                        gap: 0.55rem;
                    }
                    .pc-compare-grid {
                        grid-template-columns: 1fr;
                        gap: 0.85rem;
                    }
                    .pc-optimized-panel.is-pending {
                        display: none;
                    }
                    .pc-deck-stage { height: 210px; }
                    .pc-pages-grid {
                        gap: 0.55rem;
                    }
                    .pc-deck-sheet { flex: 0 0 94px; }
                    .pc-deck-sheet img { height: 118px; }
                    .pc-fullscreen-body { padding: 0 0.5rem; }
                    .pc-fs-arrow { width: 32px; height: 32px; }
                    .pc-action-row.has-two {
                        display: grid;
                        grid-template-columns: 1fr 1fr;
                        gap: 0.55rem;
                    }
                    .pc-action-row.has-two .pc-primary-btn,
                    .pc-action-row.has-two .pc-download-btn {
                        height: 40px;
                        font-size: 0.78rem;
                    }
                }
            `}</style>
        </main>
    );
};

export default PdfCompressor;
