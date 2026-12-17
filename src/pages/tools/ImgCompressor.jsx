import SEO from '../../components/SEO';
import { buildToolStructuredData } from '../../utils/seoSchemas';
import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
    ChevronLeft, Image as ImageIcon, Download, RefreshCw,
    AlertCircle, Plus, Check, X, Sparkles, ArrowRight,
    FileImage, Minimize2, Scan, Maximize2
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { formatBytesCompact, buildSmartSizePresets } from '../../utils/pdfMergeHelpers';
import { optimizeImageToTarget, computeTargetBytes } from '../../utils/imageOptimizerHelpers';

const isImageFile = (f) => {
    if (!f) return false;
    if (typeof f.type === 'string' && f.type.toLowerCase().startsWith('image/')) return true;
    return /\.(png|jpe?g|webp|bmp|gif)$/i.test(f.name || '');
};

const getExtFromMime = (mime) => {
    if (mime === 'image/webp') return 'webp';
    if (mime === 'image/png') return 'png';
    return 'jpg';
};

const canvasToBlobAsync = (canvas, mime, quality) => new Promise((resolve, reject) => {
    if (typeof canvas.toBlob === 'function') {
        canvas.toBlob((blob) => {
            if (blob) resolve(blob);
            else reject(new Error('Could not encode image blob.'));
        }, mime, quality);
    } else {
        try {
            const dataUrl = canvas.toDataURL(mime, quality);
            const arr = dataUrl.split(',');
            const actualMime = arr[0].match(/:(.*?);/)?.[1] || mime;
            const bstr = atob(arr[1]);
            const u8arr = new Uint8Array(bstr.length);
            for (let i = 0; i < bstr.length; i++) u8arr[i] = bstr.charCodeAt(i);
            resolve(new Blob([u8arr], { type: actualMime }));
        } catch (err) {
            reject(err);
        }
    }
});

const loadImageElement = (src) => new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode image.'));
    img.src = src;
});

