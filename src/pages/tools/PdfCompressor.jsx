import SEO from '../../components/SEO';
import { buildToolStructuredData } from '../../utils/seoSchemas';
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
    ChevronLeft, ChevronRight, FileText, Download, RefreshCw,
    AlertCircle, Check, X, Maximize2, Sparkles, Scale, Plus,
    ArrowRight, Eye, Droplets, Lock, Unlock, RotateCw
} from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import * as pdfjsLib from 'pdfjs-dist';
import { configurePdfWorker } from '../../utils/pdfWorker';
import { PDFDocument } from 'pdf-lib';
import {
    isPdfFile,
    computeThumbnailScale,
    formatBytesCompact,
    canvasToThumbnailUrl,
    buildSmartSizePresets
} from '../../utils/pdfMergeHelpers';
import { consumeHandoffFiles, getChainTargets, setHandoffFiles } from '../../services/toolHandoffStore';

configurePdfWorker(pdfjsLib);

const TOOL_CARD_META = {
    'pdf-viewer': { icon: Eye, desc: 'Read & annotate' },
    'pdf-watermark': { icon: Droplets, desc: 'Add text or stamp' },
    'pdf-protect': { icon: Lock, desc: 'Set password lock' },
    'pdf-unlock': { icon: Unlock, desc: 'Remove security' }
};

const canvasToJpgBlob = (canvas, quality) => new Promise((resolve, reject) => {
    if (typeof canvas.toBlob === 'function') {
        canvas.toBlob((blob) => {
            if (blob) resolve(blob);
            else reject(new Error('Could not encode JPEG blob.'));
        }, 'image/jpeg', quality);
    } else {
        try {
            const dataUrl = canvas.toDataURL('image/jpeg', quality);
            const raw = atob(dataUrl.split(',')[1]);
            const bytes = new Uint8Array(raw.length);
            for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
            resolve(new Blob([bytes], { type: 'image/jpeg' }));
        } catch (err) {
            reject(err);
        }
    }
});

