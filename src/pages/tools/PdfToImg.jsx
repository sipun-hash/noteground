import SEO from '../../components/SEO';
import { buildToolStructuredData } from '../../utils/seoSchemas';
import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
    FileText, Download, ArrowRight,
    X, RotateCw, ChevronLeft,
    AlertCircle, Plus, Image as ImageIcon,
    Check, Layers, Minimize2, Scissors
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import * as pdfjsLib from 'pdfjs-dist';
import { configurePdfWorker } from '../../utils/pdfWorker';
import JSZip from 'jszip';
import {
    isPdfFile,
    computeThumbnailScale,
    formatBytesCompact,
    canvasToThumbnailUrl
} from '../../utils/pdfMergeHelpers';
import { consumeHandoffFiles } from '../../services/toolHandoffStore';

// Set up bundled local PDF.js worker
configurePdfWorker(pdfjsLib);

const PageImageCard = ({ page, isSelected, onToggle, onDownloadSingle, formatExt }) => {
    return (
        <div
            className={`pi-page-card ${isSelected ? 'is-selected' : ''}`}
            onClick={() => onToggle(page.pageNumber)}
        >
            <div className="pi-thumb-box">
                <button
                    type="button"
                    className={`pi-page-check ${isSelected ? 'checked' : ''}`}
                    onClick={(e) => {
                        e.stopPropagation();
                        onToggle(page.pageNumber);
                    }}
                    aria-label={isSelected ? `Deselect page ${page.pageNumber}` : `Select page ${page.pageNumber}`}
                    title={isSelected ? 'Included in export' : 'Excluded'}
                >
                    {isSelected && <Check size={10} strokeWidth={3.5} />}
                </button>
                <img
                    src={page.thumbnail}
                    alt={`Page ${page.pageNumber}`}
                    draggable={false}
                />
                {!isSelected && <div className="pi-glass-blur" aria-hidden="true" />}
            </div>

            <div className="pi-card-footer">
                <span className="pi-page-num">P{page.pageNumber}</span>
                <button
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation();
                        onDownloadSingle(page.pageNumber);
                    }}
                    className="pi-save-icon-btn"
                    aria-label={`Save page ${page.pageNumber} as ${formatExt}`}
                    title={`Save P${page.pageNumber} (.${formatExt})`}
                >
                    <Download size={12} strokeWidth={2.2} />
                </button>
            </div>
        </div>
    );
};