const renderScaledBlob = async (img, width, height, mime, quality) => {
    const targetW = Math.max(1, Math.round(width));
    const targetH = Math.max(1, Math.round(height));
    const srcW = img.naturalWidth || img.width || targetW;
    const srcH = img.naturalHeight || img.height || targetH;

    // Progressive 2x downsampling prevents text/line aliasing on heavy portal reductions
    let curSource = img;
    let curW = srcW;
    let curH = srcH;
    while (curW * 0.5 > targetW && curH * 0.5 > targetH) {
        const nextW = Math.max(targetW, Math.round(curW * 0.5));
        const nextH = Math.max(targetH, Math.round(curH * 0.5));
        const stepCanvas = document.createElement('canvas');
        stepCanvas.width = nextW;
        stepCanvas.height = nextH;
        const stepCtx = stepCanvas.getContext('2d', { alpha: mime !== 'image/jpeg' });
        stepCtx.imageSmoothingEnabled = true;
        stepCtx.imageSmoothingQuality = 'high';
        stepCtx.drawImage(curSource, 0, 0, nextW, nextH);
        curSource = stepCanvas;
        curW = nextW;
        curH = nextH;
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d', { alpha: mime !== 'image/jpeg' });
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (mime === 'image/jpeg') {
        // Fill white behind transparent PNG/WebP regions before encoding JPEG
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
    } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(curSource, 0, 0, canvas.width, canvas.height);
    return canvasToBlobAsync(canvas, mime, quality);
};

const ImgCompressor = () => {
    const navigate = useNavigate();
    const [file, setFile] = useState(null);
    const [originalUrl, setOriginalUrl] = useState('');
    const [originalSize, setOriginalSize] = useState(0);
    const [originalWidth, setOriginalWidth] = useState(0);
    const [originalHeight, setOriginalHeight] = useState(0);

    // Target-size compression settings (explicit apply, no manual sliders)
    const [targetInput, setTargetInput] = useState('100');
    const [sizeUnit, setSizeUnit] = useState('KB'); // 'KB' | 'MB'
    const [format, setFormat] = useState('image/jpeg'); // 'image/jpeg' | 'image/webp' | 'image/png'
    const [appliedConfig, setAppliedConfig] = useState({ targetInput: '100', sizeUnit: 'KB', format: 'image/jpeg' });

    // Output preview state
    const [optimizedUrl, setOptimizedUrl] = useState('');
    const [optimizedBlob, setOptimizedBlob] = useState(null);
    const [optimizedSize, setOptimizedSize] = useState(0);
    const [optimizedWidth, setOptimizedWidth] = useState(0);
    const [optimizedHeight, setOptimizedHeight] = useState(0);
    const [optimizedQuality, setOptimizedQuality] = useState(0.9);
    const [optimizedScale, setOptimizedScale] = useState(1.0);
    const [previewTab, setPreviewTab] = useState('split'); // 'split' | 'original' | 'optimized'
    const [fullscreenMode, setFullscreenMode] = useState(null); // null | 'original' | 'optimized'

    const [outputName, setOutputName] = useState('optimized_image');
    const [isDraggingOver, setIsDraggingOver] = useState(false);
    const [processing, setProcessing] = useState(false);
    const [downloadResult, setDownloadResult] = useState(null);
    const [success, setSuccess] = useState(null);
    const [error, setError] = useState(null);

    const fileInputRef = useRef(null);
    const runIdRef = useRef(0);
    const imageRef = useRef(null);
    const urlRef = useRef({ originalUrl: '', optimizedUrl: '' });

    useEffect(() => {
        urlRef.current = { originalUrl, optimizedUrl };
    }, [originalUrl, optimizedUrl]);

    useEffect(() => {
        return () => {
            runIdRef.current += 1;
            if (urlRef.current.originalUrl) URL.revokeObjectURL(urlRef.current.originalUrl);
            if (urlRef.current.optimizedUrl) URL.revokeObjectURL(urlRef.current.optimizedUrl);
        };
    }, []);

    useEffect(() => {
        if (!fullscreenMode) return undefined;
        const onKeyDown = (e) => {
            if (e.key === 'Escape') setFullscreenMode(null);
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [fullscreenMode]);

    const runOptimization = useCallback(async ({
        imgObj,
        origW,
        origH,
        currentFormat,
        currentTargetInput,
        currentSizeUnit,
        sourceUrl
    }) => {
        if (!sourceUrl || !origW || !origH) return;
        const parsedVal = Number(currentTargetInput);
        if (!Number.isFinite(parsedVal) || parsedVal <= 0) {
            setError('Please enter a valid target size greater than 0.');
            return;
        }

        const normalizedInput = String(parsedVal);
        const targetBytes = computeTargetBytes(parsedVal, currentSizeUnit);
        const currentRun = ++runIdRef.current;

        setProcessing(true);
        setError(null);

        try {
            const img = imgObj || imageRef.current || await loadImageElement(sourceUrl);
            imageRef.current = img;
            if (runIdRef.current !== currentRun) return;

            const result = await optimizeImageToTarget({
                origWidth: origW,
                origHeight: origH,
                targetBytes,
                format: currentFormat,
                renderBlob: (w, h, mime, q) => renderScaledBlob(img, w, h, mime, q),
                isCancelled: () => runIdRef.current !== currentRun
            });

            if (runIdRef.current !== currentRun) return;
            if (!result?.blob) throw new Error('Could not produce compressed image.');

            const nextUrl = URL.createObjectURL(result.blob);
            setOptimizedUrl((prev) => {
                if (prev) URL.revokeObjectURL(prev);
                return nextUrl;
            });
            setOptimizedBlob(result.blob);
            setOptimizedSize(result.size);
            setOptimizedWidth(result.width);
            setOptimizedHeight(result.height);
            setOptimizedQuality(result.quality);
            setOptimizedScale(result.scale);
            setAppliedConfig({
                targetInput: normalizedInput,
                sizeUnit: currentSizeUnit,
                format: currentFormat
            });
        } catch (err) {
            if (runIdRef.current === currentRun) {
                console.error('Compression failed:', err);
                setError(err.message || 'Failed to optimize image.');
            }
        } finally {
            if (runIdRef.current === currentRun) {
                setProcessing(false);
            }
        }
    }, []);

    const handleOptimizeClick = () => {
        if (!file || !originalUrl || !originalWidth || !originalHeight) return;
        runOptimization({
            imgObj: imageRef.current,
            origW: originalWidth,
            origH: originalHeight,
            currentFormat: format,
            currentTargetInput: targetInput,
            currentSizeUnit: sizeUnit,
            sourceUrl: originalUrl
        });
    };

    const loadIncomingFile = async (selectedFile) => {
        if (!isImageFile(selectedFile)) {
            setError('Please upload a valid image (JPG, PNG, or WebP).');
            return;
        }

        runIdRef.current += 1;
        setError(null);
        setSuccess(null);
        setDownloadResult(null);
        setFullscreenMode(null);
        imageRef.current = null;

        const nextOrigUrl = URL.createObjectURL(selectedFile);
        setOriginalUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return nextOrigUrl;
        });
        setOptimizedUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return '';
        });
        setOptimizedBlob(null);
        setOptimizedSize(0);
        setFile(selectedFile);
        setOriginalSize(selectedFile.size);

        const dotIdx = (selectedFile.name || '').lastIndexOf('.');
        const rawBase = (dotIdx > 0 ? selectedFile.name.slice(0, dotIdx) : selectedFile.name || 'image')
            .replace(/[^a-zA-Z0-9_-]/g, '_');
        setOutputName(`${rawBase}_optimized`);

        try {
            const img = await loadImageElement(nextOrigUrl);
            imageRef.current = img;
            const w = img.naturalWidth || img.width;
            const h = img.naturalHeight || img.height;
            setOriginalWidth(w);
            setOriginalHeight(h);

            const smart = buildSmartSizePresets(selectedFile.size);
            const pick = smart[Math.min(1, Math.max(0, smart.length - 1))];
            const initVal = pick ? String(pick.val) : String(Math.max(2, Math.round((selectedFile.size / 1024) * 0.55)));
            const initUnit = pick ? pick.unit : 'KB';
            setSizeUnit(initUnit);
            setTargetInput(initVal);

            // Initial one-time optimization on upload so preview is ready immediately
            await runOptimization({
                imgObj: img,
                origW: w,
                origH: h,
                currentFormat: format,
                currentTargetInput: initVal,
                currentSizeUnit: initUnit,
                sourceUrl: nextOrigUrl
            });
        } catch (err) {
            setError(err.message || 'Could not decode image.');
            setFile(null);
        }
    };

    const handleFileSelect = (e) => {
        const picked = e.target.files?.[0];
        if (picked) loadIncomingFile(picked);
        e.target.value = '';
    };

    const triggerBlobDownload = (url, fileName) => {
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const handleDownload = () => {
        if (!optimizedUrl || !optimizedBlob || hasPendingChanges) return;
        const ext = getExtFromMime(appliedConfig.format);
        const safeBase = (outputName || 'optimized_image').trim().replace(/\.(jpe?g|png|webp)$/i, '') || 'optimized_image';
        const finalName = `${safeBase}.${ext}`;

        triggerBlobDownload(optimizedUrl, finalName);
        setDownloadResult({
            fileName: finalName,
            sizeBytes: optimizedSize,
            origBytes: originalSize,
            width: optimizedWidth,
            height: optimizedHeight,
            previewThumb: optimizedUrl
        });
        setSuccess('Optimized image downloaded!');
        setTimeout(() => setSuccess(null), 2600);
    };

    const handleDownloadAgain = () => {
        if (!downloadResult || !optimizedUrl) return;
        triggerBlobDownload(optimizedUrl, downloadResult.fileName);
    };

    const reset = () => {
        runIdRef.current += 1;
        imageRef.current = null;
        if (urlRef.current.originalUrl) URL.revokeObjectURL(urlRef.current.originalUrl);
        if (urlRef.current.optimizedUrl) URL.revokeObjectURL(urlRef.current.optimizedUrl);
        setOriginalUrl('');
        setOptimizedUrl('');
        setOptimizedBlob(null);
        setFile(null);
        setDownloadResult(null);
        setOriginalSize(0);
        setOptimizedSize(0);
        setOriginalWidth(0);
        setOriginalHeight(0);
        setOptimizedWidth(0);
        setOptimizedHeight(0);
        setTargetInput('100');
        setSizeUnit('KB');
        setFormat('image/jpeg');
        setAppliedConfig({ targetInput: '100', sizeUnit: 'KB', format: 'image/jpeg' });
        setFullscreenMode(null);
        setOutputName('optimized_image');
        setError(null);
        setSuccess(null);
    };

    const savedPercent = (() => {
        if (!originalSize || !optimizedSize || optimizedSize >= originalSize) return '0';
        return (((originalSize - optimizedSize) / originalSize) * 100).toFixed(1);
    })();

    const normalizedCurrentTarget = (() => {
        const n = Number(targetInput);
        return Number.isFinite(n) && n > 0 ? String(n) : '';
    })();
    const hasPendingChanges = Boolean(file) && (
        !optimizedUrl
        || normalizedCurrentTarget !== appliedConfig.targetInput
        || sizeUnit !== appliedConfig.sizeUnit
        || format !== appliedConfig.format
    );
    const activeTargetBytes = computeTargetBytes(targetInput, sizeUnit);
    const isCappedAtMaxQuality = !hasPendingChanges
        && !processing
        && optimizedSize > 0
        && optimizedScale === 1
        && (format === 'image/png' || optimizedQuality >= 0.99)
        && optimizedSize < activeTargetBytes * 0.85;

    const smartPresets = useMemo(() => buildSmartSizePresets(originalSize), [originalSize]);
    const typeLabel = file?.type?.includes('/') ? file.type.split('/')[1].toUpperCase() : (file?.name?.split('.').pop()?.toUpperCase() || 'IMG');
    const outExt = getExtFromMime(format);
    const appliedExt = getExtFromMime(appliedConfig.format);

    return (
        <main className="container pop-in img-compressor-container">
            <SEO
                title="Image Size Optimizer - Compress Image in KB/MB Free"
                description="Optimize image sizes in KB or MB with a perfect balance of dimensions, format, and quality. Client-side WebP, PNG, and JPG compression on Noteground."
                canonicalPath="/workspace/img-compressor"
                structuredData={buildToolStructuredData({
                    name: 'Image Size Optimizer - Compress Image in KB/MB Free',
                    description: 'Optimize image sizes in KB or MB with a perfect balance of dimensions, format, and quality. Client-side WebP, PNG, and JPG compression on Noteground.',
                    path: '/workspace/img-compressor'
                })}
            />

            <header className="ic-header">
                <div className="ic-header-left">
                    <button
                        type="button"
                        onClick={() => (downloadResult ? setDownloadResult(null) : navigate('/workspace'))}
                        className="ic-bare-back-btn"
                        aria-label={downloadResult ? 'Back to Editor' : 'Back to Workspace'}
                        title="Back"
                    >
                        <ChevronLeft size={20} strokeWidth={2.1} />
                    </button>
                    <div className="ic-header-brand">
                        <ImageIcon size={17} strokeWidth={2} className="ic-brand-icon" />
                        <h1 className="ic-title">Image Size Optimizer</h1>
                    </div>
                </div>

                {file && (
                    <button
                        type="button"
                        onClick={reset}
                        className="ic-bare-clear-btn"
                        title="Clear image"
                    >
                        <X size={14} strokeWidth={2.1} />
                        <span>{downloadResult ? 'New Image' : 'Clear'}</span>
                    </button>
                )}
            </header>

            <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileSelect}
                accept="image/*"
                style={{ display: 'none' }}
            />

            {downloadResult ? (
                <section className="ic-complete-wrap" aria-label="Optimized Image Ready">
                    <div className="ic-complete-card">
                        <div className="ic-complete-top">
                            <span className="ic-complete-badge">
                                <Check size={13} strokeWidth={2.5} />
                                <span>Download Complete</span>
                            </span>
                            <h2 className="ic-complete-heading">Your optimized image is ready</h2>
                        </div>

                        <div className="ic-final-file-well">
                            <div className="ic-final-file-row">
                                <div className="ic-final-thumb">
                                    {downloadResult.previewThumb ? (
                                        <img src={downloadResult.previewThumb} alt={downloadResult.fileName} />
                                    ) : (
                                        <ImageIcon size={20} color="#f43f5e" />
                                    )}
                                </div>
                                <div className="ic-final-meta-col">
                                    <p className="ic-final-filename">{downloadResult.fileName}</p>
                                    <p className="ic-final-specs">
                                        {downloadResult.width}×{downloadResult.height} · {formatBytesCompact(downloadResult.sizeBytes)}
                                        {savedPercent !== '0' ? ` (−${savedPercent}% smaller)` : ''}
                                    </p>
                                </div>
                            </div>
                        </div>

                        <div className="ic-complete-actions">
                            <button
                                type="button"
                                onClick={handleDownloadAgain}
                                className="ic-export-btn ic-download-again-btn"
                            >
                                <Download size={15} />
                                <span>Download Again</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setDownloadResult(null)}
                                className="ic-secondary-pill-btn"
                            >
                                <ChevronLeft size={14} />
                                <span>Adjust Settings</span>
                            </button>
                        </div>
                    </div>

                    <div className="ic-other-tools-section">
                        <div className="ic-other-tools-header">
                            <h3>Other Tools</h3>
                            <button
                                type="button"
                                onClick={() => navigate('/workspace')}
                                className="ic-all-tools-link"
                            >
                                <span>All Tools</span>
                                <ArrowRight size={13} />
                            </button>
                        </div>

                        <div className="ic-other-tools-grid">
                            {[
                                { path: '/workspace/img-to-pdf', label: 'Image to PDF', desc: 'Convert photos to PDF', icon: FileImage },
                                { path: '/workspace/scanner', label: 'Quick Scanner', desc: 'Scan & enhance notes', icon: Scan },
                                { path: '/workspace/pdf-compressor', label: 'PDF Optimizer', desc: 'Compress PDFs in KB/MB', icon: Minimize2 }
                            ].map((tool) => {
                                const ToolIcon = tool.icon;
                                return (
                                    <button
                                        key={tool.path}
                                        type="button"
                                        onClick={() => navigate(tool.path)}
                                        className="ic-other-tool-card"
                                    >
                                        <span className="ic-other-tool-icon">
                                            <ToolIcon size={16} strokeWidth={2} />
                                        </span>
                                        <span className="ic-other-tool-text">
                                            <strong>{tool.label}</strong>
                                            <span>{tool.desc}</span>
                                        </span>
                                        <ArrowRight size={13} className="ic-other-tool-arrow" />
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </section>
            ) : !file ? (
                <section className="ic-empty-wrap">
                    <div
                        onClick={() => fileInputRef.current?.click()}
                        onDragOver={(e) => {
                            e.preventDefault();
                            setIsDraggingOver(true);
                        }}
                        onDragLeave={() => setIsDraggingOver(false)}
                        onDrop={(e) => {
                            e.preventDefault();
                            setIsDraggingOver(false);
                            if (e.dataTransfer?.files?.[0]) loadIncomingFile(e.dataTransfer.files[0]);
                        }}
                        className={`ic-dropzone ${isDraggingOver ? 'is-dragging' : ''}`}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                fileInputRef.current?.click();
                            }
                        }}
                    >
                        <div className="ic-hero-emblem" aria-hidden="true">
                            <div className="ic-paper-card ic-paper-back">
                                <span className="ic-mini-tag">MB</span>
                            </div>
                            <div className="ic-paper-card ic-paper-front">
                                <span className="ic-mini-tag">KB</span>
                            </div>
                            <div className="ic-dropzone-icon">
                                <ImageIcon size={20} strokeWidth={2} />
                            </div>
                        </div>

                        <h2 className="ic-dropzone-title">
                            Drop an image here or <span>browse</span>
                        </h2>
                        <p className="ic-dropzone-sub">
                            Hit exact KB/MB limits for JPG, PNG &amp; WebP privately in your browser
                        </p>
                    </div>

                    <div className="ic-capabilities">
                        <div className="ic-cap-item">
                            <Sparkles size={14} className="ic-cap-bare-icon is-rose" />
                            <div className="ic-cap-text">
                                <h3>Exact KB / MB</h3>
                            </div>
                        </div>
                        <div className="ic-cap-item">
                            <ImageIcon size={14} className="ic-cap-bare-icon is-amber" />
                            <div className="ic-cap-text">
                                <h3>JPG / WebP / PNG</h3>
                            </div>
                        </div>
                        <div className="ic-cap-item">
                            <Check size={14} strokeWidth={2.2} className="ic-cap-bare-icon is-green" />
                            <div className="ic-cap-text">
                                <h3>Local Privacy</h3>
                            </div>
                        </div>
                    </div>
                </section>
            ) : (
                <div className="imgcomp-layout-grid has-files">
                    <div className="imgcomp-main">
                        <div className="ic-section-bar">
                            <div className="ic-section-title-group">
                                <h2 className="ic-section-title">Preview</h2>
                                {optimizedSize > 0 && (
                                    <span className="ic-count-badge">
                                        {savedPercent !== '0' ? `−${savedPercent}% saved` : 'Ready'}
                                    </span>
                                )}
                            </div>
                            <div className="ic-bar-actions">
                                <div className="ic-view-switch" role="tablist" aria-label="Image comparison view">
                                    {[
                                        { id: 'split', label: 'Compare' },
                                        { id: 'original', label: 'Before' },
                                        { id: 'optimized', label: 'After' }
                                    ].map((tab) => (
                                        <button
                                            key={tab.id}
                                            type="button"
                                            className={`ic-toggle-btn ${previewTab === tab.id ? 'active' : ''}`}
                                            onClick={() => setPreviewTab(tab.id)}
                                        >
                                            {tab.label}
                                        </button>
                                    ))}
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setFullscreenMode(previewTab === 'original' ? 'original' : 'optimized')}
                                    className="ic-fullscreen-pill-btn"
                                    title="View full screen preview"
                                    aria-label="View full screen preview"
                                >
                                    <Maximize2 size={12} />
                                    <span>Full Screen</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => fileInputRef.current?.click()}
                                    className="ic-add-pill-btn"
                                >
                                    <Plus size={12} /> Change
                                </button>
                            </div>
                        </div>

                        <div className={`ic-compare-grid mode-${previewTab}`}>
                            {(previewTab === 'split' || previewTab === 'original') && (
                                <div className="ic-preview-card">
                                    <div className="ic-preview-head">
                                        <span>Original · {typeLabel}</span>
                                        <span className="ic-size-pill">{formatBytesCompact(originalSize)}</span>
                                    </div>
                                    <div
                                        className="ic-preview-well is-interactive"
                                        onClick={() => setFullscreenMode('original')}
                                        role="button"
                                        tabIndex={0}
                                        aria-label="Open full screen preview of original image"
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter' || e.key === ' ') {
                                                e.preventDefault();
                                                setFullscreenMode('original');
                                            }
                                        }}
                                    >
                                        <img src={originalUrl} alt="Original image" />
                                        <span className="ic-well-expand-badge" aria-hidden="true">
                                            <Maximize2 size={13} />
                                        </span>
                                    </div>
                                    <div className="ic-preview-foot">
                                        <span>{originalWidth} × {originalHeight} px</span>
                                        <span>100% scale</span>
                                    </div>
                                </div>
                            )}

                            {(previewTab === 'split' || previewTab === 'optimized') && (
                                <div className="ic-preview-card is-optimized">
                                    <div className="ic-preview-head">
                                        <span>Optimized · {appliedExt.toUpperCase()}</span>
                                        <div className="ic-head-badges">
                                            {hasPendingChanges && !processing && (
                                                <span className="ic-pending-pill">Pending</span>
                                            )}
                                            <span className="ic-size-pill is-green">
                                                {optimizedSize > 0 ? formatBytesCompact(optimizedSize) : '—'}
                                            </span>
                                        </div>
                                    </div>
                                    <div
                                        className="ic-preview-well is-interactive"
                                        onClick={() => !processing && setFullscreenMode('optimized')}
                                        role="button"
                                        tabIndex={0}
                                        aria-label="Open full screen preview of optimized image"
                                        onKeyDown={(e) => {
                                            if (!processing && (e.key === 'Enter' || e.key === ' ')) {
                                                e.preventDefault();
                                                setFullscreenMode('optimized');
                                            }
                                        }}
                                    >
                                        {processing ? (
                                            <div className="ic-loader-box">
                                                <RefreshCw className="spin" size={20} color="#f43f5e" />
                                                <span>Optimizing to {targetInput || 'target'} {sizeUnit}...</span>
                                            </div>
                                        ) : (
                                            <>
                                                <img src={optimizedUrl || originalUrl} alt="Optimized preview" />
                                                <span className="ic-well-expand-badge" aria-hidden="true">
                                                    <Maximize2 size={13} />
                                                </span>
                                            </>
                                        )}
                                    </div>
                                    <div className="ic-preview-foot">
                                        <span>{optimizedWidth || originalWidth} × {optimizedHeight || originalHeight} px</span>
                                        <span>
                                            {Math.round(optimizedScale * 100)}% scale
                                            {appliedConfig.format !== 'image/png' ? ` · ${Math.round(optimizedQuality * 100)}% q` : ''}
                                        </span>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    <aside className="imgcomp-sidebar">
                        <div className="ic-summary-card">
                            <div className="ic-summary-head">
                                <h3 className="ic-summary-title">Export</h3>
                                <span className="ic-summary-count">
                                    {optimizedSize > 0 ? formatBytesCompact(optimizedSize) : formatBytesCompact(originalSize)}
                                </span>
                            </div>

                            <div className="ic-field-group">
                                <label className="ic-field-label" htmlFor="ic-target-input">Target file size</label>
                                <div className="ic-target-row">
                                    <input
                                        id="ic-target-input"
                                        type="number"
                                        min="1"
                                        step="any"
                                        value={targetInput}
                                        onChange={(e) => setTargetInput(e.target.value)}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                                e.preventDefault();
                                                handleOptimizeClick();
                                            }
                                        }}
                                        placeholder="Enter size"
                                        className="ic-filename-input"
                                    />
                                    <div className="ic-unit-pills">
                                        {['KB', 'MB'].map((u) => (
                                            <button
                                                key={u}
                                                type="button"
                                                className={`ic-unit-pill ${sizeUnit === u ? 'active' : ''}`}
                                                onClick={() => setSizeUnit(u)}
                                            >
                                                {u}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                                {smartPresets.length > 0 && (
                                    <div className="ic-kb-presets">
                                        {smartPresets.map((p) => {
                                            const active = sizeUnit === p.unit && normalizedCurrentTarget === p.val;
                                            return (
                                                <button
                                                    key={p.label}
                                                    type="button"
                                                    className={`ic-preset-chip ${active ? 'active' : ''}`}
                                                    onClick={() => {
                                                        setSizeUnit(p.unit);
                                                        setTargetInput(p.val);
                                                    }}
                                                >
                                                    {p.label}
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>

                            <div className="ic-field-group">
                                <label className="ic-field-label">Format</label>
                                <div className="ic-option-row three">
                                    {[
                                        { val: 'image/jpeg', label: 'JPG' },
                                        { val: 'image/webp', label: 'WebP' },
                                        { val: 'image/png', label: 'PNG' }
                                    ].map((opt) => (
                                        <button
                                            key={opt.val}
                                            type="button"
                                            className={`ic-option-pill ${format === opt.val ? 'active' : ''}`}
                                            onClick={() => setFormat(opt.val)}
                                        >
                                            {opt.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="ic-field-group">
                                <label className="ic-field-label" htmlFor="ic-output-name">File name</label>
                                <div className="ic-filename-row">
                                    <input
                                        id="ic-output-name"
                                        type="text"
                                        value={outputName}
                                        onChange={(e) => setOutputName(e.target.value)}
                                        placeholder="optimized_image"
                                        className="ic-filename-input"
                                    />
                                    <span className="ic-ext-badge">.{outExt}</span>
                                </div>
                            </div>

                            <div className="ic-action-stack">
                                <button
                                    type="button"
                                    className={`ic-export-btn ${hasPendingChanges ? '' : 'is-secondary'}`}
                                    onClick={handleOptimizeClick}
                                    disabled={processing}
                                >
                                    <Sparkles size={15} />
                                    <span>
                                        {processing
                                            ? 'Optimizing...'
                                            : hasPendingChanges
                                                ? `Optimize${normalizedCurrentTarget ? ` to ${normalizedCurrentTarget} ${sizeUnit}` : ''}`
                                                : 'Re-optimize Image'}
                                    </span>
                                </button>

                                {isCappedAtMaxQuality && (
                                    <p className="ic-quality-note">
                                        Already at 100% quality &amp; dimensions under target.
                                    </p>
                                )}

                                <button
                                    type="button"
                                    className={`ic-export-btn ${hasPendingChanges ? 'is-secondary' : ''}`}
                                    onClick={handleDownload}
                                    disabled={processing || !optimizedUrl || hasPendingChanges}
                                    title={hasPendingChanges ? 'Click Optimize first to generate updated target size' : undefined}
                                >
                                    <Download size={15} />
                                    <span>
                                        {hasPendingChanges
                                            ? 'Optimize to Download'
                                            : `Download .${appliedExt.toUpperCase()}`}
                                    </span>
                                </button>
                            </div>
                        </div>
                    </aside>
                </div>
            )}

            {fullscreenMode && file && createPortal(
                <div
                    className="ic-fullscreen-overlay"
                    role="dialog"
                    aria-modal="true"
                    aria-label="Full screen image preview"
                    onClick={() => setFullscreenMode(null)}
                >
                    <div className="ic-fullscreen-header" onClick={(e) => e.stopPropagation()}>
                        <div className="ic-fs-tabs">
                            <button
                                type="button"
                                className={`ic-fs-tab ${fullscreenMode === 'original' ? 'active' : ''}`}
                                onClick={() => setFullscreenMode('original')}
                            >
                                Before · {formatBytesCompact(originalSize)}
                            </button>
                            <button
                                type="button"
                                className={`ic-fs-tab ${fullscreenMode === 'optimized' ? 'active' : ''}`}
                                onClick={() => setFullscreenMode('optimized')}
                            >
                                After · {optimizedSize > 0 ? formatBytesCompact(optimizedSize) : 'Pending'}
                            </button>
                        </div>

                        <div className="ic-fs-meta">
                            <span>
                                {fullscreenMode === 'original'
                                    ? `${originalWidth} × ${originalHeight} px`
                                    : `${optimizedWidth || originalWidth} × ${optimizedHeight || originalHeight} px · ${Math.round(optimizedScale * 100)}% scale${appliedConfig.format !== 'image/png' ? ` · ${Math.round(optimizedQuality * 100)}% q` : ''}`}
                            </span>
                            <button
                                type="button"
                                className="ic-fs-close"
                                onClick={() => setFullscreenMode(null)}
                                aria-label="Close full screen preview"
                            >
                                <X size={18} />
                            </button>
                        </div>
                    </div>

                    <div className="ic-fullscreen-stage" onClick={(e) => e.stopPropagation()}>
                        <img
                            src={fullscreenMode === 'original' ? originalUrl : (optimizedUrl || originalUrl)}
                            alt={fullscreenMode === 'original' ? 'Original full screen preview' : 'Optimized full screen preview'}
                        />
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

            <style>{`
                /* Image Size Optimizer - Workspace Rose Depth UI Palette */
                .img-compressor-container {
                    min-height: 100vh;
                    min-height: 100svh;
                    display: flex;
                    flex-direction: column;
                    padding-top: 0.75rem;
                    padding-bottom: 3.5rem;
                    --ic-depth-card: 0 10px 26px -14px rgba(15, 23, 42, 0.14), 0 4px 12px -6px rgba(244, 63, 94, 0.16), inset 0 1px 0 #ffffff;
                    --ic-depth-inset-lg: inset 0 4px 10px rgba(244, 63, 94, 0.09), inset 0 -1px 0 rgba(255, 255, 255, 0.88);
                    --ic-depth-inset-sm: inset 0 2px 5px rgba(244, 63, 94, 0.08);
                }

                .ic-header {
                    position: sticky; top: 0; z-index: 40; display: flex; align-items: center; justify-content: space-between;
                    gap: 0.75rem; padding: 0.45rem 0 0.75rem; margin-bottom: 0.85rem;
                    background: linear-gradient(180deg, rgba(248, 250, 252, 0.96) 72%, rgba(248, 250, 252, 0) 100%);
                    backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
                }
                .ic-header-left { display: flex; align-items: center; gap: 0.5rem; min-width: 0; }
                .ic-bare-back-btn {
                    width: 30px; height: 30px; padding: 0; border: none; border-radius: 999px; background: transparent;
                    color: #334155; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
                    flex-shrink: 0; transition: transform 0.16s ease, color 0.16s ease;
                }
                .ic-bare-back-btn:hover { color: #f43f5e; transform: translateX(-1px); }
                .ic-header-brand { display: inline-flex; align-items: center; gap: 0.45rem; min-width: 0; }
                .ic-brand-icon { color: #f43f5e; flex-shrink: 0; }
                .ic-title { font-size: 1.05rem; font-weight: 550; color: #0f172a; margin: 0; line-height: 1.2; letter-spacing: -0.015em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .ic-bare-clear-btn {
                    display: inline-flex; align-items: center; gap: 0.28rem; padding: 0.25rem 0.2rem; border: none;
                    background: transparent; color: #f43f5e; font-size: 0.78rem; font-weight: 500; cursor: pointer;
                    flex-shrink: 0; transition: opacity 0.16s ease, transform 0.16s ease;
                }
                .ic-bare-clear-btn:hover { opacity: 0.8; transform: translateY(-1px); }

                /* Empty State Dropzone */
                .ic-empty-wrap { width: 100%; max-width: 680px; margin: auto; display: flex; flex-direction: column; gap: 1rem; }
                .ic-dropzone {
                    position: relative; height: 164px; border: 1.5px dashed rgba(244, 63, 94, 0.34); border-radius: 22px;
                    background: linear-gradient(135deg, rgb(255, 241, 242) 0%, rgb(255, 228, 230) 52%, rgb(255, 237, 240) 100%);
                    display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center;
                    padding: 1.15rem 1.25rem; cursor: pointer;
                    box-shadow: var(--ic-depth-inset-lg), 0 12px 26px -16px rgba(244, 63, 94, 0.24);
                    transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.2s ease, box-shadow 0.2s ease;
                    overflow: hidden;
                }
                .ic-dropzone::before { content: ''; position: absolute; inset: 8px; border-radius: 16px; border: 1px dashed rgba(244, 63, 94, 0.16); pointer-events: none; }
                .ic-dropzone:hover, .ic-dropzone.is-dragging { transform: translateY(-2px); border-color: #f43f5e; box-shadow: var(--ic-depth-inset-lg), 0 18px 34px -14px rgba(244, 63, 94, 0.32); }
                .ic-hero-emblem { position: relative; width: 82px; height: 50px; display: flex; align-items: center; justify-content: center; margin-bottom: 0.65rem; }
                .ic-paper-card {
                    position: absolute; width: 32px; height: 38px; border-radius: 6px; background: #ffffff;
                    border: 1px solid rgba(244, 63, 94, 0.22); box-shadow: 0 6px 14px -6px rgba(15, 23, 42, 0.16);
                    display: flex; align-items: center; justify-content: center;
                    transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
                }
                .ic-paper-back { transform: translate(-18px, 3px) rotate(-13deg); opacity: 0.9; }
                .ic-paper-front { transform: translate(18px, 3px) rotate(13deg); opacity: 0.94; }
                .ic-mini-tag { font-size: 0.48rem; font-weight: 650; color: #f43f5e; }
                .ic-dropzone:hover .ic-paper-back, .ic-dropzone.is-dragging .ic-paper-back { transform: translate(-22px, 0) rotate(-17deg); }
                .ic-dropzone:hover .ic-paper-front, .ic-dropzone.is-dragging .ic-paper-front { transform: translate(22px, 0) rotate(17deg); }
                .ic-dropzone-icon {
                    position: relative; z-index: 2; width: 44px; height: 44px; border-radius: 13px;
                    background: linear-gradient(135deg, #fb7185 0%, #f43f5e 100%); color: #ffffff;
                    border: 1px solid rgba(255, 255, 255, 0.35);
                    box-shadow: 0 8px 18px -6px rgba(244, 63, 94, 0.38), inset 0 1px 0 rgba(255, 255, 255, 0.32);
                    display: flex; align-items: center; justify-content: center;
                }
                .ic-dropzone-title { font-size: 1rem; font-weight: 550; color: #0f172a; margin: 0 0 0.2rem; line-height: 1.3; position: relative; z-index: 2; }
                .ic-dropzone-title span { color: #f43f5e; }
                .ic-dropzone-sub { font-size: 0.78rem; font-weight: 450; color: #475569; margin: 0; line-height: 1.4; position: relative; z-index: 2; }

                .ic-capabilities { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.5rem; width: 100%; }
                .ic-cap-item {
                    display: inline-flex; align-items: center; justify-content: center; gap: 0.38rem; padding: 0.42rem 0.55rem;
                    background: linear-gradient(180deg, #ffffff 0%, rgb(255, 245, 246) 100%);
                    border: 1px solid rgba(244, 63, 94, 0.14); border-radius: 999px;
                    box-shadow: 0 4px 10px -6px rgba(244, 63, 94, 0.14), inset 0 1px 0 #ffffff; min-width: 0;
                }
                .ic-cap-bare-icon { flex-shrink: 0; }
                .ic-cap-bare-icon.is-green { color: #10b981; }
                .ic-cap-bare-icon.is-rose { color: #f43f5e; }
                .ic-cap-bare-icon.is-amber { color: #f59e0b; }
                .ic-cap-text { min-width: 0; }
                .ic-cap-text h3 { font-size: 0.72rem; font-weight: 500; color: #334155; margin: 0; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

                /* Responsive 2-Col Workspace */
                .imgcomp-layout-grid { display: grid; grid-template-columns: 1fr; gap: 1.2rem; align-items: start; max-width: 100%; overflow: hidden; }
                .imgcomp-main { max-width: 100%; overflow: hidden; min-width: 0; }
                .imgcomp-sidebar { min-width: 0; width: 100%; }
                @media (min-width: 960px) {
                    .imgcomp-layout-grid.has-files { grid-template-columns: minmax(0, 1fr) 300px; }
                }

                .ic-section-bar { display: flex; align-items: center; justify-content: space-between; gap: 0.65rem; margin-bottom: 0.7rem; flex-wrap: wrap; }
                .ic-section-title-group { display: flex; align-items: center; gap: 0.45rem; min-width: 0; }
                .ic-section-title { margin: 0; font-size: 0.86rem; font-weight: 550; color: #0f172a; }
                .ic-count-badge { font-size: 0.68rem; font-weight: 550; color: #059669; background: #ecfdf5; border: 1px solid rgba(16, 185, 129, 0.22); padding: 0.15rem 0.52rem; border-radius: 999px; }
                .ic-bar-actions { display: inline-flex; align-items: center; gap: 0.45rem; flex-wrap: wrap; }
                .ic-view-switch { display: inline-flex; gap: 0.25rem; }
                .ic-toggle-btn {
                    background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.1); padding: 0.28rem 0.62rem;
                    font-size: 0.7rem; font-weight: 500; color: #475569; cursor: pointer; border-radius: 999px; transition: all 0.16s ease;
                }
                .ic-toggle-btn.active { background: linear-gradient(135deg, #fb7185 0%, #f43f5e 100%); color: #ffffff; border-color: transparent; font-weight: 550; }
                .ic-add-pill-btn {
                    display: inline-flex; align-items: center; gap: 0.28rem; padding: 0.32rem 0.72rem; border-radius: 999px;
                    border: 1px solid rgba(244, 63, 94, 0.22); background: linear-gradient(135deg, rgba(244, 63, 94, 0.08) 0%, rgba(244, 63, 94, 0.16) 100%);
                    color: #f43f5e; font-size: 0.71rem; font-weight: 550; cursor: pointer;
                }

                .ic-compare-grid { display: grid; grid-template-columns: 1fr; gap: 0.9rem; }
                @media (min-width: 640px) {
                    .ic-compare-grid.mode-split { grid-template-columns: repeat(2, minmax(0, 1fr)); }
                }
                .ic-preview-card {
                    background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.08); border-radius: 18px;
                    overflow: hidden; box-shadow: 0 8px 20px -12px rgba(15, 23, 42, 0.14); display: flex; flex-direction: column;
                }
                .ic-preview-card.is-optimized { border-color: rgba(244, 63, 94, 0.22); }
                .ic-preview-head {
                    display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; padding: 0.58rem 0.8rem;
                    background: #ffffff; border-bottom: 1px solid rgba(15, 23, 42, 0.06); font-size: 0.72rem; font-weight: 550; color: #334155;
                }
                .ic-head-badges { display: inline-flex; align-items: center; gap: 0.35rem; }
                .ic-pending-pill {
                    font-size: 0.62rem; font-weight: 600; background: #fffbeb; color: #b45309;
                    border: 1px solid rgba(245, 158, 11, 0.25); padding: 0.14rem 0.44rem; border-radius: 999px;
                }
                .ic-size-pill { font-size: 0.68rem; font-weight: 600; background: #f1f5f9; color: #475569; padding: 0.16rem 0.52rem; border-radius: 999px; }
                .ic-size-pill.is-green { background: #ecfdf5; color: #059669; }
                .ic-preview-well {
                    position: relative;
                    height: 250px; background: linear-gradient(135deg, rgb(255, 245, 246) 0%, rgb(255, 234, 237) 100%);
                    box-shadow: var(--ic-depth-inset-sm); padding: 0.85rem;
                    display: flex; align-items: center; justify-content: center; overflow: hidden;
                }
                .ic-preview-well.is-interactive { cursor: zoom-in; }
                .ic-preview-well img { max-width: 100%; max-height: 100%; object-fit: contain; border-radius: 0; box-shadow: 0 8px 20px rgba(15, 23, 42, 0.14); transition: transform 0.2s ease; }
                .ic-preview-well.is-interactive:hover img { transform: scale(1.015); }
                .ic-well-expand-badge {
                    position: absolute; top: 0.55rem; right: 0.55rem; width: 28px; height: 28px; border-radius: 999px;
                    background: rgba(15, 23, 42, 0.72); color: #ffffff; backdrop-filter: blur(6px);
                    display: inline-flex; align-items: center; justify-content: center; opacity: 0.86;
                    transition: opacity 0.16s ease, transform 0.16s ease; pointer-events: none;
                }
                .ic-preview-well.is-interactive:hover .ic-well-expand-badge { opacity: 1; transform: scale(1.05); }
                .ic-fullscreen-pill-btn {
                    display: inline-flex; align-items: center; gap: 0.28rem; padding: 0.28rem 0.62rem; border-radius: 999px;
                    border: 1px solid rgba(15, 23, 42, 0.1); background: #ffffff; color: #334155;
                    font-size: 0.7rem; font-weight: 550; cursor: pointer; transition: all 0.16s ease;
                }
                .ic-fullscreen-pill-btn:hover { border-color: rgba(244, 63, 94, 0.35); color: #f43f5e; }
                .ic-loader-box { display: flex; flex-direction: column; align-items: center; gap: 0.45rem; font-size: 0.74rem; font-weight: 550; color: #475569; }
                .ic-preview-foot {
                    display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; padding: 0.52rem 0.8rem;
                    background: #ffffff; border-top: 1px solid rgba(15, 23, 42, 0.06); font-size: 0.69rem; font-weight: 500; color: #64748b;
                }

                /* Sidebar Summary & Controls */
                .ic-summary-card {
                    background: linear-gradient(180deg, #ffffff 0%, rgb(255, 248, 249) 100%);
                    border: 1px solid rgba(244, 63, 94, 0.16); border-radius: 20px; padding: 1.1rem;
                    box-shadow: var(--ic-depth-card); position: sticky; top: 3.4rem; width: 100%; box-sizing: border-box;
                }
                .ic-summary-head { display: flex; align-items: baseline; justify-content: space-between; gap: 0.5rem; margin-bottom: 0.85rem; }
                .ic-summary-title { font-size: 0.92rem; font-weight: 550; margin: 0; color: #0f172a; }
                .ic-summary-count { font-size: 0.7rem; font-weight: 550; color: #059669; }
                .ic-field-group { margin-bottom: 0.88rem; }
                .ic-field-label { display: block; font-size: 0.7rem; font-weight: 500; color: #475569; margin-bottom: 0.35rem; }

                .ic-target-row { display: flex; align-items: center; gap: 0.4rem; margin-bottom: 0.45rem; }
                .ic-unit-pills { display: inline-flex; background: rgb(255, 241, 242); border-radius: 10px; padding: 2px; flex-shrink: 0; }
                .ic-unit-pill {
                    border: none; border-radius: 8px; padding: 0.36rem 0.56rem; font-size: 0.7rem; font-weight: 550;
                    background: transparent; color: #64748b; cursor: pointer;
                }
                .ic-unit-pill.active { background: #ffffff; color: #f43f5e; box-shadow: 0 2px 6px rgba(244, 63, 94, 0.16); }

                .ic-kb-presets { display: grid; grid-template-columns: repeat(auto-fit, minmax(56px, 1fr)); gap: 0.28rem; }
                .ic-preset-chip {
                    background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.1); border-radius: 999px;
                    padding: 0.28rem 0.2rem; font-size: 0.66rem; font-weight: 500; color: #475569; cursor: pointer; transition: all 0.15s ease;
                }
                .ic-preset-chip:hover { border-color: rgba(244, 63, 94, 0.32); color: #f43f5e; }
                .ic-preset-chip.active { background: linear-gradient(135deg, #fb7185 0%, #f43f5e 100%); color: #ffffff; border-color: transparent; font-weight: 550; }

                .ic-option-row { display: grid; gap: 0.35rem; }
                .ic-option-row.three { grid-template-columns: repeat(3, minmax(0, 1fr)); }
                .ic-option-pill {
                    background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.1); border-radius: 11px;
                    padding: 0.42rem 0.3rem; font-size: 0.7rem; font-weight: 500; color: #475569; cursor: pointer; transition: all 0.16s ease;
                }
                .ic-option-pill:hover { border-color: rgba(244, 63, 94, 0.32); color: #f43f5e; }
                .ic-option-pill.active { background: linear-gradient(135deg, #fb7185 0%, #f43f5e 100%); color: #ffffff; border-color: transparent; font-weight: 550; }

                .ic-filename-row { display: flex; align-items: center; gap: 0.4rem; }
                .ic-filename-input {
                    flex: 1; min-width: 0; padding: 0.5rem 0.68rem; font-size: 0.78rem; font-weight: 500;
                    border: 1px solid rgba(15, 23, 42, 0.12); border-radius: 11px; outline: none; color: #0f172a;
                    background: #ffffff; box-sizing: border-box;
                }
                .ic-filename-input:focus { border-color: #f43f5e; box-shadow: 0 0 0 3px rgba(244, 63, 94, 0.12); }
                .ic-ext-badge { font-size: 0.68rem; font-weight: 550; color: #f43f5e; background: rgba(244, 63, 94, 0.1); padding: 0.4rem 0.55rem; border-radius: 10px; flex-shrink: 0; }

                .ic-action-stack { display: flex; flex-direction: column; gap: 0.5rem; }
                .ic-quality-note { margin: 0; font-size: 0.68rem; font-weight: 500; color: #059669; text-align: center; line-height: 1.35; }
                .ic-export-btn {
                    width: 100%; border: none; padding: 0.74rem 1rem; font-weight: 550;
                    display: flex; align-items: center; justify-content: center; gap: 7px;
                    cursor: pointer; transition: all 0.2s ease; font-size: 0.82rem; border-radius: 999px; color: #ffffff;
                    background: linear-gradient(135deg, #fb7185 0%, #f43f5e 100%);
                    box-shadow: 0 8px 18px -6px rgba(244, 63, 94, 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.32);
                }
                .ic-export-btn.is-secondary {
                    background: #ffffff; color: #334155; border: 1px solid rgba(15, 23, 42, 0.12);
                    box-shadow: 0 2px 8px -4px rgba(15, 23, 42, 0.1);
                }
                .ic-export-btn.is-secondary:hover:not(:disabled) { border-color: rgba(244, 63, 94, 0.4); color: #f43f5e; transform: translateY(-1px); box-shadow: 0 6px 14px -6px rgba(244, 63, 94, 0.2); }
                .ic-export-btn:hover:not(:disabled):not(.is-secondary) { transform: translateY(-1px); box-shadow: 0 10px 22px -6px rgba(244, 63, 94, 0.44), inset 0 1px 0 rgba(255, 255, 255, 0.32); }
                .ic-export-btn:disabled { opacity: 0.48; cursor: not-allowed; background: #e2e8f0 !important; border-color: transparent !important; box-shadow: none !important; color: #64748b !important; }

                /* Full Screen Preview Modal */
                .ic-fullscreen-overlay {
                    position: fixed; inset: 0; z-index: 10050; background: rgba(15, 23, 42, 0.94);
                    backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
                    display: flex; flex-direction: column; padding: env(safe-area-inset-top, 0px) 1rem env(safe-area-inset-bottom, 0px);
                }
                .ic-fullscreen-header {
                    display: flex; align-items: center; justify-content: space-between; gap: 0.75rem;
                    padding: 0.85rem 0.25rem; flex-wrap: wrap;
                }
                .ic-fs-tabs {
                    display: inline-flex; gap: 0.3rem; padding: 0.25rem; border-radius: 999px;
                    background: rgba(255, 255, 255, 0.1); border: 1px solid rgba(255, 255, 255, 0.14);
                }
                .ic-fs-tab {
                    border: none; border-radius: 999px; padding: 0.38rem 0.8rem; font-size: 0.74rem; font-weight: 550;
                    background: transparent; color: rgba(255, 255, 255, 0.75); cursor: pointer; transition: all 0.16s ease;
                }
                .ic-fs-tab.active { background: #ffffff; color: #0f172a; }
                .ic-fs-meta { display: inline-flex; align-items: center; gap: 0.75rem; color: rgba(255, 255, 255, 0.82); font-size: 0.74rem; font-weight: 500; }
                .ic-fs-close {
                    width: 34px; height: 34px; border-radius: 999px; border: 1px solid rgba(255, 255, 255, 0.18);
                    background: rgba(255, 255, 255, 0.1); color: #ffffff; display: inline-flex; align-items: center; justify-content: center;
                    cursor: pointer; transition: background 0.16s ease;
                }
                .ic-fs-close:hover { background: rgba(255, 255, 255, 0.2); }
                .ic-fullscreen-stage {
                    flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center; padding: 0.4rem 0 1rem;
                }
                .ic-fullscreen-stage img {
                    max-width: 100%; max-height: 100%; object-fit: contain; border-radius: 0;
                    box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
                }

                /* Post-Download Completion & Other Tools */
                .ic-complete-wrap { width: 100%; max-width: 720px; margin: 0.75rem auto 0; display: flex; flex-direction: column; gap: 1.5rem; }
                .ic-complete-card {
                    background: linear-gradient(180deg, #ffffff 0%, rgb(255, 248, 249) 100%);
                    border: 1px solid rgba(244, 63, 94, 0.16); border-radius: 22px; padding: 1.35rem;
                    box-shadow: var(--ic-depth-card); display: flex; flex-direction: column; gap: 1rem;
                }
                .ic-complete-top { display: flex; flex-direction: column; align-items: flex-start; gap: 0.45rem; }
                .ic-complete-badge { display: inline-flex; align-items: center; gap: 0.35rem; padding: 0.28rem 0.72rem; border-radius: 999px; background: #ecfdf5; border: 1px solid rgba(16, 185, 129, 0.22); color: #059669; font-size: 0.72rem; font-weight: 550; }
                .ic-complete-heading { margin: 0; font-size: 1.12rem; font-weight: 600; color: #0f172a; letter-spacing: -0.015em; }
                .ic-final-file-well {
                    background: linear-gradient(135deg, rgb(255, 241, 242) 0%, rgb(255, 228, 230) 52%, rgb(255, 237, 240) 100%);
                    border: 1px solid rgba(244, 63, 94, 0.16); border-radius: 16px; padding: 0.85rem; box-shadow: var(--ic-depth-inset-lg);
                }
                .ic-final-file-row { background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.08); border-radius: 0; padding: 0.7rem 0.85rem; display: flex; align-items: center; gap: 0.85rem; box-shadow: 0 6px 14px -8px rgba(15, 23, 42, 0.12); }
                .ic-final-thumb { width: 48px; height: 48px; border: 1px solid rgba(15, 23, 42, 0.1); border-radius: 0; background: #f8fafc; display: flex; align-items: center; justify-content: center; overflow: hidden; flex-shrink: 0; }
                .ic-final-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
                .ic-final-meta-col { min-width: 0; flex: 1; }
                .ic-final-filename { margin: 0 0 0.22rem; font-size: 0.92rem; font-weight: 600; color: #0f172a; word-break: break-word; }
                .ic-final-specs { margin: 0; font-size: 0.74rem; font-weight: 450; color: #64748b; }
                .ic-complete-actions { display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap; }
                .ic-download-again-btn { flex: 1; min-width: 170px; }
                .ic-secondary-pill-btn {
                    display: inline-flex; align-items: center; justify-content: center; gap: 0.32rem; padding: 0.72rem 1.05rem;
                    border-radius: 999px; border: 1px solid rgba(15, 23, 42, 0.12); background: #ffffff; color: #334155;
                    font-size: 0.8rem; font-weight: 550; cursor: pointer; transition: all 0.18s ease;
                }
                .ic-secondary-pill-btn:hover { border-color: rgba(244, 63, 94, 0.35); color: #f43f5e; }

                .ic-other-tools-section { display: flex; flex-direction: column; gap: 0.72rem; }
                .ic-other-tools-header { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
                .ic-other-tools-header h3 { margin: 0; font-size: 0.9rem; font-weight: 550; color: #0f172a; }
                .ic-all-tools-link { display: inline-flex; align-items: center; gap: 0.28rem; border: none; background: transparent; color: #f43f5e; font-size: 0.76rem; font-weight: 550; cursor: pointer; padding: 0.2rem 0.1rem; }
                .ic-other-tools-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(195px, 1fr)); gap: 0.65rem; }
                .ic-other-tool-card {
                    display: flex; align-items: center; gap: 0.65rem; padding: 0.72rem 0.85rem; background: #ffffff;
                    border: 1px solid rgba(15, 23, 42, 0.08); border-radius: 16px;
                    box-shadow: 0 6px 16px -10px rgba(15, 23, 42, 0.12), inset 0 1px 0 #ffffff; cursor: pointer; text-align: left;
                    transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
                }
                .ic-other-tool-card:hover { transform: translateY(-2px); border-color: rgba(244, 63, 94, 0.3); box-shadow: 0 10px 22px -10px rgba(244, 63, 94, 0.22); }
                .ic-other-tool-icon { width: 34px; height: 34px; border-radius: 10px; background: rgba(244, 63, 94, 0.1); color: #f43f5e; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
                .ic-other-tool-text { display: flex; flex-direction: column; min-width: 0; flex: 1; }
                .ic-other-tool-text strong { font-size: 0.78rem; font-weight: 550; color: #0f172a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .ic-other-tool-text span { font-size: 0.67rem; font-weight: 450; color: #64748b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .ic-other-tool-arrow { color: #94a3b8; flex-shrink: 0; }

                .error-toast { position: fixed; bottom: 2rem; left: 50%; transform: translateX(-50%); background: #ffffff; padding: 0.85rem 1.35rem; border-radius: 14px; box-shadow: 0 20px 40px rgba(15, 23, 42, 0.14); display: flex; align-items: center; gap: 10px; z-index: 10000; border: 1px solid #fee2e2; font-size: 0.82rem; }
                .success-toast { position: fixed; bottom: 2rem; left: 50%; transform: translateX(-50%); color: #ffffff; padding: 0.78rem 1.35rem; border-radius: 999px; display: flex; align-items: center; gap: 10px; z-index: 10000; font-size: 0.82rem; font-weight: 550; box-shadow: 0 20px 40px rgba(15, 23, 42, 0.2); background: #0f172a; }
                .toast-close-btn { background: none; border: none; color: #94a3b8; cursor: pointer; }
                .spin { animation: spin 1s linear infinite; }
                @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }

                @media (max-width: 768px) {
                    .img-compressor-container { padding-top: 0 !important; padding-bottom: 5.5rem !important; }
                    .ic-header { margin: 0 -0.75rem 0.85rem; padding: calc(env(safe-area-inset-top, 0px) + 0.65rem) 0.75rem 0.65rem; }
                    .ic-title { font-size: 0.94rem; }
                    .ic-dropzone { height: 148px; }
                    .ic-cap-item { padding: 0.38rem 0.42rem; gap: 0.3rem; }
                    .ic-cap-text h3 { font-size: 0.66rem; }
                    .ic-preview-well { height: 210px; }
                    .ic-summary-card { position: static; margin-top: 0.25rem; padding: 1rem; }
                    .ic-complete-card { padding: 1rem; border-radius: 18px; }
                    .ic-other-tools-grid { grid-template-columns: 1fr; }
                }
            `}</style>
        </main>
    );
};

export default ImgCompressor;