const PdfCompressor = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const [file, setFile] = useState(null);
    const [originalSize, setOriginalSize] = useState(0);
    const [pageCount, setPageCount] = useState(0);
    const [thumbnails, setThumbnails] = useState([]);
    const [optimizedThumbnails, setOptimizedThumbnails] = useState([]);

    const [targetSize, setTargetSize] = useState('');
    const [sizeUnit, setSizeUnit] = useState('KB');
    const [previewTab, setPreviewTab] = useState('original'); // 'original' | 'optimized'

    // Optimized output metadata
    const [optimizedUrl, setOptimizedUrl] = useState('');
    const [optimizedSize, setOptimizedSize] = useState(0);
    const [optimizedQuality, setOptimizedQuality] = useState(null);
    const [optimizedScale, setOptimizedScale] = useState(null);

    const [outputName, setOutputName] = useState('compressed_document');
    const [loading, setLoading] = useState(false);
    const [processing, setProcessing] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [loadingStatus, setLoadingStatus] = useState('');
    const [isDraggingOver, setIsDraggingOver] = useState(false);

    const [completeResult, setCompleteResult] = useState(null);
    const [handoffBusyId, setHandoffBusyId] = useState(null);
    const [fullscreenPage, setFullscreenPage] = useState(null);
    const [highResPreviewUrl, setHighResPreviewUrl] = useState(null);
    const [success, setSuccess] = useState(null);
    const [error, setError] = useState(null);

    const fileInputRef = useRef(null);
    const pdfDocRef = useRef(null);
    const sourceCanvasesRef = useRef([]);
    const optimizedBlobRef = useRef(null);
    const loadSessionRef = useRef(0);
    const origThumbUrlsRef = useRef([]);
    const optThumbUrlsRef = useRef([]);
    const optimizedUrlRef = useRef('');
    const touchStartRef = useRef(null);

    const revokeList = (listRef) => {
        if (typeof URL?.revokeObjectURL === 'function') {
            for (const url of listRef.current) {
                URL.revokeObjectURL(url);
            }
        }
        listRef.current = [];
    };

    const revokeOptimizedPdfUrl = () => {
        if (optimizedUrlRef.current && typeof URL?.revokeObjectURL === 'function') {
            URL.revokeObjectURL(optimizedUrlRef.current);
            optimizedUrlRef.current = '';
        }
    };

    useEffect(() => {
        return () => {
            loadSessionRef.current += 1;
            revokeList(origThumbUrlsRef);
            revokeList(optThumbUrlsRef);
            revokeOptimizedPdfUrl();
            pdfDocRef.current?.destroy?.();
            pdfDocRef.current = null;
        };
    }, []);

    // Lock body scroll & keyboard navigation when fullscreen preview is open
    useEffect(() => {
        if (!fullscreenPage) {
            document.body.style.overflow = '';
            setHighResPreviewUrl(null);
            return undefined;
        }
        document.body.style.overflow = 'hidden';

        const total = fullscreenPage.source === 'optimized'
            ? optimizedThumbnails.length
            : thumbnails.length;

        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                setFullscreenPage(null);
            } else if (e.key === 'ArrowLeft') {
                setFullscreenPage((prev) => (prev && prev.index > 0 ? { ...prev, index: prev.index - 1 } : prev));
            } else if (e.key === 'ArrowRight') {
                setFullscreenPage((prev) => (prev && prev.index < total - 1 ? { ...prev, index: prev.index + 1 } : prev));
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => {
            document.body.style.overflow = '';
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [fullscreenPage, thumbnails.length, optimizedThumbnails.length]);

    // Render crisp higher-res original page when inspecting fullscreen
    useEffect(() => {
        if (!fullscreenPage || fullscreenPage.source !== 'original' || !pdfDocRef.current) {
            setHighResPreviewUrl(null);
            return undefined;
        }
        let cancelled = false;
        let hiUrl = '';
        setHighResPreviewUrl(null);

        pdfDocRef.current.getPage(fullscreenPage.index + 1).then(async (page) => {
            const viewport = page.getViewport({ scale: 1.7 });
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(viewport.width));
            canvas.height = Math.max(1, Math.round(viewport.height));
            const ctx = canvas.getContext('2d', { alpha: false });
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            await page.render({ canvasContext: ctx, viewport }).promise;
            page.cleanup?.();
            const blob = await canvasToJpgBlob(canvas, 0.9);
            if (cancelled) return;
            hiUrl = URL.createObjectURL(blob);
            setHighResPreviewUrl(hiUrl);
        }).catch(() => {});

        return () => {
            cancelled = true;
            if (hiUrl && typeof URL?.revokeObjectURL === 'function') {
                URL.revokeObjectURL(hiUrl);
            }
        };
    }, [fullscreenPage]);

    const processSelectedFile = async (selectedFile) => {
        if (!isPdfFile(selectedFile)) {
            setError('Please upload a valid PDF document.');
            setTimeout(() => setError(null), 3000);
            return;
        }

        const currentSession = ++loadSessionRef.current;
        revokeList(origThumbUrlsRef);
        revokeList(optThumbUrlsRef);
        revokeOptimizedPdfUrl();
        pdfDocRef.current?.destroy?.();
        pdfDocRef.current = null;

        setError(null);
        setSuccess(null);
        setCompleteResult(null);
        setFullscreenPage(null);
        setLoading(true);
        setProcessing(false);
        setUploadProgress(6);
        setLoadingStatus(`Reading ${selectedFile.name}...`);

        optimizedBlobRef.current = null;
        setOptimizedUrl('');
        setOptimizedSize(0);
        setOptimizedThumbnails([]);
        setOptimizedQuality(null);
        setOptimizedScale(null);
        setPreviewTab('original');
        setTargetSize('');
        setSizeUnit(selectedFile.size >= 2 * 1024 * 1024 ? 'MB' : 'KB');

        setFile(selectedFile);
        setOriginalSize(selectedFile.size);
        setThumbnails([]);
        setPageCount(0);
        sourceCanvasesRef.current = [];

        const rawName = selectedFile.name.replace(/\.pdf$/i, '') || 'compressed_document';
        setOutputName(`${rawName}_compressed`);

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
            setPageCount(pdf.numPages);
            setUploadProgress(12);

            const batch = [];
            for (let i = 1; i <= pdf.numPages; i++) {
                if (loadSessionRef.current !== currentSession) return;

                const page = await pdf.getPage(i);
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
                if (isObjectUrl && url) origThumbUrlsRef.current.push(url);

                batch.push(url);
                if (batch.length >= 4 || i === pdf.numPages || i <= 2) {
                    const chunk = batch.splice(0, batch.length);
                    setThumbnails((prev) => [...prev, ...chunk]);
                }

                setLoadingStatus(`Rendering page ${i} of ${pdf.numPages}...`);
                setUploadProgress(Math.round(12 + (i / pdf.numPages) * 88));

                if (i % 4 === 0) {
                    await new Promise((r) => setTimeout(r, 0));
                }
            }
        } catch (err) {
            if (loadSessionRef.current === currentSession) {
                console.error('PDF parsing failed:', err);
                setError('Failed to open or load PDF document.');
                setFile(null);
            }
        } finally {
            if (loadSessionRef.current === currentSession) {
                setLoading(false);
                setLoadingStatus('');
            }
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
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [location.search, navigate]);

    const handleFileSelect = (e) => {
        const selectedFile = e.target.files?.[0];
        if (selectedFile) processSelectedFile(selectedFile);
        e.target.value = '';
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

    // Cache compact compressed master blobs per page (1 reusable canvas at a time)
    // to eliminate multi-canvas GPU/RAM OOM on large 60-150+ page PDFs.
    const ensureSourceCanvases = async (pdfjsDoc) => {
        if (sourceCanvasesRef.current.length === pdfjsDoc.numPages) {
            return sourceCanvasesRef.current;
        }
        const total = pdfjsDoc.numPages;
        const maxSidePx = total > 80 ? 1150 : (total > 35 ? 1400 : 1800);
        const workCanvas = document.createElement('canvas');
        const workCtx = workCanvas.getContext('2d', { alpha: false });
        const rendered = [];

        try {
            for (let i = 1; i <= total; i++) {
                setLoadingStatus(`Preparing page ${i} of ${total}...`);
                const page = await pdfjsDoc.getPage(i);
                const originalViewport = page.getViewport({ scale: 1.0 });
                const maxDim = Math.max(originalViewport.width, originalViewport.height);
                const baseScale = Math.min(1.6, maxSidePx / Math.max(1, maxDim));
                const viewport = page.getViewport({ scale: baseScale });

                const w = Math.max(1, Math.round(viewport.width));
                const h = Math.max(1, Math.round(viewport.height));
                workCanvas.width = w;
                workCanvas.height = h;
                workCtx.fillStyle = '#ffffff';
                workCtx.fillRect(0, 0, w, h);

                await page.render({ canvasContext: workCtx, viewport }).promise;
                page.cleanup?.();

                const masterBlob = await canvasToJpgBlob(workCanvas, 0.94);
                rendered.push({
                    masterBlob,
                    width: w,
                    height: h,
                    ptWidth: originalViewport.width,
                    ptHeight: originalViewport.height
                });
                setUploadProgress(Math.max(8, Math.round((i / total) * 28)));
            }
        } finally {
            workCanvas.width = 0;
            workCanvas.height = 0;
        }
        sourceCanvasesRef.current = rendered;
        return rendered;
    };

    const drawSourcePageToScratch = async (srcPage, scratchCtx, targetW, targetH) => {
        if (typeof createImageBitmap === 'function' && srcPage.masterBlob) {
            const bitmap = await createImageBitmap(srcPage.masterBlob);
            try {
                scratchCtx.drawImage(bitmap, 0, 0, targetW, targetH);
            } finally {
                bitmap.close?.();
            }
            return;
        }
        if (srcPage.canvas) {
            scratchCtx.drawImage(srcPage.canvas, 0, 0, targetW, targetH);
        }
    };

    const buildPdfFromCanvases = async (sourcePages, scale, quality, withPreviews = false) => {
        const outPdfDoc = await PDFDocument.create();
        const pagePreviews = [];
        const scratch = document.createElement('canvas');
        const scratchCtx = scratch.getContext('2d', { alpha: false });

        try {
            for (let i = 0; i < sourcePages.length; i++) {
                const srcPage = sourcePages[i];
                const targetW = Math.max(120, Math.round(srcPage.width * scale));
                const targetH = Math.max(120, Math.round(srcPage.height * scale));

                scratch.width = targetW;
                scratch.height = targetH;
                scratchCtx.fillStyle = '#ffffff';
                scratchCtx.fillRect(0, 0, targetW, targetH);
                scratchCtx.imageSmoothingEnabled = true;
                scratchCtx.imageSmoothingQuality = 'high';
                await drawSourcePageToScratch(srcPage, scratchCtx, targetW, targetH);

                const blob = await canvasToJpgBlob(scratch, quality);
                if (withPreviews) {
                    pagePreviews.push(blob);
                }

                const imageBytes = await blob.arrayBuffer();
                const embeddedImage = await outPdfDoc.embedJpg(imageBytes);
                const outPage = outPdfDoc.addPage([srcPage.ptWidth, srcPage.ptHeight]);

                outPage.drawImage(embeddedImage, {
                    x: 0,
                    y: 0,
                    width: srcPage.ptWidth,
                    height: srcPage.ptHeight
                });
            }
        } finally {
            scratch.width = 0;
            scratch.height = 0;
        }

        const pdfBytes = await outPdfDoc.save();
        return {
            blob: new Blob([pdfBytes], { type: 'application/pdf' }),
            previewBlobs: pagePreviews,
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
            setError('Enter a valid target file size.');
            setTimeout(() => setError(null), 3000);
            return;
        }

        setProcessing(true);
        setUploadProgress(5);
        setLoadingStatus('Analyzing PDF...');
        setError(null);
        setCompleteResult(null);

        try {
            const pdfjsDoc = pdfDocRef.current || await (async () => {
                const arrayBuffer = await file.arrayBuffer();
                const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) }).promise;
                pdfDocRef.current = pdf;
                return pdf;
            })();

            const targetBytes = Math.round(numericTarget * (sizeUnit === 'KB' ? 1024 : 1024 * 1024));

            if (targetBytes >= originalSize) {
                setLoadingStatus('Already within target size');
                setUploadProgress(100);
                revokeList(optThumbUrlsRef);
                revokeOptimizedPdfUrl();

                const nextPdfUrl = URL.createObjectURL(file);
                optimizedUrlRef.current = nextPdfUrl;
                optimizedBlobRef.current = file;
                setOptimizedUrl(nextPdfUrl);
                setOptimizedSize(file.size);
                setOptimizedScale(1.0);
                setOptimizedQuality(1.0);
                setOptimizedThumbnails(thumbnails);
                setPreviewTab('optimized');
                return;
            }

            const sourcePages = await ensureSourceCanvases(pdfjsDoc);
            const targetLabel = `${numericTarget} ${sizeUnit}`;

            setLoadingStatus(`Fitting to ${targetLabel} · Pass 1...`);
            setUploadProgress(35);
            await new Promise((r) => setTimeout(r, 0));

            const maxParams = mapParamToScaleQuality(1.0);
            const probeMax = await buildPdfFromCanvases(sourcePages, maxParams.scale, maxParams.quality, false);
            let bestUnder = probeMax.blob.size <= targetBytes ? { scale: maxParams.scale, quality: maxParams.quality, size: probeMax.blob.size } : null;
            let smallestOverall = { scale: maxParams.scale, quality: maxParams.quality, size: probeMax.blob.size };

            if (bestUnder && bestUnder.size < targetBytes * 0.85) {
                setLoadingStatus(`Refining clarity near ${targetLabel}...`);
                setUploadProgress(68);
                await new Promise((r) => setTimeout(r, 0));
                const ultraCrisp = await buildPdfFromCanvases(sourcePages, 1.25, 0.96, false);
                if (ultraCrisp.blob.size <= targetBytes && ultraCrisp.blob.size > bestUnder.size) {
                    bestUnder = { scale: 1.25, quality: 0.96, size: ultraCrisp.blob.size, cached: ultraCrisp };
                }
            } else if (!bestUnder) {
                let lo = 0.0;
                let hi = 1.0;
                const maxIterations = 7;

                for (let iter = 1; iter <= maxIterations; iter++) {
                    const mid = (lo + hi) / 2;
                    const { scale, quality } = mapParamToScaleQuality(mid);

                    setLoadingStatus(`Fitting ${targetLabel} · Pass ${iter}/${maxIterations} (${formatBytesCompact(smallestOverall.size)})`);
                    setUploadProgress(35 + Math.round((iter / maxIterations) * 56));
                    await new Promise((r) => setTimeout(r, 0));

                    const candidate = await buildPdfFromCanvases(sourcePages, scale, quality, false);
                    if (candidate.blob.size < smallestOverall.size) {
                        smallestOverall = { scale, quality, size: candidate.blob.size, cached: candidate };
                    }

                    if (candidate.blob.size <= targetBytes) {
                        if (!bestUnder || candidate.blob.size > bestUnder.size) {
                            bestUnder = { scale, quality, size: candidate.blob.size, cached: candidate };
                        }
                        lo = mid;
                        if (candidate.blob.size >= targetBytes * 0.96) {
                            break;
                        }
                    } else {
                        hi = mid;
                    }
                }

                if (!bestUnder) {
                    setLoadingStatus(`Applying maximum reduction for ${targetLabel}...`);
                    setUploadProgress(94);
                    await new Promise((r) => setTimeout(r, 0));
                    const ultraLow = await buildPdfFromCanvases(sourcePages, 0.16, 0.06, false);
                    if (ultraLow.blob.size < smallestOverall.size) {
                        smallestOverall = { scale: 0.16, quality: 0.06, size: ultraLow.blob.size, cached: ultraLow };
                    }
                    if (ultraLow.blob.size <= targetBytes) {
                        bestUnder = { scale: 0.16, quality: 0.06, size: ultraLow.blob.size, cached: ultraLow };
                    }
                }
            }

            const winner = bestUnder || smallestOverall;
            setLoadingStatus('Generating preview sheets...');
            setUploadProgress(96);

            // Render final winning pass with preview thumbnails for UI inspection
            const chosen = await buildPdfFromCanvases(sourcePages, winner.scale, winner.quality, true);
            const useOriginal = chosen.blob.size > originalSize;
            const finalBlob = useOriginal ? file : chosen.blob;

            revokeList(optThumbUrlsRef);
            revokeOptimizedPdfUrl();

            let nextThumbUrls = thumbnails;
            if (!useOriginal && chosen.previewBlobs.length > 0) {
                nextThumbUrls = chosen.previewBlobs.map((b) => {
                    const u = URL.createObjectURL(b);
                    optThumbUrlsRef.current.push(u);
                    return u;
                });
            }

            const nextPdfUrl = URL.createObjectURL(finalBlob);
            optimizedUrlRef.current = nextPdfUrl;
            optimizedBlobRef.current = finalBlob;

            setOptimizedUrl(nextPdfUrl);
            setOptimizedSize(finalBlob.size);
            setOptimizedScale(useOriginal ? 1.0 : chosen.scale);
            setOptimizedQuality(useOriginal ? 1.0 : chosen.quality);
            setOptimizedThumbnails(nextThumbUrls);
            setPreviewTab('optimized');
            setUploadProgress(100);
            setSuccess(`Optimized to ${formatBytesCompact(finalBlob.size)}.`);
            setTimeout(() => setSuccess(null), 2400);
        } catch (err) {
            console.error('PDF compression failure:', err);
            setError('An error occurred during PDF optimization.');
        } finally {
            setProcessing(false);
            setLoadingStatus('');
        }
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
        const blobToDownload = optimizedBlobRef.current;
        if (!blobToDownload && !optimizedUrl) return;

        const safeBase = (outputName || 'compressed_document').trim().replace(/\.pdf$/i, '') || 'compressed_document';
        const finalName = `${safeBase}.pdf`;
        const url = optimizedUrlRef.current || optimizedUrl;

        triggerBlobDownload(url, finalName);
        setCompleteResult({
            fileName: finalName,
            sizeBytes: optimizedSize || blobToDownload?.size || 0,
            pageCount,
            blob: blobToDownload,
            previewThumb: optimizedThumbnails[0] || thumbnails[0] || null
        });
        setSuccess('Optimized PDF downloaded!');
        setTimeout(() => setSuccess(null), 2600);
    };

    const handleDownloadAgain = () => {
        if (!completeResult || !optimizedUrlRef.current) return;
        triggerBlobDownload(optimizedUrlRef.current, completeResult.fileName);
    };

    const chainTools = useMemo(() => getChainTargets('pdf-compressor', 1), []);

    const handleSendToTool = async (tool) => {
        if (!completeResult?.blob || handoffBusyId) return;
        setHandoffBusyId(tool.id);
        try {
            const outFile = new File([completeResult.blob], completeResult.fileName, {
                type: 'application/pdf',
                lastModified: Date.now()
            });
            setHandoffFiles([outFile], 'pdf-compressor');
            navigate(`${tool.route}?handoff=1`);
        } catch (err) {
            setError(err.message || 'Could not pass PDF to the selected tool.');
        } finally {
            setHandoffBusyId(null);
        }
    };

    const reset = () => {
        loadSessionRef.current += 1;
        revokeList(origThumbUrlsRef);
        revokeList(optThumbUrlsRef);
        revokeOptimizedPdfUrl();
        pdfDocRef.current?.destroy?.();
        pdfDocRef.current = null;
        optimizedBlobRef.current = null;
        sourceCanvasesRef.current = [];
        setFile(null);
        setCompleteResult(null);
        setOriginalSize(0);
        setPageCount(0);
        setThumbnails([]);
        setOptimizedThumbnails([]);
        setOptimizedUrl('');
        setOptimizedSize(0);
        setOptimizedQuality(null);
        setOptimizedScale(null);
        setTargetSize('');
        setPreviewTab('original');
        setFullscreenPage(null);
        setError(null);
        setSuccess(null);
        setUploadProgress(0);
        setLoading(false);
        setProcessing(false);
    };

    const savedPercent = (() => {
        if (!originalSize || !optimizedSize || optimizedSize >= originalSize) return 0;
        return Math.round(((originalSize - optimizedSize) / originalSize) * 100);
    })();

    const smartPresets = useMemo(() => buildSmartSizePresets(originalSize), [originalSize]);
    const balancedPreset = smartPresets[Math.min(1, Math.max(0, smartPresets.length - 1))];
    const suggestedPlaceholder = (() => {
        if (!originalSize) return 'e.g. 300';
        if (balancedPreset) {
            if (balancedPreset.unit === sizeUnit) return `e.g. ${balancedPreset.val}`;
            if (balancedPreset.unit === 'KB' && sizeUnit === 'MB') {
                return `e.g. ${Math.max(0.01, (Number(balancedPreset.val) / 1024).toFixed(2))}`;
            }
            if (balancedPreset.unit === 'MB' && sizeUnit === 'KB') {
                return `e.g. ${Math.round(Number(balancedPreset.val) * 1024)}`;
            }
        }
        const halfKb = Math.max(1, Math.round((originalSize / 1024) * 0.5));
        return sizeUnit === 'KB'
            ? `e.g. ${halfKb}`
            : `e.g. ${Math.max(0.01, (halfKb / 1024).toFixed(2))}`;
    })();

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
                setFullscreenPage((prev) => ({ ...prev, index: prev.index + 1 }));
            } else if (dx > 0 && fullscreenPage.index > 0) {
                setFullscreenPage((prev) => ({ ...prev, index: prev.index - 1 }));
            }
        }
    };

    const activeThumbs = previewTab === 'optimized' && optimizedThumbnails.length > 0 ? optimizedThumbnails : thumbnails;
    const activeSource = previewTab === 'optimized' && optimizedThumbnails.length > 0 ? 'optimized' : 'original';

    return (
        <main className="container pop-in pdf-compressor-container">
            <SEO
                title="PDF Size Optimizer - Compress PDF in KB/MB Free"
                description="Compress PDF files to a specific target size in KB or MB. Smart client-side rescaling and resource optimization on Noteground."
                canonicalPath="/workspace/pdf-compressor"
                structuredData={buildToolStructuredData({
                    name: 'PDF Size Optimizer - Compress PDF in KB/MB Free',
                    description: 'Compress PDF files to a specific target size in KB or MB. Smart client-side rescaling and resource optimization on Noteground.',
                    path: '/workspace/pdf-compressor'
                })}
            />

            <header className="pc-header">
                <div className="pc-header-left">
                    <button
                        type="button"
                        onClick={() => (completeResult ? setCompleteResult(null) : navigate('/workspace'))}
                        className="pc-bare-back-btn"
                        aria-label={completeResult ? 'Back to Optimizer' : 'Back to Workspace'}
                        title="Back"
                    >
                        <ChevronLeft size={20} strokeWidth={2.1} />
                    </button>
                    <div className="pc-header-brand">
                        <FileText size={17} strokeWidth={2} className="pc-brand-icon" />
                        <h1 className="pc-title">PDF Size Optimizer</h1>
                    </div>
                </div>

                {file && (
                    <button
                        type="button"
                        onClick={reset}
                        className="pc-bare-clear-btn"
                        title="Clear PDF"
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
                accept="application/pdf"
                style={{ display: 'none' }}
            />

            {completeResult ? (
                <section className="pc-complete-wrap" aria-label="Compressed PDF Ready">
                    <div className="pc-complete-card">
                        <div className="pc-complete-top">
                            <span className="pc-complete-badge">
                                <Check size={13} strokeWidth={2.5} />
                                <span>Download Complete</span>
                            </span>
                            <h2 className="pc-complete-heading">Your compressed PDF is ready</h2>
                        </div>

                        <div className="pc-final-file-well">
                            <div className="pc-final-file-row">
                                <div className="pc-final-thumb">
                                    {completeResult.previewThumb ? (
                                        <img src={completeResult.previewThumb} alt={`${completeResult.fileName} cover`} />
                                    ) : (
                                        <FileText size={20} color="#ef4444" />
                                    )}
                                </div>
                                <div className="pc-final-meta-col">
                                    <p className="pc-final-filename">{completeResult.fileName}</p>
                                    <p className="pc-final-specs">
                                        {completeResult.pageCount} {completeResult.pageCount === 1 ? 'page' : 'pages'} · {formatBytesCompact(completeResult.sizeBytes)}
                                        {savedPercent > 0 ? ` (−${savedPercent}% smaller)` : ''}
                                    </p>
                                </div>
                            </div>
                        </div>

                        <div className="pc-complete-actions">
                            <button
                                type="button"
                                onClick={handleDownloadAgain}
                                className="pc-export-btn pc-download-again-btn"
                            >
                                <Download size={15} />
                                <span>Download Again</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setCompleteResult(null)}
                                className="pc-secondary-pill-btn"
                            >
                                <ChevronLeft size={14} />
                                <span>Adjust Size</span>
                            </button>
                        </div>
                    </div>

                    <div className="pc-other-tools-section">
                        <div className="pc-other-tools-header">
                            <h3>Other Tools</h3>
                            <button
                                type="button"
                                onClick={() => navigate('/workspace')}
                                className="pc-all-tools-link"
                            >
                                <span>All Tools</span>
                                <ArrowRight size={13} />
                            </button>
                        </div>

                        <div className="pc-other-tools-grid">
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
                                        className="pc-other-tool-card"
                                    >
                                        <span className="pc-other-tool-icon">
                                            {isBusy ? <RotateCw size={16} className="spin" /> : <ToolIcon size={16} strokeWidth={2} />}
                                        </span>
                                        <span className="pc-other-tool-text">
                                            <strong>{tool.label}</strong>
                                            <span>{meta.desc}</span>
                                        </span>
                                        <ArrowRight size={13} className="pc-other-tool-arrow" />
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </section>
            ) : !file ? (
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
                                <FileText size={20} strokeWidth={2} />
                            </div>
                        </div>

                        <h2 className="pc-dropzone-title">
                            Drop PDF here or <span>browse</span>
                        </h2>
                        <p className="pc-dropzone-sub">
                            Compress PDFs to an exact KB or MB size privately
                        </p>
                    </div>

                    <div className="pc-capabilities">
                        <div className="pc-cap-item">
                            <Scale size={14} className="pc-cap-bare-icon is-coral" />
                            <div className="pc-cap-text">
                                <h3>Exact KB / MB</h3>
                                <p>Exact KB or MB</p>
                            </div>
                        </div>

                        <div className="pc-cap-item">
                            <Maximize2 size={14} className="pc-cap-bare-icon is-amber" />
                            <div className="pc-cap-text">
                                <h3>Page Preview</h3>
                                <p>Inspect pages</p>
                            </div>
                        </div>

                        <div className="pc-cap-item">
                            <Sparkles size={14} className="pc-cap-bare-icon is-green" />
                            <div className="pc-cap-text">
                                <h3>Local Privacy</h3>
                                <p>Browser processing</p>
                            </div>
                        </div>
                    </div>
                </section>
            ) : (
                <div className="pdfcomp-layout-grid has-files">
                    <div className="pdfcomp-main">
                        <section className="pc-file-section">
                            <div className="pc-section-bar">
                                <div className="pc-section-title-group">
                                    <h2 className="pc-section-title">File</h2>
                                    <span className="pc-count-badge">
                                        {pageCount > 0 ? `${pageCount} pages` : 'Loading'}
                                    </span>
                                    {optimizedSize > 0 && (
                                        <span className="pc-saved-badge">
                                            {formatBytesCompact(optimizedSize)}
                                            {savedPercent > 0 ? ` (−${savedPercent}%)` : ''}
                                        </span>
                                    )}
                                </div>
                                <button
                                    type="button"
                                    onClick={() => fileInputRef.current?.click()}
                                    className="pc-add-pill-btn"
                                >
                                    <Plus size={13} /> Change PDF
                                </button>
                            </div>

                            <div className="pc-files-well">
                                <div className="pc-file-card">
                                    <span className="pc-file-icon">
                                        <FileText size={16} strokeWidth={2} />
                                    </span>
                                    <div className="pc-file-details">
                                        <p className="pc-file-name" title={file.name}>{file.name}</p>
                                        <p className="pc-file-meta">
                                            Original: {formatBytesCompact(originalSize)}
                                            {pageCount > 0 ? ` · ${pageCount} pages` : ''}
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={reset}
                                        className="pc-file-remove-btn"
                                        aria-label="Remove PDF"
                                        title="Clear"
                                    >
                                        <X size={14} />
                                    </button>
                                </div>
                            </div>
                        </section>

                        {(loading || processing) && (
                            <div className="pc-inline-progress" role="status" aria-live="polite">
                                <div className="pc-inline-progress-top">
                                    <div className="pc-loader-head">
                                        <div className="pc-loader-emblem" aria-hidden="true">
                                            <Scale size={14} strokeWidth={2} />
                                            <span className="pc-loader-scan" />
                                        </div>
                                        <div className="pc-loader-copy">
                                            <span className="pc-loader-title">{loadingStatus || 'Working on PDF...'}</span>
                                            <span className="pc-loader-file">{file.name}</span>
                                        </div>
                                    </div>
                                    <span className="pc-inline-progress-pct">{uploadProgress}%</span>
                                </div>
                                <div className="pc-inline-track">
                                    <div className="pc-inline-fill" style={{ width: `${Math.max(8, uploadProgress)}%` }} />
                                </div>
                            </div>
                        )}

                        <section className="pc-preview-section">
                            <div className="pc-section-bar">
                                <div className="pc-section-title-group">
                                    <h2 className="pc-section-title">Pages</h2>
                                    {optimizedScale !== null && optimizedQuality !== null && activeSource === 'optimized' && (
                                        <span className="pc-count-badge">
                                            {Math.round(optimizedScale * 100)}% scale · {Math.round(optimizedQuality * 100)}% q
                                        </span>
                                    )}
                                </div>

                                <div className="pc-toggle-group">
                                    <button
                                        type="button"
                                        onClick={() => setPreviewTab('original')}
                                        className={`pc-toggle-btn ${activeSource === 'original' ? 'active' : ''}`}
                                    >
                                        Original
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setPreviewTab('optimized')}
                                        disabled={optimizedThumbnails.length === 0}
                                        className={`pc-toggle-btn ${activeSource === 'optimized' ? 'active' : ''}`}
                                    >
                                        Optimized {optimizedSize > 0 ? `(${formatBytesCompact(optimizedSize)})` : ''}
                                    </button>
                                </div>
                            </div>

                            <div className="pc-preview-well">
                                <div className="pc-pages-track">
                                    {activeThumbs.map((url, idx) => (
                                        <button
                                            key={`${activeSource}-${idx}`}
                                            type="button"
                                            className="pc-deck-sheet"
                                            onClick={() => setFullscreenPage({ source: activeSource, index: idx })}
                                            title={`Inspect Page ${idx + 1}`}
                                        >
                                            <div className="pc-sheet-thumb">
                                                <img src={url} alt={`${activeSource} page ${idx + 1}`} draggable={false} />
                                                <span className="pc-sheet-zoom" aria-hidden="true">
                                                    <Maximize2 size={11} />
                                                </span>
                                            </div>
                                            <div className="pc-sheet-footer">
                                                <span>P{idx + 1}</span>
                                            </div>
                                        </button>
                                    ))}
                                    {loading && activeThumbs.length === 0 && Array.from({ length: 4 }).map((_, idx) => (
                                        <div key={`skel-${idx}`} className="pc-deck-sheet pc-page-skeleton">
                                            <div className="pc-sheet-thumb pc-skel-body" />
                                            <div className="pc-sheet-footer">
                                                <span className="pc-skel-label" />
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </section>
                    </div>

                    <aside className="pdfcomp-sidebar">
                        <div className="pc-summary-card">
                            <div className="pc-summary-head">
                                <h3 className="pc-summary-title">Export</h3>
                                <span className="pc-summary-count">
                                    {optimizedSize > 0 ? formatBytesCompact(optimizedSize) : formatBytesCompact(originalSize)}
                                </span>
                            </div>

                            <div className="pc-field-group">
                                <label className="pc-field-label" htmlFor="pc-target-input">Target size</label>
                                <div className="pc-target-row">
                                    <input
                                        id="pc-target-input"
                                        type="number"
                                        min="0.01"
                                        step="any"
                                        className="pc-filename-input"
                                        value={targetSize}
                                        placeholder={suggestedPlaceholder}
                                        onChange={(e) => setTargetSize(e.target.value)}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter' && Number(targetSize) > 0) handleCompress();
                                        }}
                                    />
                                    <div className="pc-unit-pills">
                                        {['KB', 'MB'].map((u) => (
                                            <button
                                                key={u}
                                                type="button"
                                                className={`pc-unit-pill ${sizeUnit === u ? 'active' : ''}`}
                                                onClick={() => setSizeUnit(u)}
                                            >
                                                {u}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {smartPresets.length > 0 && (
                                    <div className="pc-presets-row">
                                        {smartPresets.map((p) => {
                                            const active = sizeUnit === p.unit && String(targetSize) === p.val;
                                            return (
                                                <button
                                                    key={p.label}
                                                    type="button"
                                                    className={`pc-preset-chip ${active ? 'active' : ''}`}
                                                    onClick={() => {
                                                        setSizeUnit(p.unit);
                                                        setTargetSize(p.val);
                                                    }}
                                                >
                                                    {p.label}
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>

                            <div className="pc-field-group">
                                <label className="pc-field-label" htmlFor="pc-output-name">File name</label>
                                <div className="pc-filename-row">
                                    <input
                                        id="pc-output-name"
                                        type="text"
                                        className="pc-filename-input"
                                        value={outputName}
                                        onChange={(e) => setOutputName(e.target.value)}
                                        placeholder="compressed_document"
                                    />
                                    <span className="pc-ext-badge">.pdf</span>
                                </div>
                            </div>

                            <div className="pc-export-actions">
                                <button
                                    type="button"
                                    className={`pc-export-btn ${processing ? 'is-processing' : ''}`}
                                    onClick={handleCompress}
                                    disabled={processing || loading || !targetSize || Number(targetSize) <= 0}
                                >
                                    {processing ? (
                                        <>
                                            <RefreshCw className="spin" size={14} />
                                            <span>Optimizing {uploadProgress}%</span>
                                        </>
                                    ) : (
                                        <>
                                            <Scale size={14} />
                                            <span>{optimizedUrl ? 'Re-compress PDF' : 'Compress PDF'}</span>
                                        </>
                                    )}
                                </button>

                                {optimizedUrl && (
                                    <button
                                        type="button"
                                        className="pc-download-pill-btn"
                                        onClick={handleDownload}
                                        disabled={processing}
                                    >
                                        <Download size={15} />
                                        <span>Download ({formatBytesCompact(optimizedSize)})</span>
                                    </button>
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
                            onClick={() => setFullscreenPage((prev) => ({ ...prev, index: prev.index - 1 }))}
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
                            onClick={() => setFullscreenPage((prev) => ({ ...prev, index: prev.index + 1 }))}
                            aria-label="Next page"
                        >
                            <ChevronRight size={20} />
                        </button>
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
                /* PDF Size Optimizer - Workspace Coral Depth UI Palette */
                .pdf-compressor-container {
                    min-height: 100vh;
                    min-height: 100svh;
                    display: flex;
                    flex-direction: column;
                    padding-top: 0.75rem;
                    padding-bottom: 3.5rem;
                    --pc-depth-card: 0 10px 26px -14px rgba(15, 23, 42, 0.14), 0 4px 12px -6px rgba(239, 68, 68, 0.16), inset 0 1px 0 #ffffff;
                    --pc-depth-inset-lg: inset 0 4px 10px rgba(239, 68, 68, 0.09), inset 0 -1px 0 rgba(255, 255, 255, 0.88);
                    --pc-depth-inset-sm: inset 0 2px 5px rgba(239, 68, 68, 0.08);
                }

                .pc-header {
                    position: sticky; top: 0; z-index: 40; display: flex; align-items: center; justify-content: space-between;
                    gap: 0.75rem; padding: 0.45rem 0 0.75rem; margin-bottom: 0.85rem;
                    background: linear-gradient(180deg, rgba(248, 250, 252, 0.96) 72%, rgba(248, 250, 252, 0) 100%);
                    backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
                }
                .pc-header-left { display: flex; align-items: center; gap: 0.5rem; min-width: 0; }
                .pc-bare-back-btn {
                    width: 30px; height: 30px; padding: 0; border: none; border-radius: 999px; background: transparent;
                    color: #334155; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
                    flex-shrink: 0; transition: transform 0.16s ease, color 0.16s ease;
                }
                .pc-bare-back-btn:hover { color: #ef4444; transform: translateX(-1px); }
                .pc-header-brand { display: inline-flex; align-items: center; gap: 0.45rem; min-width: 0; }
                .pc-brand-icon { color: #ef4444; flex-shrink: 0; }
                .pc-title { font-size: 1.05rem; font-weight: 550; color: #0f172a; margin: 0; line-height: 1.2; letter-spacing: -0.015em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .pc-bare-clear-btn {
                    display: inline-flex; align-items: center; gap: 0.28rem; padding: 0.25rem 0.2rem; border: none;
                    background: transparent; color: #ef4444; font-size: 0.78rem; font-weight: 500; cursor: pointer;
                    flex-shrink: 0; transition: opacity 0.16s ease, transform 0.16s ease;
                }
                .pc-bare-clear-btn:hover { opacity: 0.8; transform: translateY(-1px); }

                /* Empty State */
                .pc-empty-wrap { width: 100%; max-width: 680px; margin: auto; display: flex; flex-direction: column; gap: 1rem; }
                .pc-dropzone {
                    position: relative; height: 164px; border: 1.5px dashed rgba(239, 68, 68, 0.34); border-radius: 22px;
                    background: linear-gradient(135deg, rgb(254, 242, 242) 0%, rgb(254, 226, 226) 52%, rgb(254, 236, 236) 100%);
                    display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center;
                    padding: 1.15rem 1.25rem; cursor: pointer;
                    box-shadow: var(--pc-depth-inset-lg), 0 12px 26px -16px rgba(239, 68, 68, 0.24);
                    transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.2s ease, box-shadow 0.2s ease;
                    overflow: hidden;
                }
                .pc-dropzone::before { content: ''; position: absolute; inset: 8px; border-radius: 16px; border: 1px dashed rgba(239, 68, 68, 0.16); pointer-events: none; }
                .pc-dropzone:hover, .pc-dropzone.is-dragging { transform: translateY(-2px); border-color: #ef4444; box-shadow: var(--pc-depth-inset-lg), 0 18px 34px -14px rgba(239, 68, 68, 0.32); }
                .pc-hero-emblem { position: relative; width: 82px; height: 50px; display: flex; align-items: center; justify-content: center; margin-bottom: 0.65rem; }
                .pc-paper-card {
                    position: absolute; width: 32px; height: 38px; border-radius: 6px; background: #ffffff;
                    border: 1px solid rgba(239, 68, 68, 0.22); box-shadow: 0 6px 14px -6px rgba(15, 23, 42, 0.16);
                    padding: 4px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px;
                    transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
                }
                .pc-paper-back { transform: translate(-18px, 3px) rotate(-13deg); opacity: 0.9; }
                .pc-paper-front { transform: translate(18px, 3px) rotate(13deg); opacity: 0.94; }
                .pc-mini-line { display: block; height: 3px; width: 100%; border-radius: 2px; background: #e2e8f0; }
                .pc-mini-line.short { width: 65%; }
                .pc-mini-badge { font-size: 0.5rem; font-weight: 650; color: #ef4444; }
                .pc-dropzone:hover .pc-paper-back, .pc-dropzone.is-dragging .pc-paper-back { transform: translate(-22px, 0) rotate(-17deg); }
                .pc-dropzone:hover .pc-paper-front, .pc-dropzone.is-dragging .pc-paper-front { transform: translate(22px, 0) rotate(17deg); }
                .pc-dropzone-icon {
                    position: relative; z-index: 2; width: 44px; height: 44px; border-radius: 13px;
                    background: linear-gradient(135deg, #f87171 0%, #ef4444 100%); color: #ffffff;
                    border: 1px solid rgba(255, 255, 255, 0.35);
                    box-shadow: 0 8px 18px -6px rgba(239, 68, 68, 0.38), inset 0 1px 0 rgba(255, 255, 255, 0.32);
                    display: flex; align-items: center; justify-content: center;
                }
                .pc-dropzone-title { font-size: 1rem; font-weight: 550; color: #0f172a; margin: 0 0 0.2rem; line-height: 1.3; position: relative; z-index: 2; }
                .pc-dropzone-title span { color: #ef4444; }
                .pc-dropzone-sub { font-size: 0.78rem; font-weight: 450; color: #475569; margin: 0; line-height: 1.4; position: relative; z-index: 2; }

                .pc-capabilities { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.5rem; width: 100%; }
                .pc-cap-item {
                    display: inline-flex; align-items: center; justify-content: center; gap: 0.38rem; padding: 0.42rem 0.55rem;
                    background: linear-gradient(180deg, #ffffff 0%, rgb(254, 246, 246) 100%);
                    border: 1px solid rgba(239, 68, 68, 0.14); border-radius: 999px;
                    box-shadow: 0 4px 10px -6px rgba(239, 68, 68, 0.14), inset 0 1px 0 #ffffff; min-width: 0;
                }
                .pc-cap-bare-icon { flex-shrink: 0; }
                .pc-cap-bare-icon.is-coral { color: #ef4444; }
                .pc-cap-bare-icon.is-amber { color: #f59e0b; }
                .pc-cap-bare-icon.is-green { color: #10b981; }
                .pc-cap-text { min-width: 0; }
                .pc-cap-text h3 { font-size: 0.72rem; font-weight: 500; color: #334155; margin: 0; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .pc-cap-text p { display: none; }

                /* Responsive 2-Col Grid */
                .pdfcomp-layout-grid { display: grid; grid-template-columns: 1fr; gap: 1.2rem; align-items: start; max-width: 100%; overflow: hidden; }
                .pdfcomp-main { max-width: 100%; overflow: hidden; min-width: 0; }
                .pdfcomp-sidebar { min-width: 0; width: 100%; }
                @media (min-width: 960px) {
                    .pdfcomp-layout-grid.has-files { grid-template-columns: minmax(0, 1fr) 300px; }
                }

                .pc-section-bar { display: flex; align-items: center; justify-content: space-between; gap: 0.65rem; margin-bottom: 0.6rem; flex-wrap: wrap; }
                .pc-section-title-group { display: flex; align-items: center; gap: 0.45rem; min-width: 0; flex-wrap: wrap; }
                .pc-section-title { margin: 0; font-size: 0.86rem; font-weight: 550; color: #0f172a; }
                .pc-count-badge { font-size: 0.68rem; font-weight: 550; color: #ef4444; background: rgba(239, 68, 68, 0.1); padding: 0.15rem 0.52rem; border-radius: 999px; }
                .pc-saved-badge { font-size: 0.68rem; font-weight: 550; color: #059669; background: #ecfdf5; border: 1px solid rgba(16, 185, 129, 0.22); padding: 0.15rem 0.52rem; border-radius: 999px; }
                .pc-add-pill-btn {
                    display: inline-flex; align-items: center; gap: 0.3rem; padding: 0.35rem 0.78rem; border-radius: 999px;
                    border: 1px solid rgba(239, 68, 68, 0.22); background: linear-gradient(135deg, rgba(239, 68, 68, 0.08) 0%, rgba(239, 68, 68, 0.16) 100%);
                    color: #ef4444; font-size: 0.72rem; font-weight: 550; cursor: pointer;
                }

                .pc-files-well {
                    background: linear-gradient(135deg, rgb(254, 242, 242) 0%, rgb(254, 226, 226) 52%, rgb(254, 236, 236) 100%);
                    border: 1.5px solid rgba(239, 68, 68, 0.16); border-radius: 18px; padding: 0.62rem; box-shadow: var(--pc-depth-inset-lg);
                }
                .pc-file-card {
                    display: flex; align-items: center; gap: 0.65rem; padding: 0.56rem 0.72rem; background: #ffffff;
                    border: 1px solid rgba(15, 23, 42, 0.08); border-left: 3px solid #ef4444; border-radius: 0;
                    box-shadow: 0 6px 14px -8px rgba(15, 23, 42, 0.12), inset 0 1px 0 #ffffff;
                }
                .pc-file-icon { color: #ef4444; display: flex; align-items: center; flex-shrink: 0; }
                .pc-file-details { flex: 1; min-width: 0; }
                .pc-file-name { font-size: 0.78rem; font-weight: 550; color: #0f172a; margin: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .pc-file-meta { font-size: 0.66rem; font-weight: 450; color: #64748b; margin: 0.08rem 0 0; }
                .pc-file-remove-btn {
                    width: 24px; height: 24px; border-radius: 999px; border: none; background: transparent;
                    color: #94a3b8; display: flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0;
                }
                .pc-file-remove-btn:hover { color: #ef4444; background: rgba(239, 68, 68, 0.1); }

                /* Non-blocking Inline Progress Banner */
                .pc-inline-progress {
                    background: linear-gradient(135deg, #ffffff 0%, rgb(254, 246, 246) 55%, rgb(254, 234, 234) 100%);
                    border: 1px solid rgba(239, 68, 68, 0.18); border-radius: 16px; padding: 0.72rem 0.92rem; margin-top: 0.85rem;
                    box-shadow: 0 10px 22px -12px rgba(239, 68, 68, 0.2), inset 0 1px 0 #ffffff;
                }
                .pc-inline-progress-top { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; margin-bottom: 0.55rem; }
                .pc-loader-head { display: flex; align-items: center; gap: 0.62rem; min-width: 0; flex: 1; }
                .pc-loader-emblem {
                    position: relative; width: 30px; height: 30px; border-radius: 9px;
                    background: rgba(239, 68, 68, 0.1); border: 1px solid rgba(239, 68, 68, 0.18);
                    color: #ef4444; display: flex; align-items: center; justify-content: center; flex-shrink: 0; overflow: hidden;
                }
                .pc-loader-scan {
                    position: absolute; left: 2px; right: 2px; height: 2px; border-radius: 999px;
                    background: linear-gradient(90deg, transparent 0%, #ef4444 50%, transparent 100%);
                    animation: pcScanBeam 1.25s ease-in-out infinite;
                }
                .pc-loader-copy { display: flex; flex-direction: column; min-width: 0; gap: 0.06rem; }
                .pc-loader-title { font-size: 0.76rem; font-weight: 550; color: #0f172a; line-height: 1.25; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .pc-loader-file { font-size: 0.67rem; font-weight: 450; color: #64748b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .pc-inline-progress-pct {
                    font-size: 0.72rem; font-weight: 600; font-variant-numeric: tabular-nums; color: #ef4444;
                    background: rgba(255, 255, 255, 0.9); border: 1px solid rgba(239, 68, 68, 0.16);
                    padding: 0.18rem 0.52rem; border-radius: 999px; flex-shrink: 0;
                }
                .pc-inline-track { width: 100%; height: 7px; border-radius: 999px; background: rgba(239, 68, 68, 0.12); overflow: hidden; position: relative; }
                .pc-inline-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, #fca5a5 0%, #f87171 45%, #ef4444 100%); transition: width 0.24s ease; position: relative; overflow: hidden; }
                .pc-inline-fill::after { content: ''; position: absolute; inset: 0; background: linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.65) 50%, transparent 100%); transform: translateX(-100%); animation: pcProgressFlow 1.2s ease-in-out infinite; }
                @keyframes pcScanBeam { 0%, 100% { top: 4px; opacity: 0.35; } 50% { top: calc(100% - 6px); opacity: 1; } }
                @keyframes pcProgressFlow { 0% { transform: translateX(-100%); } 100% { transform: translateX(180%); } }
                @keyframes pcShimmerSlide { 0% { background-position: -200% 0; } 100% { background-position: 200% 0; } }

                /* Horizontal Single-Row Pages Preview */
                .pc-preview-section { margin-top: 1.15rem; }
                .pc-toggle-group { display: flex; gap: 0.32rem; flex-shrink: 0; }
                .pc-toggle-btn {
                    background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.1); padding: 0.28rem 0.65rem;
                    font-size: 0.7rem; font-weight: 500; color: #475569; cursor: pointer; border-radius: 999px; transition: all 0.16s ease;
                }
                .pc-toggle-btn.active { background: linear-gradient(135deg, #f87171 0%, #ef4444 100%); color: #ffffff; border-color: transparent; font-weight: 550; }
                .pc-toggle-btn:disabled { opacity: 0.45; cursor: not-allowed; }

                .pc-preview-well {
                    background: linear-gradient(135deg, rgb(254, 242, 242) 0%, rgb(254, 226, 226) 52%, rgb(254, 236, 236) 100%);
                    border: 1.5px solid rgba(239, 68, 68, 0.16); border-radius: 18px; padding: 0.78rem;
                    box-shadow: var(--pc-depth-inset-lg); overflow-x: auto; overflow-y: hidden;
                    -webkit-overflow-scrolling: touch; scroll-snap-type: x proximity;
                    scrollbar-width: thin; scrollbar-color: rgba(239, 68, 68, 0.25) transparent;
                }
                .pc-pages-track { display: flex; flex-direction: row; flex-wrap: nowrap; gap: 0.75rem; width: max-content; min-width: 100%; align-items: stretch; touch-action: pan-x; }
                .pc-deck-sheet {
                    flex: 0 0 128px; width: 128px; scroll-snap-align: start; background: #ffffff;
                    border: 1px solid rgba(15, 23, 42, 0.09); border-radius: 0; padding: 0;
                    display: flex; flex-direction: column; overflow: hidden; cursor: pointer;
                    box-shadow: 0 6px 16px -8px rgba(15, 23, 42, 0.12), inset 0 1px 0 #ffffff;
                }
                .pc-sheet-thumb {
                    flex: 1; aspect-ratio: 1 / 1.2; background: #f8fafc; padding: 0.2rem;
                    display: flex; align-items: center; justify-content: center; position: relative; overflow: hidden; width: 100%;
                }
                .pc-sheet-thumb img { max-width: 100%; max-height: 100%; object-fit: contain; display: block; }
                .pc-sheet-zoom {
                    position: absolute; top: 5px; right: 5px; width: 20px; height: 20px; border-radius: 6px;
                    background: rgba(255, 255, 255, 0.9); color: #334155; display: inline-flex; align-items: center; justify-content: center;
                }
                .pc-sheet-footer {
                    width: 100%; padding: 0.28rem 0.42rem; background: #ffffff; border-top: 1px solid rgba(15, 23, 42, 0.06);
                    display: flex; align-items: center; justify-content: space-between; font-size: 0.66rem; font-weight: 600; color: #475569; box-sizing: border-box;
                }
                .pc-skel-body { background: linear-gradient(90deg, #f8fafc 25%, #fef2f2 50%, #f8fafc 75%); background-size: 200% 100%; animation: pcShimmerSlide 1.35s infinite linear; }
                .pc-skel-label { width: 32px; height: 9px; border-radius: 999px; background: #e2e8f0; }

                /* Export Sidebar */
                .pc-summary-card {
                    background: linear-gradient(180deg, #ffffff 0%, rgb(254, 247, 247) 100%);
                    border: 1px solid rgba(239, 68, 68, 0.16); border-radius: 20px; padding: 1.1rem;
                    box-shadow: var(--pc-depth-card); position: sticky; top: 3.4rem; width: 100%; box-sizing: border-box;
                }
                .pc-summary-head { display: flex; align-items: baseline; justify-content: space-between; gap: 0.5rem; margin-bottom: 0.85rem; }
                .pc-summary-title { font-size: 0.92rem; font-weight: 550; margin: 0; color: #0f172a; }
                .pc-summary-count { font-size: 0.7rem; font-weight: 550; color: #ef4444; }
                .pc-field-group { margin-bottom: 0.88rem; }
                .pc-field-label { display: block; font-size: 0.7rem; font-weight: 500; color: #475569; margin-bottom: 0.35rem; }

                .pc-target-row { display: flex; align-items: center; gap: 0.4rem; margin-bottom: 0.45rem; }
                .pc-unit-pills { display: inline-flex; background: rgb(254, 242, 242); border-radius: 10px; padding: 2px; flex-shrink: 0; }
                .pc-unit-pill { border: none; border-radius: 8px; padding: 0.36rem 0.56rem; font-size: 0.7rem; font-weight: 550; background: transparent; color: #64748b; cursor: pointer; }
                .pc-unit-pill.active { background: #ffffff; color: #ef4444; box-shadow: 0 2px 6px rgba(239, 68, 68, 0.16); }

                .pc-presets-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(56px, 1fr)); gap: 0.28rem; }
                .pc-preset-chip {
                    background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.1); border-radius: 999px;
                    padding: 0.28rem 0.2rem; font-size: 0.65rem; font-weight: 500; color: #475569; cursor: pointer; transition: all 0.15s ease;
                }
                .pc-preset-chip:hover { border-color: rgba(239, 68, 68, 0.32); color: #ef4444; }
                .pc-preset-chip.active { background: linear-gradient(135deg, #f87171 0%, #ef4444 100%); color: #ffffff; border-color: transparent; font-weight: 550; }

                .pc-filename-row { display: flex; align-items: center; gap: 0.4rem; }
                .pc-filename-input {
                    flex: 1; min-width: 0; padding: 0.5rem 0.68rem; font-size: 0.78rem; font-weight: 500;
                    border: 1px solid rgba(15, 23, 42, 0.12); border-radius: 11px; outline: none; color: #0f172a; background: #ffffff; box-sizing: border-box;
                }
                .pc-filename-input:focus { border-color: #ef4444; box-shadow: 0 0 0 3px rgba(239, 68, 68, 0.12); }
                .pc-ext-badge { font-size: 0.68rem; font-weight: 550; color: #ef4444; background: rgba(239, 68, 68, 0.1); padding: 0.4rem 0.55rem; border-radius: 10px; flex-shrink: 0; }

                .pc-export-actions { display: flex; flex-direction: column; gap: 0.5rem; }
                .pc-export-btn {
                    width: 100%; border: none; padding: 0.74rem 1rem; font-weight: 550;
                    display: flex; align-items: center; justify-content: center; gap: 7px;
                    cursor: pointer; transition: all 0.2s ease; font-size: 0.82rem; border-radius: 999px; color: #ffffff;
                    background: linear-gradient(135deg, #f87171 0%, #ef4444 100%);
                    box-shadow: 0 8px 18px -6px rgba(239, 68, 68, 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.32);
                }
                .pc-export-btn:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 10px 22px -6px rgba(239, 68, 68, 0.44), inset 0 1px 0 rgba(255, 255, 255, 0.32); }
                .pc-export-btn:disabled { opacity: 0.45; cursor: not-allowed; background: #cbd5e1 !important; box-shadow: none !important; color: #64748b !important; }
                .pc-download-pill-btn {
                    width: 100%; border: none; padding: 0.68rem 1rem; font-weight: 550; font-size: 0.78rem; border-radius: 999px;
                    background: linear-gradient(135deg, #34d399 0%, #10b981 100%); color: #ffffff;
                    display: flex; align-items: center; justify-content: center; gap: 7px; cursor: pointer;
                    box-shadow: 0 8px 18px -6px rgba(16, 185, 129, 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.32);
                }

                /* Fullscreen Lightbox */
                .pc-fullscreen-overlay { position: fixed; inset: 0; z-index: 9999; background: rgba(15, 23, 42, 0.85); backdrop-filter: blur(8px); display: flex; flex-direction: column; padding: 1rem; }
                .pc-fullscreen-topbar { display: flex; align-items: center; justify-content: space-between; margin-bottom: 0.75rem; }
                .pc-fullscreen-badge { background: rgba(255, 255, 255, 0.14); color: #ffffff; padding: 0.35rem 0.8rem; border-radius: 999px; font-size: 0.76rem; font-weight: 550; }
                .pc-fullscreen-close { width: 34px; height: 34px; border-radius: 999px; border: none; background: rgba(255, 255, 255, 0.16); color: #ffffff; display: flex; align-items: center; justify-content: center; cursor: pointer; }
                .pc-fullscreen-body { flex: 1; display: flex; align-items: center; justify-content: center; gap: 0.75rem; min-height: 0; }
                .pc-fullscreen-frame { flex: 1; height: 100%; display: flex; align-items: center; justify-content: center; overflow: hidden; }
                .pc-fullscreen-img { max-width: 100%; max-height: 82vh; object-fit: contain; background: #ffffff; }
                .pc-fs-arrow { width: 38px; height: 38px; border-radius: 999px; border: none; background: rgba(255, 255, 255, 0.16); color: #ffffff; display: flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0; }
                .pc-fs-arrow:disabled { opacity: 0.3; cursor: not-allowed; }

                /* Post-Download Completion & Other Tools */
                .pc-complete-wrap { width: 100%; max-width: 720px; margin: 0.75rem auto 0; display: flex; flex-direction: column; gap: 1.5rem; }
                .pc-complete-card {
                    background: linear-gradient(180deg, #ffffff 0%, rgb(254, 247, 247) 100%);
                    border: 1px solid rgba(239, 68, 68, 0.16); border-radius: 22px; padding: 1.35rem;
                    box-shadow: var(--pc-depth-card); display: flex; flex-direction: column; gap: 1rem;
                }
                .pc-complete-top { display: flex; flex-direction: column; align-items: flex-start; gap: 0.45rem; }
                .pc-complete-badge { display: inline-flex; align-items: center; gap: 0.35rem; padding: 0.28rem 0.72rem; border-radius: 999px; background: #ecfdf5; border: 1px solid rgba(16, 185, 129, 0.22); color: #059669; font-size: 0.72rem; font-weight: 550; }
                .pc-complete-heading { margin: 0; font-size: 1.12rem; font-weight: 600; color: #0f172a; letter-spacing: -0.015em; }
                .pc-final-file-well {
                    background: linear-gradient(135deg, rgb(254, 242, 242) 0%, rgb(254, 226, 226) 52%, rgb(254, 236, 236) 100%);
                    border: 1px solid rgba(239, 68, 68, 0.16); border-radius: 16px; padding: 0.85rem; box-shadow: var(--pc-depth-inset-lg);
                }
                .pc-final-file-row { background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.08); border-radius: 0; padding: 0.7rem 0.85rem; display: flex; align-items: center; gap: 0.85rem; box-shadow: 0 6px 14px -8px rgba(15, 23, 42, 0.12); }
                .pc-final-thumb { width: 44px; height: 58px; border: 1px solid rgba(15, 23, 42, 0.1); border-radius: 0; background: #f8fafc; display: flex; align-items: center; justify-content: center; overflow: hidden; flex-shrink: 0; }
                .pc-final-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
                .pc-final-meta-col { min-width: 0; flex: 1; }
                .pc-final-filename { margin: 0 0 0.22rem; font-size: 0.92rem; font-weight: 600; color: #0f172a; word-break: break-word; }
                .pc-final-specs { margin: 0; font-size: 0.74rem; font-weight: 450; color: #64748b; }
                .pc-complete-actions { display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap; }
                .pc-download-again-btn { flex: 1; min-width: 170px; }
                .pc-secondary-pill-btn {
                    display: inline-flex; align-items: center; justify-content: center; gap: 0.32rem; padding: 0.72rem 1.05rem;
                    border-radius: 999px; border: 1px solid rgba(15, 23, 42, 0.12); background: #ffffff; color: #334155;
                    font-size: 0.8rem; font-weight: 550; cursor: pointer; transition: all 0.18s ease;
                }
                .pc-secondary-pill-btn:hover { border-color: rgba(239, 68, 68, 0.35); color: #ef4444; }

                .pc-other-tools-section { display: flex; flex-direction: column; gap: 0.72rem; }
                .pc-other-tools-header { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
                .pc-other-tools-header h3 { margin: 0; font-size: 0.9rem; font-weight: 550; color: #0f172a; }
                .pc-all-tools-link { display: inline-flex; align-items: center; gap: 0.28rem; border: none; background: transparent; color: #ef4444; font-size: 0.76rem; font-weight: 550; cursor: pointer; padding: 0.2rem 0.1rem; }
                .pc-other-tools-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(195px, 1fr)); gap: 0.65rem; }
                .pc-other-tool-card {
                    display: flex; align-items: center; gap: 0.65rem; padding: 0.72rem 0.85rem; background: #ffffff;
                    border: 1px solid rgba(15, 23, 42, 0.08); border-radius: 16px;
                    box-shadow: 0 6px 16px -10px rgba(15, 23, 42, 0.12), inset 0 1px 0 #ffffff; cursor: pointer; text-align: left;
                    transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
                }
                .pc-other-tool-card:hover { transform: translateY(-2px); border-color: rgba(239, 68, 68, 0.3); box-shadow: 0 10px 22px -10px rgba(239, 68, 68, 0.22); }
                .pc-other-tool-icon { width: 34px; height: 34px; border-radius: 10px; background: rgba(239, 68, 68, 0.1); color: #ef4444; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
                .pc-other-tool-text { display: flex; flex-direction: column; min-width: 0; flex: 1; }
                .pc-other-tool-text strong { font-size: 0.78rem; font-weight: 550; color: #0f172a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .pc-other-tool-text span { font-size: 0.67rem; font-weight: 450; color: #64748b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .pc-other-tool-arrow { color: #94a3b8; flex-shrink: 0; }

                .error-toast { position: fixed; bottom: 2rem; left: 50%; transform: translateX(-50%); background: #ffffff; padding: 0.85rem 1.35rem; border-radius: 14px; box-shadow: 0 20px 40px rgba(15, 23, 42, 0.14); display: flex; align-items: center; gap: 10px; z-index: 10000; border: 1px solid #fee2e2; font-size: 0.82rem; }
                .success-toast { position: fixed; bottom: 2rem; left: 50%; transform: translateX(-50%); color: #ffffff; padding: 0.78rem 1.35rem; border-radius: 999px; display: flex; align-items: center; gap: 10px; z-index: 10000; font-size: 0.82rem; font-weight: 550; box-shadow: 0 20px 40px rgba(15, 23, 42, 0.2); background: #0f172a; }
                .toast-close-btn { background: none; border: none; color: #94a3b8; cursor: pointer; }
                .spin { animation: spin 1s linear infinite; }
                @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }

                @media (max-width: 768px) {
                    .pdf-compressor-container { padding-top: 0 !important; padding-bottom: 5.5rem !important; }
                    .pc-header { margin: 0 -0.75rem 0.85rem; padding: calc(env(safe-area-inset-top, 0px) + 0.65rem) 0.75rem 0.65rem; }
                    .pc-title { font-size: 0.94rem; }
                    .pc-dropzone { height: 148px; }
                    .pc-cap-item { padding: 0.38rem 0.42rem; gap: 0.3rem; }
                    .pc-cap-text h3 { font-size: 0.66rem; }
                    .pc-files-well, .pc-preview-well { padding: 0.62rem; border-radius: 16px; }
                    .pc-deck-sheet { flex: 0 0 116px; width: 116px; border-radius: 0; }
                    .pc-summary-card { position: static; margin-top: 0.25rem; padding: 1rem; }
                    .pc-complete-card { padding: 1rem; border-radius: 18px; }
                    .pc-other-tools-grid { grid-template-columns: 1fr; }
                }
            `}</style>
        </main>
    );
};

export default PdfCompressor;