const PdfToImg = () => {
    const navigate = useNavigate();
    const [file, setFile] = useState(null);
    const [pages, setPages] = useState([]);
    const [totalPages, setTotalPages] = useState(0);
    const [selectedPages, setSelectedPages] = useState(new Set());
    const [format, setFormat] = useState('png'); // 'png' | 'jpeg'
    const [quality, setQuality] = useState('2'); // '1' | '2' | '3'
    const [outputName, setOutputName] = useState('');
    const [loading, setLoading] = useState(false);
    const [loadProgress, setLoadProgress] = useState(0);
    const [pendingPageCount, setPendingPageCount] = useState(0);
    const [loadingMeta, setLoadingMeta] = useState({ phase: 'idle', title: '', fileName: '' });
    const [processing, setProcessing] = useState(false);
    const [exportProgressLabel, setExportProgressLabel] = useState('');
    const [isDraggingOver, setIsDraggingOver] = useState(false);
    const [exportResult, setExportResult] = useState(null);
    const [error, setError] = useState(null);
    const [success, setSuccess] = useState(null);

    const fileInputRef = useRef(null);
    const loadSessionRef = useRef(0);
    const objectUrlsRef = useRef([]);
    const resultUrlRef = useRef(null);
    const pdfDocRef = useRef(null);

    const formatExt = format === 'png' ? 'png' : 'jpg';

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
            pdfDocRef.current?.destroy?.();
            pdfDocRef.current = null;
        };
    }, []);

    const loadPdf = async (selectedFile) => {
        const currentSession = ++loadSessionRef.current;
        revokeTrackedUrls();
        revokeResultUrl();
        pdfDocRef.current?.destroy?.();
        pdfDocRef.current = null;

        setExportResult(null);
        setLoading(true);
        setLoadProgress(6);
        setPendingPageCount(4);
        setLoadingMeta({ phase: 'parsing', title: 'Preparing PDF previews...', fileName: selectedFile.name });
        setError(null);
        setSuccess(null);
        setFile(selectedFile);
        setPages([]);
        setTotalPages(0);
        setSelectedPages(new Set());
        setOutputName(`${selectedFile.name.replace(/\.pdf$/i, '')}_images`);

        const sharedCanvas = document.createElement('canvas');
        const sharedCtx = sharedCanvas.getContext('2d', { alpha: false });

        try {
            const arrayBuffer = await selectedFile.arrayBuffer();
            const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) }).promise;

            if (loadSessionRef.current !== currentSession) {
                pdf.destroy?.();
                return;
            }

            pdfDocRef.current = pdf;
            setTotalPages(pdf.numPages);
            setPendingPageCount(pdf.numPages);
            setSelectedPages(new Set(Array.from({ length: pdf.numPages }, (_, idx) => idx + 1)));

            const sessionPrefix = Math.random().toString(36).substring(2, 8);
            const CHUNK_SIZE = 3;
            let renderedCount = 0;

            for (let start = 1; start <= pdf.numPages; start += CHUNK_SIZE) {
                if (loadSessionRef.current !== currentSession) break;

                const end = Math.min(pdf.numPages, start + CHUNK_SIZE - 1);
                setLoadingMeta({
                    phase: 'rendering',
                    title: `Rendering pages ${start}–${end} of ${pdf.numPages}`,
                    fileName: selectedFile.name
                });

                const chunkPages = [];
                for (let pageNum = start; pageNum <= end; pageNum++) {
                    if (loadSessionRef.current !== currentSession) break;
                    try {
                        const page = await pdf.getPage(pageNum);
                        const baseVp = page.getViewport({ scale: 1 });
                        const thumbScale = computeThumbnailScale(baseVp.width, 280);
                        const viewport = page.getViewport({ scale: thumbScale });

                        sharedCanvas.width = Math.max(1, Math.round(viewport.width));
                        sharedCanvas.height = Math.max(1, Math.round(viewport.height));
                        sharedCtx.fillStyle = '#ffffff';
                        sharedCtx.fillRect(0, 0, sharedCanvas.width, sharedCanvas.height);

                        await page.render({ canvasContext: sharedCtx, viewport }).promise;
                        page.cleanup?.();

                        const { url, isObjectUrl } = await canvasToThumbnailUrl(sharedCanvas);
                        if (isObjectUrl) objectUrlsRef.current.push(url);

                        chunkPages.push({
                            id: `page-${sessionPrefix}-${pageNum}`,
                            pageNumber: pageNum,
                            thumbnail: url,
                            width: sharedCanvas.width,
                            height: sharedCanvas.height
                        });
                    } catch (pageErr) {
                        console.error(`Error rendering page ${pageNum}:`, pageErr);
                    }
                    renderedCount++;
                }

                if (loadSessionRef.current === currentSession && chunkPages.length > 0) {
                    setPages((prev) => [...prev, ...chunkPages]);
                    setPendingPageCount((prev) => Math.max(0, prev - chunkPages.length));
                    setLoadProgress(Math.round((renderedCount / pdf.numPages) * 100));
                }

                await new Promise((resolve) => setTimeout(resolve, 0));
            }
        } catch (err) {
            console.error("PDF.js Load Error:", err);
            if (loadSessionRef.current === currentSession) {
                setError(`Failed to load PDF: ${err.message || "Unknown error"}`);
                setFile(null);
                setPages([]);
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

    useEffect(() => {
        const handoff = consumeHandoffFiles();
        if (handoff?.files?.length) {
            const firstPdf = handoff.files.find(isPdfFile);
            if (firstPdf) {
                loadPdf(firstPdf);
            }
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const handleFileChange = async (e) => {
        const selectedFile = e.target?.files?.[0];
        if (fileInputRef.current) fileInputRef.current.value = '';
        if (!selectedFile) return;
        if (!isPdfFile(selectedFile)) {
            setError("Please select a valid PDF file.");
            return;
        }
        await loadPdf(selectedFile);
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
        const valid = dropped.find(isPdfFile);
        if (!valid) {
            if (dropped.length > 0) setError("Please drop a valid PDF file.");
            return;
        }
        await loadPdf(valid);
    };

    const togglePageSelection = (pageNum) => {
        setSelectedPages((prev) => {
            const next = new Set(prev);
            if (next.has(pageNum)) next.delete(pageNum);
            else next.add(pageNum);
            return next;
        });
    };

    const selectAll = () => {
        setSelectedPages(new Set(pages.map((p) => p.pageNumber)));
    };

    const deselectAll = () => {
        setSelectedPages(new Set());
    };

    const invertSelection = () => {
        const next = new Set();
        for (const p of pages) {
            if (!selectedPages.has(p.pageNumber)) next.add(p.pageNumber);
        }
        setSelectedPages(next);
    };

    const ensureLoadedPdf = async () => {
        if (pdfDocRef.current) return pdfDocRef.current;
        const arrayBuffer = await file.arrayBuffer();
        const loaded = await pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) }).promise;
        pdfDocRef.current = loaded;
        return loaded;
    };

    const renderPageWithDocToBlob = async (pdf, pageNum, renderScale, sharedCanvas, sharedCtx) => {
        const page = await pdf.getPage(pageNum);
        const viewport = page.getViewport({ scale: parseFloat(renderScale) || 2 });

        sharedCanvas.width = Math.max(1, Math.round(viewport.width));
        sharedCanvas.height = Math.max(1, Math.round(viewport.height));
        sharedCtx.fillStyle = '#ffffff';
        sharedCtx.fillRect(0, 0, sharedCanvas.width, sharedCanvas.height);

        await page.render({ canvasContext: sharedCtx, viewport }).promise;
        page.cleanup?.();

        const mimeType = format === 'png' ? 'image/png' : 'image/jpeg';
        const qualityArg = format === 'png' ? undefined : 0.94;
        return new Promise((resolve, reject) => {
            sharedCanvas.toBlob((blob) => {
                if (blob) resolve(blob);
                else reject(new Error('Image encoding failed'));
            }, mimeType, qualityArg);
        });
    };

    const triggerBlobResult = (blob, fileName, pageCount, mode, previewThumb = null) => {
        revokeResultUrl();
        const url = URL.createObjectURL(blob);
        resultUrlRef.current = url;

        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

        setExportResult({
            fileName,
            downloadUrl: url,
            sizeBytes: blob.size,
            pageCount,
            mode,
            formatLabel: formatExt.toUpperCase(),
            scaleLabel: `${quality}x`,
            previewThumb: previewThumb || (mode === 'image' ? url : null)
        });
    };

    const sanitizeFileBase = (rawName, fallback) => {
        const cleaned = String(rawName || '')
            .trim()
            .replace(/\.(png|jpg|jpeg|zip)$/i, '')
            .replace(/[<>:"/\\|?*]/g, '_');
        return cleaned || fallback;
    };

    const handleDownloadSingle = async (pageNum) => {
        if (!file || processing) return;
        setProcessing(true);
        setExportProgressLabel(`Exporting P${pageNum}...`);
        setError(null);
        setSuccess(null);

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d', { alpha: false });

        try {
            const pdf = await ensureLoadedPdf();
            const blob = await renderPageWithDocToBlob(pdf, pageNum, quality, canvas, ctx);
            const fileBase = sanitizeFileBase(outputName, 'image');
            const outName = `${fileBase}_page_${pageNum}.${formatExt}`;
            const previewThumb = pages.find((p) => p.pageNumber === pageNum)?.thumbnail || null;

            triggerBlobResult(blob, outName, 1, 'image', previewThumb);
            setSuccess(`Saved P${pageNum} as .${formatExt}!`);
            setTimeout(() => setSuccess(null), 3000);
        } catch (err) {
            console.error("Single Download Error:", err);
            setError("Failed to convert page to image.");
        } finally {
            setProcessing(false);
            setExportProgressLabel('');
        }
    };

    const handleExportSelection = async (onlySelected = true) => {
        const targets = onlySelected
            ? Array.from(selectedPages).sort((a, b) => a - b)
            : pages.map((p) => p.pageNumber);

        if (targets.length === 0) {
            setError("Select at least one page to convert.");
            return;
        }

        if (targets.length === 1) {
            await handleDownloadSingle(targets[0]);
            return;
        }

        setProcessing(true);
        setExportProgressLabel(`Converting 1/${targets.length}...`);
        setError(null);
        setSuccess(null);

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d', { alpha: false });

        try {
            const pdf = await ensureLoadedPdf();
            const zip = new JSZip();
            const fileBase = sanitizeFileBase(outputName, 'extracted_images');

            for (let idx = 0; idx < targets.length; idx++) {
                const pageNum = targets[idx];
                setExportProgressLabel(`Converting ${idx + 1}/${targets.length}...`);
                const imgBlob = await renderPageWithDocToBlob(pdf, pageNum, quality, canvas, ctx);
                zip.file(`${fileBase}_page_${String(pageNum).padStart(3, '0')}.${formatExt}`, imgBlob);
            }

            setExportProgressLabel('Creating ZIP...');
            const zipContent = await zip.generateAsync({ type: 'blob' });
            const outZipName = fileBase.endsWith('_images') ? `${fileBase}.zip` : `${fileBase}_images.zip`;
            const coverThumb = pages.find((p) => p.pageNumber === targets[0])?.thumbnail || null;

            triggerBlobResult(zipContent, outZipName, targets.length, 'zip', coverThumb);
            setSuccess(`Converted ${targets.length} pages into ZIP!`);
            setTimeout(() => setSuccess(null), 3000);
        } catch (err) {
            console.error("ZIP Conversion Error:", err);
            setError("Failed to export pages. Ensure the PDF is not password protected.");
        } finally {
            setProcessing(false);
            setExportProgressLabel('');
        }
    };

    const handleDownloadAgain = () => {
        if (!exportResult?.downloadUrl) return;
        const link = document.createElement('a');
        link.href = exportResult.downloadUrl;
        link.download = exportResult.fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const reset = () => {
        loadSessionRef.current += 1;
        revokeTrackedUrls();
        revokeResultUrl();
        pdfDocRef.current?.destroy?.();
        pdfDocRef.current = null;
        setExportResult(null);
        setLoading(false);
        setPendingPageCount(0);
        setLoadProgress(0);
        setLoadingMeta({ phase: 'idle', title: '', fileName: '' });
        setExportProgressLabel('');
        setFile(null);
        setPages([]);
        setTotalPages(0);
        setSelectedPages(new Set());
        setOutputName('');
        setError(null);
        setSuccess(null);
    };

    const relatedTools = [
        { id: 'img-to-pdf', label: 'Image to PDF', route: '/workspace/img-to-pdf', icon: Layers, desc: 'Combine images to PDF' },
        { id: 'img-compressor', label: 'Image Optimizer', route: '/workspace/img-compressor', icon: Minimize2, desc: 'Compress JPG or PNG' },
        { id: 'pdf-split', label: 'Split PDF', route: '/workspace/pdf-split', icon: Scissors, desc: 'Extract specific pages' }
    ];

    return (
        <main className="container pop-in pdf-to-img-container">
            <SEO
                title="Convert PDF to Image - High-Quality JPG/PNG Free"
                description="Convert PDF pages into high-resolution JPG or PNG images online. Free, fast, and secure client-side extraction on Noteground."
                canonicalPath="/workspace/pdf-to-img"
                structuredData={buildToolStructuredData({
                    name: 'Convert PDF to Image - High-Quality JPG/PNG Free',
                    description: 'Convert PDF pages into high-resolution JPG or PNG images online. Free, fast, and secure client-side extraction on Noteground.',
                    path: '/workspace/pdf-to-img'
                })}
            />

            <header className="pi-header">
                <div className="pi-header-left">
                    <button
                        type="button"
                        onClick={() => (exportResult ? setExportResult(null) : navigate('/workspace'))}
                        className="pi-bare-back-btn"
                        aria-label={exportResult ? 'Back to Pages' : 'Back to Workspace'}
                        title="Back"
                    >
                        <ChevronLeft size={20} strokeWidth={2.1} />
                    </button>
                    <div className="pi-header-brand">
                        <ImageIcon size={17} strokeWidth={2} className="pi-brand-icon" />
                        <h1 className="pi-title">PDF to Image</h1>
                    </div>
                </div>

                {file && (
                    <button
                        type="button"
                        onClick={reset}
                        className="pi-bare-clear-btn"
                        title="Clear All"
                    >
                        <X size={14} strokeWidth={2.1} />
                        <span>{exportResult ? 'New File' : 'Clear'}</span>
                    </button>
                )}
            </header>

            <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                accept="application/pdf"
                style={{ display: 'none' }}
            />

            {exportResult ? (
                <section className="pi-complete-wrap" aria-label="Export Complete">
                    <div className="pi-complete-card">
                        <div className="pi-complete-top">
                            <span className="pi-complete-badge">
                                <Check size={13} strokeWidth={2.5} />
                                <span>Download Complete</span>
                            </span>
                            <h2 className="pi-complete-heading">
                                {exportResult.mode === 'zip' ? 'Your image ZIP is ready' : 'Your image is ready'}
                            </h2>
                        </div>

                        <div className="pi-final-file-well">
                            <div className="pi-final-file-row">
                                <div className="pi-final-thumb">
                                    {exportResult.previewThumb ? (
                                        <img src={exportResult.previewThumb} alt={`${exportResult.fileName} preview`} />
                                    ) : (
                                        <ImageIcon size={20} color="#8b5cf6" />
                                    )}
                                </div>
                                <div className="pi-final-meta-col">
                                    <p className="pi-final-filename">{exportResult.fileName}</p>
                                    <p className="pi-final-specs">
                                        {exportResult.formatLabel} · {exportResult.scaleLabel} · {exportResult.pageCount} {exportResult.pageCount === 1 ? 'image' : 'images'} · {formatBytesCompact(exportResult.sizeBytes)}
                                    </p>
                                </div>
                            </div>
                        </div>

                        <div className="pi-complete-actions">
                            <button
                                type="button"
                                onClick={handleDownloadAgain}
                                className="pi-export-btn pi-download-again-btn"
                            >
                                <Download size={15} />
                                <span>Download Again</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setExportResult(null)}
                                className="pi-secondary-pill-btn"
                            >
                                <ChevronLeft size={14} />
                                <span>Back to Pages</span>
                            </button>
                        </div>
                    </div>

                    <div className="pi-other-tools-section">
                        <div className="pi-other-tools-header">
                            <h3>Other Tools</h3>
                            <button
                                type="button"
                                onClick={() => navigate('/workspace')}
                                className="pi-all-tools-link"
                            >
                                <span>All Tools</span>
                                <ArrowRight size={13} />
                            </button>
                        </div>

                        <div className="pi-other-tools-grid">
                            {relatedTools.map((tool) => {
                                const ToolIcon = tool.icon;
                                return (
                                    <button
                                        key={tool.id}
                                        type="button"
                                        onClick={() => navigate(tool.route)}
                                        className="pi-other-tool-card"
                                    >
                                        <span className="pi-other-tool-icon">
                                            <ToolIcon size={16} strokeWidth={2} />
                                        </span>
                                        <span className="pi-other-tool-text">
                                            <strong>{tool.label}</strong>
                                            <span>{tool.desc}</span>
                                        </span>
                                        <ArrowRight size={13} className="pi-other-tool-arrow" />
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </section>
            ) : !file ? (
                <section className="pi-empty-wrap">
                    <div
                        onClick={() => fileInputRef.current?.click()}
                        onDragOver={handleDragOver}
                        onDragLeave={handleDragLeave}
                        onDrop={handleDropFile}
                        className={`pi-dropzone ${isDraggingOver ? 'is-dragging' : ''}`}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                fileInputRef.current?.click();
                            }
                        }}
                    >
                        <div className="pi-hero-emblem" aria-hidden="true">
                            <div className="pi-paper-card pi-paper-back">
                                <span className="pi-mini-num">PNG</span>
                                <span className="pi-mini-line" />
                                <span className="pi-mini-line short" />
                            </div>
                            <div className="pi-paper-card pi-paper-front">
                                <span className="pi-mini-num">JPG</span>
                                <span className="pi-mini-line" />
                                <span className="pi-mini-line short" />
                            </div>
                            <div className="pi-dropzone-icon">
                                <ImageIcon size={20} strokeWidth={2} />
                            </div>
                        </div>

                        <h2 className="pi-dropzone-title">
                            Drop PDF here or <span>browse</span>
                        </h2>
                        <p className="pi-dropzone-sub">
                            Export pages as high-res PNG or JPG images locally
                        </p>
                    </div>

                    <div className="pi-capabilities">
                        <div className="pi-cap-item">
                            <Check size={14} strokeWidth={2.2} className="pi-cap-bare-icon is-green" />
                            <div className="pi-cap-text">
                                <h3>Local Privacy</h3>
                            </div>
                        </div>
                        <div className="pi-cap-item">
                            <ImageIcon size={14} className="pi-cap-bare-icon is-violet" />
                            <div className="pi-cap-text">
                                <h3>HD PNG &amp; JPG</h3>
                            </div>
                        </div>
                        <div className="pi-cap-item">
                            <Download size={14} className="pi-cap-bare-icon is-amber" />
                            <div className="pi-cap-text">
                                <h3>Single or ZIP</h3>
                            </div>
                        </div>
                    </div>
                </section>
            ) : (
                <div
                    className={`pdf2img-layout-grid has-files ${isDraggingOver ? 'is-dragging-drop' : ''}`}
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDropFile}
                >
                    <div className="pdf2img-main">
                        <section className="pi-file-section">
                            <div className="pi-section-bar">
                                <div className="pi-section-title-group">
                                    <h2 className="pi-section-title">File</h2>
                                    <span className="pi-count-badge">{totalPages || pages.length} pages</span>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => fileInputRef.current?.click()}
                                    className="pi-add-pill-btn"
                                >
                                    <Plus size={14} strokeWidth={2.2} />
                                    <span>Change PDF</span>
                                </button>
                            </div>

                            <div className="pi-files-well">
                                <div className="pi-file-card">
                                    <div className="pi-file-icon"><FileText size={16} /></div>
                                    <div className="pi-file-details">
                                        <p className="pi-file-name" title={file.name}>{file.name}</p>
                                        <p className="pi-file-meta">
                                            {formatBytesCompact(file.size)} · {totalPages || pages.length} {totalPages === 1 ? 'page' : 'pages'}
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={reset}
                                        className="pi-file-remove-btn"
                                        title="Remove file"
                                        aria-label="Remove PDF file"
                                    >
                                        <X size={13} />
                                    </button>
                                </div>
                            </div>
                        </section>

                        <section className="pi-preview-section">
                            {loading && (
                                <div className="pi-inline-progress" role="status" aria-live="polite">
                                    <div className="pi-inline-progress-top">
                                        <div className="pi-loader-head">
                                            <span className="pi-loader-emblem" aria-hidden="true">
                                                <FileText size={14} strokeWidth={2.2} />
                                                <span className="pi-loader-scan" />
                                            </span>
                                            <div className="pi-loader-copy">
                                                <span className="pi-loader-title">
                                                    {loadingMeta.title || 'Rendering previews...'}
                                                </span>
                                                {loadingMeta.fileName && (
                                                    <span className="pi-loader-file">{loadingMeta.fileName}</span>
                                                )}
                                            </div>
                                        </div>
                                        <span className="pi-inline-progress-pct">{loadProgress}%</span>
                                    </div>
                                    <div className="pi-inline-track">
                                        <div className="pi-inline-fill" style={{ width: `${Math.max(8, loadProgress)}%` }} />
                                    </div>
                                </div>
                            )}

                            <div className="pi-section-bar">
                                <div className="pi-section-title-group">
                                    <h2 className="pi-section-title">Pages</h2>
                                    <span className="pi-count-badge">{selectedPages.size}/{pages.length}</span>
                                </div>
                                <div className="pi-toggle-group">
                                    <button type="button" className={`pi-toggle-btn ${pages.length > 0 && selectedPages.size === pages.length ? 'active' : ''}`} onClick={selectAll}>All</button>
                                    <button type="button" className={`pi-toggle-btn ${pages.length > 0 && selectedPages.size === 0 ? 'active' : ''}`} onClick={deselectAll}>None</button>
                                    <button type="button" className="pi-toggle-btn" onClick={invertSelection}>Invert</button>
                                </div>
                            </div>

                            <div className="pi-preview-well">
                                {pages.length === 0 && loading ? (
                                    <div className="pi-pages-track" aria-label="Loading PDF page previews">
                                        {Array.from({ length: Math.min(6, Math.max(3, pendingPageCount || 3)) }).map((_, idx) => (
                                            <div key={`init-skel-${idx}`} className="pi-page-card pi-page-skeleton">
                                                <div className="pi-thumb-box pi-skel-body">
                                                    <span className="pi-skel-box pi-skel-overlay-box" />
                                                    <div className="pi-skel-lines">
                                                        <span />
                                                        <span />
                                                        <span className="short" />
                                                    </div>
                                                </div>
                                                <div className="pi-card-footer">
                                                    <span className="pi-skel-label" />
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="pi-pages-track">
                                        {pages.map((page) => (
                                            <PageImageCard
                                                key={page.id}
                                                page={page}
                                                isSelected={selectedPages.has(page.pageNumber)}
                                                onToggle={togglePageSelection}
                                                onDownloadSingle={handleDownloadSingle}
                                                formatExt={formatExt}
                                            />
                                        ))}

                                        {loading && Array.from({ length: Math.min(3, Math.max(1, pendingPageCount)) }).map((_, idx) => (
                                            <div key={`tail-skel-${idx}`} className="pi-page-card pi-page-skeleton">
                                                <div className="pi-thumb-box pi-skel-body">
                                                    <span className="pi-skel-box pi-skel-overlay-box" />
                                                    <div className="pi-skel-lines">
                                                        <span />
                                                        <span />
                                                        <span className="short" />
                                                    </div>
                                                </div>
                                                <div className="pi-card-footer">
                                                    <span className="pi-skel-label" />
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </section>
                    </div>

                    <aside className="pdf2img-sidebar">
                        <div className="pi-summary-card">
                            <div className="pi-summary-head">
                                <h3 className="pi-summary-title">Export</h3>
                                <span className="pi-summary-count">{selectedPages.size} of {pages.length} selected</span>
                            </div>

                            <div className="pi-field-group">
                                <label className="pi-field-label">Format</label>
                                <div className="pi-seg-tabs">
                                    <button
                                        type="button"
                                        className={`pi-seg-tab ${format === 'png' ? 'active' : ''}`}
                                        onClick={() => setFormat('png')}
                                    >
                                        PNG
                                    </button>
                                    <button
                                        type="button"
                                        className={`pi-seg-tab ${format === 'jpeg' ? 'active' : ''}`}
                                        onClick={() => setFormat('jpeg')}
                                    >
                                        JPG
                                    </button>
                                </div>
                                <p className="pi-mode-hint">
                                    {format === 'png'
                                        ? 'Crisp lossless images for notes & diagrams.'
                                        : 'Smaller compressed JPG files for quick sharing.'}
                                </p>
                            </div>

                            <div className="pi-field-group">
                                <label className="pi-field-label">Quality</label>
                                <div className="pi-scale-row">
                                    {[
                                        { val: '1', label: '1x Web' },
                                        { val: '2', label: '2x HD' },
                                        { val: '3', label: '3x Ultra' }
                                    ].map((opt) => (
                                        <button
                                            key={opt.val}
                                            type="button"
                                            className={`pi-scale-pill ${quality === opt.val ? 'active' : ''}`}
                                            onClick={() => setQuality(opt.val)}
                                        >
                                            {opt.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="pi-field-group">
                                <label className="pi-field-label" htmlFor="pi-output-name">File name</label>
                                <div className="pi-filename-row">
                                    <input
                                        id="pi-output-name"
                                        type="text"
                                        value={outputName}
                                        onChange={(e) => setOutputName(e.target.value)}
                                        placeholder="extracted_images"
                                        className="pi-filename-input"
                                    />
                                    <span className="pi-ext-badge">
                                        {selectedPages.size === 1 ? `.${formatExt}` : '.zip'}
                                    </span>
                                </div>
                            </div>

                            <div className="pi-export-actions">
                                <button
                                    type="button"
                                    className={`pi-export-btn ${processing ? 'is-processing' : ''}`}
                                    onClick={() => handleExportSelection(true)}
                                    disabled={processing || loading || selectedPages.size === 0}
                                >
                                    {processing ? (
                                        <>
                                            <RotateCw className="spin" size={15} />
                                            <span>{exportProgressLabel || 'Converting...'}</span>
                                        </>
                                    ) : (
                                        <>
                                            <Download size={15} />
                                            <span>
                                                {selectedPages.size === 1
                                                    ? `Download .${formatExt}`
                                                    : `Download ZIP (${selectedPages.size})`}
                                            </span>
                                        </>
                                    )}
                                </button>

                                {pages.length > 1 && selectedPages.size < pages.length && (
                                    <button
                                        type="button"
                                        className="pi-zip-all-btn"
                                        onClick={() => handleExportSelection(false)}
                                        disabled={processing || loading}
                                    >
                                        Export all {pages.length} pages to ZIP
                                    </button>
                                )}

                                {selectedPages.size === 0 && (
                                    <p className="pi-select-hint">Select at least 1 page to export</p>
                                )}
                            </div>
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
                /* PDF to Image - Workspace Violet Depth UI Palette */
                .pdf-to-img-container {
                    min-height: 100vh;
                    min-height: 100svh;
                    display: flex;
                    flex-direction: column;
                    padding-top: 0.75rem;
                    padding-bottom: 3.5rem;
                    --pi-depth-card: 0 10px 26px -14px rgba(15, 23, 42, 0.14), 0 4px 12px -6px rgba(139, 92, 246, 0.14), inset 0 1px 0 #ffffff;
                    --pi-depth-inset-lg: inset 0 4px 10px rgba(139, 92, 246, 0.1), inset 0 -1px 0 rgba(255, 255, 255, 0.88);
                    --pi-depth-inset-sm: inset 0 2px 5px rgba(139, 92, 246, 0.08);
                }

                .pi-header {
                    position: sticky; top: 0; z-index: 40; display: flex; align-items: center; justify-content: space-between;
                    gap: 0.75rem; padding: 0.45rem 0 0.75rem; margin-bottom: 0.85rem;
                    background: linear-gradient(180deg, rgba(248, 250, 252, 0.96) 72%, rgba(248, 250, 252, 0) 100%);
                    backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
                }
                .pi-header-left { display: flex; align-items: center; gap: 0.5rem; min-width: 0; }
                .pi-bare-back-btn {
                    width: 30px; height: 30px; padding: 0; border: none; border-radius: 999px; background: transparent;
                    color: #334155; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
                    flex-shrink: 0; transition: transform 0.16s ease, color 0.16s ease;
                }
                .pi-bare-back-btn:hover { color: #8b5cf6; transform: translateX(-1px); }
                .pi-header-brand { display: inline-flex; align-items: center; gap: 0.45rem; min-width: 0; }
                .pi-brand-icon { color: #8b5cf6; flex-shrink: 0; }
                .pi-title { font-size: 1.05rem; font-weight: 550; color: #0f172a; margin: 0; line-height: 1.2; letter-spacing: -0.015em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .pi-bare-clear-btn {
                    display: inline-flex; align-items: center; gap: 0.28rem; padding: 0.25rem 0.2rem; border: none;
                    background: transparent; color: #8b5cf6; font-size: 0.78rem; font-weight: 500; cursor: pointer;
                    flex-shrink: 0; transition: opacity 0.16s ease, transform 0.16s ease;
                }
                .pi-bare-clear-btn:hover { opacity: 0.8; transform: translateY(-1px); }

                /* Dropzone */
                .pi-empty-wrap { width: 100%; max-width: 660px; margin: auto; display: flex; flex-direction: column; gap: 1rem; }
                .pi-dropzone {
                    position: relative; height: 164px; border: 1.5px dashed rgba(139, 92, 246, 0.3); border-radius: 22px;
                    background: linear-gradient(135deg, rgb(245, 240, 255) 0%, rgb(235, 224, 254) 52%, rgb(242, 236, 255) 100%);
                    display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center;
                    padding: 1.15rem 1.25rem; cursor: pointer;
                    box-shadow: var(--pi-depth-inset-lg), 0 12px 26px -16px rgba(139, 92, 246, 0.26);
                    transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.2s ease, box-shadow 0.2s ease;
                    overflow: hidden;
                }
                .pi-dropzone::before { content: ''; position: absolute; inset: 8px; border-radius: 16px; border: 1px dashed rgba(139, 92, 246, 0.14); pointer-events: none; }
                .pi-dropzone:hover, .pi-dropzone.is-dragging { transform: translateY(-2px); border-color: #8b5cf6; box-shadow: var(--pi-depth-inset-lg), 0 18px 34px -14px rgba(139, 92, 246, 0.32); }
                .pi-hero-emblem { position: relative; width: 82px; height: 50px; display: flex; align-items: center; justify-content: center; margin-bottom: 0.65rem; }
                .pi-paper-card {
                    position: absolute; width: 32px; height: 38px; border-radius: 6px; background: #ffffff;
                    border: 1px solid rgba(139, 92, 246, 0.18); box-shadow: 0 6px 14px -6px rgba(15, 23, 42, 0.16);
                    padding: 4px; display: flex; flex-direction: column; gap: 3px;
                    transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
                }
                .pi-paper-back { transform: translate(-18px, 3px) rotate(-13deg); opacity: 0.9; }
                .pi-paper-front { transform: translate(18px, 3px) rotate(13deg); opacity: 0.94; }
                .pi-mini-num { font-size: 0.48rem; font-weight: 600; color: #8b5cf6; line-height: 1; }
                .pi-mini-line { display: block; height: 3px; width: 100%; border-radius: 2px; background: #e2e8f0; }
                .pi-mini-line.short { width: 65%; }
                .pi-dropzone:hover .pi-paper-back, .pi-dropzone.is-dragging .pi-paper-back { transform: translate(-22px, 0) rotate(-17deg); }
                .pi-dropzone:hover .pi-paper-front, .pi-dropzone.is-dragging .pi-paper-front { transform: translate(22px, 0) rotate(17deg); }
                .pi-dropzone-icon {
                    position: relative; z-index: 2; width: 44px; height: 44px; border-radius: 13px;
                    background: linear-gradient(135deg, #a78bfa 0%, #8b5cf6 100%); color: #ffffff;
                    border: 1px solid rgba(255, 255, 255, 0.35);
                    box-shadow: 0 8px 18px -6px rgba(139, 92, 246, 0.38), inset 0 1px 0 rgba(255, 255, 255, 0.32);
                    display: flex; align-items: center; justify-content: center;
                    transition: transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1);
                }
                .pi-dropzone:hover .pi-dropzone-icon, .pi-dropzone.is-dragging .pi-dropzone-icon { transform: translateY(-3px) scale(1.05); }
                .pi-dropzone-title { font-size: 1rem; font-weight: 550; color: #0f172a; margin: 0 0 0.2rem; line-height: 1.3; position: relative; z-index: 2; }
                .pi-dropzone-title span { color: #8b5cf6; }
                .pi-dropzone-sub { font-size: 0.78rem; font-weight: 450; color: #475569; margin: 0; line-height: 1.4; position: relative; z-index: 2; }

                .pi-capabilities { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.5rem; width: 100%; }
                .pi-cap-item {
                    display: inline-flex; align-items: center; justify-content: center; gap: 0.38rem; padding: 0.42rem 0.55rem;
                    background: linear-gradient(180deg, #ffffff 0%, rgb(248, 245, 255) 100%);
                    border: 1px solid rgba(139, 92, 246, 0.14); border-radius: 999px;
                    box-shadow: 0 4px 10px -6px rgba(139, 92, 246, 0.14), inset 0 1px 0 #ffffff; min-width: 0;
                }
                .pi-cap-bare-icon { flex-shrink: 0; }
                .pi-cap-bare-icon.is-green { color: #10b981; }
                .pi-cap-bare-icon.is-violet { color: #8b5cf6; }
                .pi-cap-bare-icon.is-amber { color: #f59e0b; }
                .pi-cap-text { min-width: 0; }
                .pi-cap-text h3 { font-size: 0.72rem; font-weight: 500; color: #334155; margin: 0; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

                /* Section Bars & Toggles */
                .pi-section-bar { display: flex; align-items: center; justify-content: space-between; gap: 0.65rem; margin-bottom: 0.6rem; }
                .pi-section-title-group { display: flex; align-items: center; gap: 0.45rem; min-width: 0; }
                .pi-section-title { margin: 0; font-size: 0.86rem; font-weight: 550; color: #0f172a; }
                .pi-count-badge { font-size: 0.68rem; font-weight: 550; color: #8b5cf6; background: rgba(139, 92, 246, 0.1); padding: 0.15rem 0.52rem; border-radius: 999px; }
                .pi-add-pill-btn {
                    display: inline-flex; align-items: center; gap: 0.3rem; padding: 0.35rem 0.78rem; border-radius: 999px;
                    border: 1px solid rgba(139, 92, 246, 0.22);
                    background: linear-gradient(135deg, rgba(139, 92, 246, 0.1) 0%, rgba(139, 92, 246, 0.18) 100%);
                    color: #8b5cf6; font-size: 0.72rem; font-weight: 550; cursor: pointer;
                    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.72), 0 2px 6px rgba(139, 92, 246, 0.08);
                    transition: transform 0.15s ease, box-shadow 0.15s ease;
                }
                .pi-add-pill-btn:hover { transform: translateY(-1px); box-shadow: 0 4px 10px rgba(139, 92, 246, 0.16); }

                .pi-toggle-group { display: flex; gap: 0.32rem; flex-shrink: 0; }
                .pi-toggle-btn {
                    background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.1); padding: 0.28rem 0.65rem;
                    font-size: 0.7rem; font-weight: 500; color: #475569; cursor: pointer; border-radius: 999px; transition: all 0.16s ease;
                }
                .pi-toggle-btn:hover { border-color: rgba(139, 92, 246, 0.32); color: #8b5cf6; }
                .pi-toggle-btn.active { background: linear-gradient(135deg, #a78bfa 0%, #8b5cf6 100%); color: #ffffff; border-color: transparent; font-weight: 550; }

                .pi-file-section { margin-top: 0.15rem; }
                .pi-preview-section { margin-top: 1.2rem; }

                .pi-files-well {
                    background: linear-gradient(135deg, rgb(245, 240, 255) 0%, rgb(235, 224, 254) 52%, rgb(242, 236, 255) 100%);
                    border: 1.5px solid rgba(139, 92, 246, 0.16); border-radius: 18px; padding: 0.62rem; box-shadow: var(--pi-depth-inset-lg);
                }
                .pi-file-card {
                    display: flex; align-items: center; gap: 0.65rem; padding: 0.56rem 0.72rem; background: #ffffff;
                    border: 1px solid rgba(15, 23, 42, 0.08); border-left: 3px solid #8b5cf6; border-radius: 0;
                    box-shadow: 0 6px 14px -8px rgba(15, 23, 42, 0.12), inset 0 1px 0 #ffffff;
                }
                .pi-file-icon { color: #8b5cf6; display: flex; align-items: center; flex-shrink: 0; }
                .pi-file-details { flex: 1; min-width: 0; }
                .pi-file-name { font-size: 0.78rem; font-weight: 550; color: #0f172a; margin: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .pi-file-meta { font-size: 0.66rem; font-weight: 450; color: #64748b; margin: 0.08rem 0 0; }
                .pi-file-remove-btn {
                    width: 24px; height: 24px; border-radius: 999px; border: none; background: transparent;
                    color: #94a3b8; display: flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0;
                }
                .pi-file-remove-btn:hover { color: #8b5cf6; background: rgba(139, 92, 246, 0.1); }

                /* Scanning Banner */
                .pi-inline-progress {
                    background: linear-gradient(135deg, #ffffff 0%, rgb(248, 245, 255) 55%, rgb(241, 234, 254) 100%);
                    border: 1px solid rgba(139, 92, 246, 0.18); border-radius: 16px; padding: 0.72rem 0.92rem; margin-bottom: 0.85rem;
                    box-shadow: 0 10px 22px -12px rgba(139, 92, 246, 0.2), inset 0 1px 0 #ffffff;
                    animation: piPageEnter 0.24s cubic-bezier(0.22, 1, 0.36, 1);
                }
                .pi-inline-progress-top { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; margin-bottom: 0.55rem; }
                .pi-loader-head { display: flex; align-items: center; gap: 0.62rem; min-width: 0; flex: 1; }
                .pi-loader-emblem {
                    position: relative; width: 30px; height: 30px; border-radius: 9px;
                    background: rgba(139, 92, 246, 0.1); border: 1px solid rgba(139, 92, 246, 0.18);
                    color: #8b5cf6; display: flex; align-items: center; justify-content: center; flex-shrink: 0;
                    overflow: hidden; animation: piPulseRing 1.9s ease-in-out infinite;
                }
                .pi-loader-scan {
                    position: absolute; left: 2px; right: 2px; height: 2px; border-radius: 999px;
                    background: linear-gradient(90deg, transparent 0%, #8b5cf6 50%, transparent 100%);
                    box-shadow: 0 0 6px rgba(139, 92, 246, 0.6); animation: piScanBeam 1.25s ease-in-out infinite;
                }
                .pi-loader-copy { display: flex; flex-direction: column; min-width: 0; gap: 0.06rem; }
                .pi-loader-title { font-size: 0.76rem; font-weight: 550; color: #0f172a; line-height: 1.25; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .pi-loader-file { font-size: 0.67rem; font-weight: 450; color: #64748b; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .pi-inline-progress-pct {
                    font-size: 0.72rem; font-weight: 600; font-variant-numeric: tabular-nums; color: #8b5cf6;
                    background: rgba(255, 255, 255, 0.9); border: 1px solid rgba(139, 92, 246, 0.16);
                    padding: 0.18rem 0.52rem; border-radius: 999px; box-shadow: inset 0 1px 0 #ffffff; flex-shrink: 0;
                }
                .pi-inline-track {
                    width: 100%; height: 7px; border-radius: 999px; background: rgba(139, 92, 246, 0.12);
                    box-shadow: inset 0 1px 2px rgba(139, 92, 246, 0.12); overflow: hidden; position: relative;
                }
                .pi-inline-fill {
                    height: 100%; border-radius: 999px; background: linear-gradient(90deg, #c4b5fd 0%, #a78bfa 45%, #8b5cf6 100%);
                    transition: width 0.24s cubic-bezier(0.22, 1, 0.36, 1); position: relative; overflow: hidden;
                }
                .pi-inline-fill::after {
                    content: ''; position: absolute; inset: 0;
                    background: linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.65) 50%, transparent 100%);
                    transform: translateX(-100%); animation: piProgressFlow 1.2s ease-in-out infinite;
                }
                @keyframes piScanBeam { 0%, 100% { top: 4px; opacity: 0.35; } 50% { top: calc(100% - 6px); opacity: 1; } }
                @keyframes piPulseRing { 0%, 100% { box-shadow: 0 0 0 0 rgba(139, 92, 246, 0.22); } 50% { box-shadow: 0 0 0 5px rgba(139, 92, 246, 0); } }
                @keyframes piProgressFlow { 0% { transform: translateX(-100%); } 100% { transform: translateX(180%); } }
                @keyframes piPageEnter { 0% { opacity: 0; transform: translateY(10px) scale(0.96); } 100% { opacity: 1; transform: translateY(0) scale(1); } }
                @keyframes piShimmerSlide { 0% { background-position: -200% 0; } 100% { background-position: 200% 0; } }

                /* Horizontal Single-Row Swipeable Pages Well */
                .pi-preview-well {
                    background: linear-gradient(135deg, rgb(245, 240, 255) 0%, rgb(235, 224, 254) 52%, rgb(242, 236, 255) 100%);
                    border: 1.5px solid rgba(139, 92, 246, 0.16); border-radius: 18px; padding: 0.78rem;
                    box-shadow: var(--pi-depth-inset-lg); overflow-x: auto; overflow-y: hidden;
                    -webkit-overflow-scrolling: touch; scroll-snap-type: x proximity;
                    scrollbar-width: thin; scrollbar-color: rgba(139, 92, 246, 0.25) transparent;
                }
                .pi-preview-well::-webkit-scrollbar { height: 6px; }
                .pi-preview-well::-webkit-scrollbar-track { background: rgba(255, 255, 255, 0.55); border-radius: 999px; }
                .pi-preview-well::-webkit-scrollbar-thumb { background: rgba(139, 92, 246, 0.25); border-radius: 999px; }
                .pi-preview-well::-webkit-scrollbar-thumb:hover { background: #8b5cf6; }

                .pi-pages-track {
                    display: flex; flex-direction: row; flex-wrap: nowrap; gap: 0.75rem;
                    width: max-content; min-width: 100%; align-items: stretch; touch-action: pan-x;
                }

                .pi-page-card {
                    flex: 0 0 132px; width: 132px; scroll-snap-align: start; background: #ffffff;
                    border: 1px solid rgba(15, 23, 42, 0.09); border-radius: 0;
                    display: flex; flex-direction: column; position: relative;
                    transition: box-shadow 0.2s ease, border-color 0.2s ease;
                    box-shadow: 0 6px 16px -8px rgba(15, 23, 42, 0.12), inset 0 1px 0 #ffffff;
                    overflow: hidden; cursor: pointer;
                    animation: piPageEnter 0.26s cubic-bezier(0.22, 1, 0.36, 1);
                }
                .pi-page-card.is-selected { border-color: rgba(139, 92, 246, 0.45); box-shadow: 0 8px 18px -8px rgba(139, 92, 246, 0.22), inset 0 1px 0 #ffffff; }

                .pi-page-skeleton { cursor: default; pointer-events: none; }
                .pi-skel-overlay-box { position: absolute; top: 6px; right: 6px; }
                .pi-skel-box { width: 18px; height: 18px; border-radius: 5px; background: #e2e8f0; }
                .pi-skel-body { background: linear-gradient(90deg, #f8fafc 25%, #f5f3ff 50%, #f8fafc 75%); background-size: 200% 100%; animation: piShimmerSlide 1.35s infinite linear; }
                .pi-skel-lines { width: 68%; display: flex; flex-direction: column; gap: 6px; }
                .pi-skel-lines span { display: block; height: 5px; border-radius: 999px; background: rgba(148, 163, 184, 0.25); }
                .pi-skel-lines span.short { width: 58%; }
                .pi-skel-label { width: 32px; height: 9px; border-radius: 999px; background: #e2e8f0; }

                .pi-page-check {
                    position: absolute; top: 6px; right: 6px; z-index: 20; width: 19px; height: 19px; border-radius: 6px;
                    border: 1.5px solid #cbd5e1; background: rgba(255, 255, 255, 0.96);
                    box-shadow: 0 2px 6px rgba(15, 23, 42, 0.16);
                    display: flex; align-items: center; justify-content: center; color: #ffffff;
                    cursor: pointer; padding: 0; transition: all 0.16s ease;
                }
                .pi-page-check.checked { background: linear-gradient(135deg, #a78bfa 0%, #8b5cf6 100%); border-color: transparent; box-shadow: 0 3px 8px rgba(139, 92, 246, 0.38); }

                .pi-thumb-box {
                    flex: 1; display: flex; align-items: center; justify-content: center;
                    background: #f8fafc; padding: 0.2rem; aspect-ratio: 1 / 1.16;
                    position: relative; overflow: hidden; cursor: pointer;
                }
                .pi-thumb-box img { max-width: 100%; max-height: 100%; box-shadow: 0 3px 10px rgba(15, 23, 42, 0.08); display: block; }
                .pi-glass-blur {
                    position: absolute; inset: 0; z-index: 8; pointer-events: none;
                    background: rgba(255, 255, 255, 0.48); backdrop-filter: blur(4px) saturate(115%);
                    -webkit-backdrop-filter: blur(4px) saturate(115%);
                    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.55); transition: opacity 0.18s ease;
                }

                .pi-card-footer {
                    padding: 0.3rem 0.42rem; background: #ffffff; border-top: 1px solid rgba(15, 23, 42, 0.06);
                    display: flex; align-items: center; justify-content: space-between; gap: 0.25rem;
                }
                .pi-page-num { color: #475569; font-weight: 600; font-size: 0.66rem; white-space: nowrap; }
                .pi-save-icon-btn {
                    width: 24px; height: 24px; padding: 0; border-radius: 7px;
                    border: 1px solid rgba(139, 92, 246, 0.18); background: rgba(245, 243, 255, 0.94); color: #8b5cf6;
                    display: inline-flex; align-items: center; justify-content: center; cursor: pointer; transition: all 0.16s ease;
                }
                .pi-save-icon-btn:hover { background: linear-gradient(135deg, #a78bfa 0%, #8b5cf6 100%); color: #ffffff; border-color: transparent; }

                /* Export Panel & Responsive 2-Column Layout */
                .pdf2img-layout-grid { display: grid; grid-template-columns: 1fr; gap: 1.2rem; align-items: start; max-width: 100%; overflow: hidden; }
                .pdf2img-main { max-width: 100%; overflow: hidden; min-width: 0; }
                .pdf2img-sidebar { min-width: 0; width: 100%; }
                @media (min-width: 960px) {
                    .pdf2img-layout-grid.has-files { grid-template-columns: minmax(0, 1fr) 295px; }
                }

                .pi-summary-card {
                    background: linear-gradient(180deg, #ffffff 0%, rgb(249, 247, 255) 100%);
                    border: 1px solid rgba(139, 92, 246, 0.16); border-radius: 20px; padding: 1.1rem;
                    box-shadow: var(--pi-depth-card); position: sticky; top: 3.4rem; width: 100%; box-sizing: border-box;
                }
                .pi-summary-head { display: flex; align-items: baseline; justify-content: space-between; gap: 0.5rem; margin-bottom: 0.8rem; }
                .pi-summary-title { font-size: 0.92rem; font-weight: 550; margin: 0; color: #0f172a; }
                .pi-summary-count { font-size: 0.7rem; font-weight: 500; color: #64748b; }

                .pi-field-group { margin-bottom: 0.88rem; }
                .pi-field-label { display: block; font-size: 0.7rem; font-weight: 500; color: #475569; margin-bottom: 0.35rem; }

                .pi-seg-tabs {
                    display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.35rem; padding: 0.3rem;
                    border-radius: 14px; background: linear-gradient(135deg, rgb(245, 240, 255) 0%, rgb(235, 224, 254) 100%);
                    box-shadow: var(--pi-depth-inset-sm); margin-bottom: 0.45rem;
                }
                .pi-seg-tab {
                    border: none; border-radius: 10px; padding: 0.46rem 0.5rem; background: transparent; color: #475569;
                    font-size: 0.73rem; font-weight: 550; cursor: pointer; transition: all 0.18s ease;
                }
                .pi-seg-tab.active {
                    background: #ffffff; color: #8b5cf6;
                    box-shadow: 0 4px 10px -4px rgba(139, 92, 246, 0.25), inset 0 1px 0 #ffffff;
                }
                .pi-mode-hint { margin: 0; font-size: 0.69rem; font-weight: 450; color: #64748b; line-height: 1.38; }

                .pi-scale-row { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.35rem; }
                .pi-scale-pill {
                    background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.1); border-radius: 11px;
                    padding: 0.42rem 0.3rem; font-size: 0.7rem; font-weight: 500; color: #475569; cursor: pointer;
                    transition: all 0.16s ease;
                }
                .pi-scale-pill:hover { border-color: rgba(139, 92, 246, 0.32); color: #8b5cf6; }
                .pi-scale-pill.active {
                    background: linear-gradient(135deg, #a78bfa 0%, #8b5cf6 100%); color: #ffffff; border-color: transparent; font-weight: 550;
                }

                .pi-filename-row { display: flex; align-items: center; gap: 0.4rem; }
                .pi-filename-input {
                    flex: 1; min-width: 0; padding: 0.5rem 0.68rem; font-size: 0.78rem; font-weight: 500;
                    border: 1px solid rgba(15, 23, 42, 0.12); border-radius: 11px; outline: none; color: #0f172a;
                    background: #ffffff; box-sizing: border-box; transition: border-color 0.16s ease, box-shadow 0.16s ease;
                }
                .pi-filename-input:focus { border-color: #8b5cf6; box-shadow: 0 0 0 3px rgba(139, 92, 246, 0.12); }
                .pi-ext-badge {
                    font-size: 0.68rem; font-weight: 550; color: #8b5cf6; background: rgba(139, 92, 246, 0.1);
                    padding: 0.4rem 0.55rem; border-radius: 10px; flex-shrink: 0;
                }

                .pi-export-actions { display: flex; flex-direction: column; gap: 0.48rem; margin-top: 0.9rem; }
                .pi-export-btn {
                    width: 100%; border: none; padding: 0.74rem 1rem; font-weight: 550;
                    display: flex; align-items: center; justify-content: center; gap: 7px;
                    cursor: pointer; transition: all 0.2s ease; font-size: 0.82rem; border-radius: 999px; color: #ffffff;
                    background: linear-gradient(135deg, #a78bfa 0%, #8b5cf6 100%);
                    box-shadow: 0 8px 18px -6px rgba(139, 92, 246, 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.32);
                }
                .pi-export-btn:hover:not(:disabled) {
                    transform: translateY(-1px);
                    box-shadow: 0 10px 22px -6px rgba(139, 92, 246, 0.44), inset 0 1px 0 rgba(255, 255, 255, 0.32);
                }
                .pi-export-btn:disabled { opacity: 0.45; cursor: not-allowed; background: #cbd5e1 !important; box-shadow: none !important; color: #64748b !important; }
                .pi-export-btn.is-processing { opacity: 0.96 !important; background: linear-gradient(135deg, #a78bfa 0%, #8b5cf6 100%) !important; color: #ffffff !important; position: relative; overflow: hidden; cursor: wait; }
                .pi-export-btn.is-processing::after {
                    content: ''; position: absolute; inset: 0;
                    background: linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.36) 50%, transparent 100%);
                    transform: translateX(-100%); animation: piProgressFlow 1.1s ease-in-out infinite;
                }
                .pi-zip-all-btn {
                    width: 100%; padding: 0.6rem 0.9rem; font-size: 0.75rem; font-weight: 550; border-radius: 999px;
                    border: 1px solid rgba(15, 23, 42, 0.1); background: #ffffff; color: #475569; cursor: pointer;
                    transition: border-color 0.16s ease, color 0.16s ease;
                }
                .pi-zip-all-btn:hover:not(:disabled) { border-color: rgba(139, 92, 246, 0.32); color: #0f172a; }
                .pi-zip-all-btn:disabled { opacity: 0.45; cursor: not-allowed; }
                .pi-select-hint { margin: 0.2rem 0 0; font-size: 0.69rem; font-weight: 500; color: #8b5cf6; text-align: center; }

                /* Post-Download Completion & Other Tools */
                .pi-complete-wrap { width: 100%; max-width: 720px; margin: 0.75rem auto 0; display: flex; flex-direction: column; gap: 1.5rem; animation: piPageEnter 0.28s cubic-bezier(0.22, 1, 0.36, 1); }
                .pi-complete-card {
                    background: linear-gradient(180deg, #ffffff 0%, rgb(249, 247, 255) 100%);
                    border: 1px solid rgba(139, 92, 246, 0.16); border-radius: 22px; padding: 1.35rem;
                    box-shadow: var(--pi-depth-card); display: flex; flex-direction: column; gap: 1rem;
                }
                .pi-complete-top { display: flex; flex-direction: column; align-items: flex-start; gap: 0.45rem; }
                .pi-complete-badge {
                    display: inline-flex; align-items: center; gap: 0.35rem; padding: 0.28rem 0.72rem; border-radius: 999px;
                    background: #ecfdf5; border: 1px solid rgba(16, 185, 129, 0.22); color: #059669; font-size: 0.72rem; font-weight: 550;
                }
                .pi-complete-heading { margin: 0; font-size: 1.12rem; font-weight: 600; color: #0f172a; letter-spacing: -0.015em; }
                .pi-final-file-well {
                    background: linear-gradient(135deg, rgb(245, 240, 255) 0%, rgb(235, 224, 254) 52%, rgb(242, 236, 255) 100%);
                    border: 1px solid rgba(139, 92, 246, 0.16); border-radius: 16px; padding: 0.85rem; box-shadow: var(--pi-depth-inset-lg);
                }
                .pi-final-file-row {
                    background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.08); border-radius: 0; padding: 0.7rem 0.85rem;
                    display: flex; align-items: center; gap: 0.85rem; box-shadow: 0 6px 14px -8px rgba(15, 23, 42, 0.12);
                }
                .pi-final-thumb {
                    width: 44px; height: 58px; border: 1px solid rgba(15, 23, 42, 0.1); border-radius: 0; background: #f8fafc;
                    display: flex; align-items: center; justify-content: center; overflow: hidden; flex-shrink: 0;
                }
                .pi-final-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
                .pi-final-meta-col { min-width: 0; flex: 1; }
                .pi-final-filename { margin: 0 0 0.22rem; font-size: 0.92rem; font-weight: 600; color: #0f172a; word-break: break-word; }
                .pi-final-specs { margin: 0; font-size: 0.74rem; font-weight: 450; color: #64748b; }
                .pi-complete-actions { display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap; }
                .pi-download-again-btn { flex: 1; min-width: 170px; }
                .pi-secondary-pill-btn {
                    display: inline-flex; align-items: center; justify-content: center; gap: 0.32rem; padding: 0.72rem 1.05rem;
                    border-radius: 999px; border: 1px solid rgba(15, 23, 42, 0.12); background: #ffffff; color: #334155;
                    font-size: 0.8rem; font-weight: 550; cursor: pointer; transition: all 0.18s ease;
                }
                .pi-secondary-pill-btn:hover { border-color: rgba(139, 92, 246, 0.35); color: #8b5cf6; }

                .pi-other-tools-section { display: flex; flex-direction: column; gap: 0.72rem; }
                .pi-other-tools-header { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
                .pi-other-tools-header h3 { margin: 0; font-size: 0.9rem; font-weight: 550; color: #0f172a; }
                .pi-all-tools-link { display: inline-flex; align-items: center; gap: 0.28rem; border: none; background: transparent; color: #8b5cf6; font-size: 0.76rem; font-weight: 550; cursor: pointer; padding: 0.2rem 0.1rem; }
                .pi-other-tools-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(195px, 1fr)); gap: 0.65rem; }
                .pi-other-tool-card {
                    display: flex; align-items: center; gap: 0.65rem; padding: 0.72rem 0.85rem; background: #ffffff;
                    border: 1px solid rgba(15, 23, 42, 0.08); border-radius: 16px;
                    box-shadow: 0 6px 16px -10px rgba(15, 23, 42, 0.12), inset 0 1px 0 #ffffff; cursor: pointer; text-align: left;
                    transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
                }
                .pi-other-tool-card:hover { transform: translateY(-2px); border-color: rgba(139, 92, 246, 0.3); box-shadow: 0 10px 22px -10px rgba(139, 92, 246, 0.22); }
                .pi-other-tool-icon { width: 34px; height: 34px; border-radius: 10px; background: rgba(139, 92, 246, 0.1); color: #8b5cf6; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
                .pi-other-tool-text { display: flex; flex-direction: column; min-width: 0; flex: 1; }
                .pi-other-tool-text strong { font-size: 0.78rem; font-weight: 550; color: #0f172a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .pi-other-tool-text span { font-size: 0.67rem; font-weight: 450; color: #64748b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .pi-other-tool-arrow { color: #94a3b8; flex-shrink: 0; }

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
                    .pdf-to-img-container { padding-top: 0 !important; padding-bottom: 5.5rem !important; }
                    .pi-header { margin: 0 -0.75rem 0.85rem; padding: calc(env(safe-area-inset-top, 0px) + 0.65rem) 0.75rem 0.65rem; }
                    .pi-title { font-size: 0.94rem; }
                    .pi-dropzone { height: 148px; }
                    .pi-cap-item { padding: 0.38rem 0.42rem; gap: 0.3rem; }
                    .pi-cap-text h3 { font-size: 0.66rem; }
                    .pi-files-well { padding: 0.55rem; border-radius: 16px; }
                    .pi-preview-section { margin-top: 0.95rem; }
                    .pi-preview-well { padding: 0.65rem; border-radius: 16px; }
                    .pi-page-card { flex: 0 0 120px; width: 120px; border-radius: 0; }
                    .pi-summary-card { position: static; margin-top: 0.25rem; padding: 1rem; }
                    .pi-complete-card { padding: 1rem; border-radius: 18px; }
                    .pi-other-tools-grid { grid-template-columns: 1fr; }
                }
            `}</style>
        </main>
    );
};

export default PdfToImg;
