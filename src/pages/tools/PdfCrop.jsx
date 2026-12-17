import SEO from '../../components/SEO';
import { buildToolStructuredData } from '../../utils/seoSchemas';
import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
    Crop, Upload, Download, AlertCircle, RotateCw, RotateCcw,
    ChevronLeft, ChevronRight, Sparkles, Check, X, Layers,
    Copy, ArrowRight, Eye, Minimize2, Droplets, Lock, Unlock,
    FileText
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { loadEditablePdfDoc } from '../../utils/pdfLoadSafe';
import * as pdfjsLib from 'pdfjs-dist';
import {
    isPdfFile,
    computeThumbnailScale,
    formatBytesCompact,
    canvasToThumbnailUrl
} from '../../utils/pdfMergeHelpers';
import {
    warpRgbaPerspective,
    IDENTITY_QUAD
} from '../../utils/scannerAutoFit';
import {
    DEFAULT_CROP_BOX,
    isCustomCropBox,
    isPerspectiveCropActive,
    cropBoxToQuad,
    quadToBoundingBox,
    normalizeCropBox,
    detectPdfPageContentBounds,
    computePdfCropBoxRect,
    buildCroppedOutputFilename
} from '../../utils/pdfCropHelpers';
import { getChainTargets, setHandoffFiles, consumeHandoffFiles } from '../../services/toolHandoffStore';
import { configurePdfWorker } from '../../utils/pdfWorker';

configurePdfWorker(pdfjsLib);

const DEFAULT_AUTO_MARGIN_PCT = 1.8;

const TOOL_CARD_META = {
    'pdf-viewer': { icon: Eye, desc: 'Read & annotate' },
    'pdf-compressor': { icon: Minimize2, desc: 'Reduce file size' },
    'pdf-watermark': { icon: Droplets, desc: 'Add text or stamp' },
    'pdf-protect': { icon: Lock, desc: 'Set password lock' },
    'pdf-unlock': { icon: Unlock, desc: 'Remove security' }
};

const DEFAULT_PERSPECTIVE_BOX = normalizeCropBox({
    ...DEFAULT_CROP_BOX,
    mode: 'perspective',
    quad: IDENTITY_QUAD
});

const toPerspectiveQuadBox = (box = DEFAULT_CROP_BOX) => normalizeCropBox({
    ...box,
    mode: 'perspective',
    quad: box?.quad || cropBoxToQuad(box)
});

const PdfCrop = () => {
    const navigate = useNavigate();
    const [file, setFile] = useState(null);
    const [fileBytes, setFileBytes] = useState(null);
    const [numPages, setNumPages] = useState(0);
    const [activePage, setActivePage] = useState(1);
    const [pageThumbnails, setPageThumbnails] = useState({});
    const [cropMap, setCropMap] = useState({}); // 1-based pageNum -> { x, y, w, h }
    const [loadingPdf, setLoadingPdf] = useState(false);
    const [autoStatus, setAutoStatus] = useState('');
    const [processing, setProcessing] = useState(false);
    const [outputName, setOutputName] = useState('');
    const [cropResult, setCropResult] = useState(null);
    const [handoffBusyId, setHandoffBusyId] = useState(null);
    const [isDraggingOver, setIsDraggingOver] = useState(false);
    const [dragHandle, setDragHandle] = useState(null);
    const [previewDeskewUrl, setPreviewDeskewUrl] = useState(null);
    const [stageReady, setStageReady] = useState(false);
    const [docSessionId, setDocSessionId] = useState(0);
    const [renderedPageKey, setRenderedPageKey] = useState('');
    const [error, setError] = useState(null);
    const [success, setSuccess] = useState(null);

    const fileInputRef = useRef(null);
    const stageRef = useRef(null);
    const stageCanvasRef = useRef(null);
    const pdfDocRef = useRef(null);
    const loadSessionRef = useRef(0);
    const renderTaskRef = useRef(null);
    const manualPagesRef = useRef(new Set());
    const resultUrlRef = useRef(null);
    const thumbObjectUrlsRef = useRef(new Set());
    const cropMapRef = useRef(cropMap);

    useEffect(() => {
        cropMapRef.current = cropMap;
    }, [cropMap]);

    const revokeResultUrl = () => {
        if (resultUrlRef.current && typeof URL?.revokeObjectURL === 'function') {
            URL.revokeObjectURL(resultUrlRef.current);
            resultUrlRef.current = null;
        }
    };

    const revokeThumbUrls = () => {
        if (typeof URL?.revokeObjectURL === 'function') {
            thumbObjectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
        }
        thumbObjectUrlsRef.current.clear();
    };

    useEffect(() => {
        return () => {
            loadSessionRef.current += 1;
            revokeResultUrl();
            revokeThumbUrls();
            if (renderTaskRef.current) {
                try { renderTaskRef.current.cancel(); } catch { /* ignore */ }
            }
            if (pdfDocRef.current) {
                pdfDocRef.current.destroy?.().catch?.(() => {});
                pdfDocRef.current = null;
            }
        };
    }, []);

    const analyzePageBoundary = useCallback(async (pdfDoc, pageNum) => {
        const page = await pdfDoc.getPage(pageNum);
        const vp = page.getViewport({ scale: 1 });
        const scale = Math.min(1.4, Math.max(0.55, 480 / Math.max(vp.width, vp.height)));
        const analysisVp = page.getViewport({ scale });

        const off = document.createElement('canvas');
        off.width = Math.max(24, Math.floor(analysisVp.width));
        off.height = Math.max(24, Math.floor(analysisVp.height));
        const ctx = off.getContext('2d', { willReadFrequently: true, alpha: false });
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, off.width, off.height);
        await page.render({ canvasContext: ctx, viewport: analysisVp }).promise;

        const { data } = ctx.getImageData(0, 0, off.width, off.height);
        const bounds = detectPdfPageContentBounds(data, off.width, off.height, { paddingPct: DEFAULT_AUTO_MARGIN_PCT });
        const normalized = toPerspectiveQuadBox(bounds);

        // Also cache a crisp thumbnail preview right from this render
        const thumbScale = computeThumbnailScale(vp.width, vp.height, 140);
        const thumbW = Math.max(16, Math.round(vp.width * thumbScale));
        const thumbH = Math.max(16, Math.round(vp.height * thumbScale));
        const thumbCanvas = document.createElement('canvas');
        thumbCanvas.width = thumbW;
        thumbCanvas.height = thumbH;
        const thumbCtx = thumbCanvas.getContext('2d', { alpha: false });
        thumbCtx.fillStyle = '#ffffff';
        thumbCtx.fillRect(0, 0, thumbW, thumbH);
        thumbCtx.drawImage(off, 0, 0, thumbW, thumbH);
        const thumbResult = await canvasToThumbnailUrl(thumbCanvas);
        const thumbUrl = typeof thumbResult === 'string' ? thumbResult : (thumbResult?.url || '');
        if (thumbResult?.isObjectUrl && thumbUrl) {
            thumbObjectUrlsRef.current.add(thumbUrl);
        }

        return { bounds: normalized, detected: bounds.detected, thumbUrl };
    }, []);

    const loadPdfFile = useCallback(async (selectedFile) => {
        if (!selectedFile || !isPdfFile(selectedFile)) {
            setError('Please upload a valid PDF document.');
            return;
        }

        const session = ++loadSessionRef.current;
        if (renderTaskRef.current) {
            try { renderTaskRef.current.cancel(); } catch { /* ignore */ }
            renderTaskRef.current = null;
        }
        if (pdfDocRef.current) {
            pdfDocRef.current.destroy?.().catch?.(() => {});
            pdfDocRef.current = null;
        }

        revokeResultUrl();
        revokeThumbUrls();
        manualPagesRef.current.clear();
        setFile(selectedFile);
        setOutputName(selectedFile.name.replace(/\.pdf$/i, ''));
        setCropResult(null);
        setCropMap({});
        setPageThumbnails({});
        setActivePage(1);
        setStageReady(false);
        setError(null);
        setLoadingPdf(true);
        setAutoStatus('Reading PDF & detecting boundaries...');

        try {
            const rawBytes = new Uint8Array(await selectedFile.arrayBuffer());
            if (loadSessionRef.current !== session) return;

            const pdfDoc = await pdfjsLib.getDocument({ data: rawBytes.slice() }).promise;
            if (loadSessionRef.current !== session) {
                pdfDoc.destroy?.().catch?.(() => {});
                return;
            }

            pdfDocRef.current = pdfDoc;
            setDocSessionId(session);
            setRenderedPageKey('');
            setFileBytes(rawBytes);
            setNumPages(pdfDoc.numPages);

            // Immediately run auto-boundary detection on Page 1 so editor opens ready
            const firstRes = await analyzePageBoundary(pdfDoc, 1);
            if (loadSessionRef.current !== session) return;

            setCropMap({ 1: firstRes.bounds });
            setPageThumbnails({ 1: firstRes.thumbUrl });
            setLoadingPdf(false);

            if (firstRes.detected) {
                setSuccess('Auto-detected content boundaries');
                setTimeout(() => setSuccess(null), 2000);
            }

            // Progressively auto-detect remaining pages cleanly without blocking UI
            const maxAutoPages = Math.min(pdfDoc.numPages, 40);
            for (let p = 2; p <= maxAutoPages; p++) {
                if (loadSessionRef.current !== session) return;
                setAutoStatus(`Detecting page ${p}/${maxAutoPages}...`);
                const res = await analyzePageBoundary(pdfDoc, p);
                if (loadSessionRef.current !== session) return;

                setPageThumbnails((prev) => ({ ...prev, [p]: res.thumbUrl }));
                if (!manualPagesRef.current.has(p)) {
                    setCropMap((prev) => ({ ...prev, [p]: res.bounds }));
                }
                await new Promise((r) => setTimeout(r, 10));
            }
            if (loadSessionRef.current === session) {
                setAutoStatus('');
            }
        } catch (err) {
            if (loadSessionRef.current === session) {
                console.error('Failed to read PDF for cropping:', err);
                setError('Could not load PDF. It may be encrypted or corrupted.');
                setLoadingPdf(false);
                setAutoStatus('');
            }
        }
    }, [analyzePageBoundary]);

    // Consume chained PDF handoff if opened from another tool
    useEffect(() => {
        const handoff = consumeHandoffFiles();
        if (handoff?.files?.length) {
            const firstPdf = handoff.files.find(isPdfFile);
            if (firstPdf) {
                queueMicrotask(() => loadPdfFile(firstPdf));
            }
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const showStageCanvas = Boolean(file && numPages && !loadingPdf && !cropResult && !previewDeskewUrl);
    const targetRenderKey = numPages ? `${docSessionId}:${activePage}` : '';
    const isPageRendering = Boolean(showStageCanvas && targetRenderKey && renderedPageKey !== targetRenderKey);

    // Render active page cleanly onto main interactive stage canvas whenever the stage mounts or page changes
    useEffect(() => {
        const pdfDoc = pdfDocRef.current;
        const canvas = stageCanvasRef.current;
        if (!showStageCanvas || !pdfDoc || !canvas || activePage < 1 || activePage > numPages) return undefined;

        let cancelled = false;

        (async () => {
            try {
                if (renderTaskRef.current) {
                    try { renderTaskRef.current.cancel(); } catch { /* ignore */ }
                    renderTaskRef.current = null;
                }

                const page = await pdfDoc.getPage(activePage);
                if (cancelled) return;

                const baseVp = page.getViewport({ scale: 1 });
                const dpr = typeof window !== 'undefined' ? Math.min(2.2, window.devicePixelRatio || 1.5) : 1.5;
                const targetStagePx = Math.round(1080 * dpr);
                const scale = Math.min(3.2, Math.max(1.1, targetStagePx / Math.max(baseVp.width, baseVp.height)));
                const vp = page.getViewport({ scale });

                canvas.width = Math.max(24, Math.floor(vp.width));
                canvas.height = Math.max(24, Math.floor(vp.height));
                const ctx = canvas.getContext('2d', { willReadFrequently: true, alpha: false });
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, canvas.width, canvas.height);

                const task = page.render({ canvasContext: ctx, viewport: vp });
                renderTaskRef.current = task;
                await task.promise;
                if (cancelled) return;

                setStageReady(true);
                setRenderedPageKey(targetRenderKey);

                // If user visits page > 40 that wasn't pre-scanned yet, detect automatically on arrival
                if (!cropMapRef.current[activePage] && !manualPagesRef.current.has(activePage)) {
                    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
                    const bounds = detectPdfPageContentBounds(data, canvas.width, canvas.height, { paddingPct: DEFAULT_AUTO_MARGIN_PCT });
                    if (!cancelled) {
                        setCropMap((prev) => ({ ...prev, [activePage]: toPerspectiveQuadBox(bounds) }));
                    }
                }
            } catch (err) {
                if (err?.name !== 'RenderingCancelledException' && !cancelled) {
                    console.warn('Page render skipped:', err?.message);
                }
            }
        })();

        return () => {
            cancelled = true;
            if (renderTaskRef.current) {
                try { renderTaskRef.current.cancel(); } catch { /* ignore */ }
                renderTaskRef.current = null;
            }
        };
    }, [activePage, numPages, showStageCanvas, targetRenderKey]);

    const currentCrop = useMemo(() => (
        toPerspectiveQuadBox(cropMap[activePage] || DEFAULT_PERSPECTIVE_BOX)
    ), [cropMap, activePage]);

    const handleFileUpload = (e) => {
        const picked = e.target.files?.[0];
        if (picked) loadPdfFile(picked);
        e.target.value = '';
    };

    const handleApplyToAll = () => {
        if (!numPages) return;
        const template = normalizeCropBox(currentCrop);
        const updated = {};
        for (let p = 1; p <= numPages; p++) {
            updated[p] = {
                ...template,
                quad: template.quad ? {
                    tl: { ...template.quad.tl },
                    tr: { ...template.quad.tr },
                    br: { ...template.quad.br },
                    bl: { ...template.quad.bl }
                } : undefined
            };
            manualPagesRef.current.add(p);
        }
        setCropMap(updated);
        setSuccess(`Applied current crop to all ${numPages} pages`);
        setTimeout(() => setSuccess(null), 2000);
    };

    const handleResetPage = () => {
        manualPagesRef.current.add(activePage);
        setPreviewDeskewUrl(null);
        setCropMap((prev) => ({ ...prev, [activePage]: DEFAULT_PERSPECTIVE_BOX }));
    };

    const handleResetAll = () => {
        const cleared = {};
        for (let p = 1; p <= numPages; p++) {
            cleared[p] = DEFAULT_PERSPECTIVE_BOX;
            manualPagesRef.current.add(p);
        }
        setPreviewDeskewUrl(null);
        setCropMap(cleared);
    };

    const handleToggleDeskewPreview = () => {
        if (previewDeskewUrl) {
            setPreviewDeskewUrl(null);
            return;
        }
        const canvas = stageCanvasRef.current;
        if (!canvas || !stageReady || !currentCrop?.quad) return;
        const ctx = canvas.getContext('2d', { willReadFrequently: true, alpha: false });
        const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const warped = warpRgbaPerspective(data, canvas.width, canvas.height, currentCrop.quad, null, 1800);
        const outCanvas = document.createElement('canvas');
        outCanvas.width = warped.width;
        outCanvas.height = warped.height;
        const outCtx = outCanvas.getContext('2d', { alpha: false });
        const imgData = outCtx.createImageData(warped.width, warped.height);
        imgData.data.set(warped.data);
        outCtx.putImageData(imgData, 0, 0);
        setPreviewDeskewUrl(outCanvas.toDataURL('image/png'));
    };

    const startDragPerspectiveCorner = (cornerKey) => (e) => {
        e.preventDefault();
        e.stopPropagation();
        const boxEl = stageRef.current;
        if (!boxEl) return;

        setPreviewDeskewUrl(null);
        setDragHandle(cornerKey);
        const startQuad = currentCrop.quad || cropBoxToQuad(currentCrop);
        const startX = e.clientX;
        const startY = e.clientY;
        const snapQuad = {
            tl: { ...startQuad.tl },
            tr: { ...startQuad.tr },
            br: { ...startQuad.br },
            bl: { ...startQuad.bl }
        };

        const updateAt = (clientX, clientY) => {
            const rect = boxEl.getBoundingClientRect();
            if (!rect.width || !rect.height) return;
            manualPagesRef.current.add(activePage);

            if (cornerKey === 'move') {
                const dx = ((clientX - startX) / rect.width) * 100;
                const dy = ((clientY - startY) / rect.height) * 100;
                const minX = Math.min(snapQuad.tl.x, snapQuad.bl.x);
                const maxX = Math.max(snapQuad.tr.x, snapQuad.br.x);
                const minY = Math.min(snapQuad.tl.y, snapQuad.tr.y);
                const maxY = Math.max(snapQuad.bl.y, snapQuad.br.y);
                const safeDx = Math.max(-minX, Math.min(100 - maxX, dx));
                const safeDy = Math.max(-minY, Math.min(100 - maxY, dy));
                setCropMap((prev) => ({
                    ...prev,
                    [activePage]: normalizeCropBox({
                        mode: 'perspective',
                        quad: {
                            tl: { x: snapQuad.tl.x + safeDx, y: snapQuad.tl.y + safeDy },
                            tr: { x: snapQuad.tr.x + safeDx, y: snapQuad.tr.y + safeDy },
                            br: { x: snapQuad.br.x + safeDx, y: snapQuad.br.y + safeDy },
                            bl: { x: snapQuad.bl.x + safeDx, y: snapQuad.bl.y + safeDy }
                        }
                    })
                }));
                return;
            }

            const nx = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
            const ny = Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100));
            setCropMap((prev) => {
                const cur = prev[activePage] || DEFAULT_CROP_BOX;
                const baseQ = cur.quad || IDENTITY_QUAD;
                return {
                    ...prev,
                    [activePage]: normalizeCropBox({
                        mode: 'perspective',
                        quad: { ...baseQ, [cornerKey]: { x: nx, y: ny } }
                    })
                };
            });
        };

        if (cornerKey !== 'move') {
            updateAt(e.clientX, e.clientY);
        }

        const onMove = (ev) => updateAt(ev.clientX, ev.clientY);
        const onUp = () => {
            setDragHandle(null);
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            window.removeEventListener('pointercancel', onUp);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
    };

    const triggerBlobDownload = (url, fileName) => {
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const handleExportCroppedPdf = async () => {
        if (!fileBytes || !numPages) return;
        setProcessing(true);
        setAutoStatus('Cropping PDF pages...');
        setError(null);

        try {
            const srcPdf = await loadEditablePdfDoc(fileBytes.slice(), file?.name || 'this PDF');
            const outPdf = await PDFDocument.create();
            const srcPageCount = srcPdf.getPageCount();
            let croppedCount = 0;
            let searchFont = null;

            for (let i = 0; i < srcPageCount; i++) {
                const pageNum = i + 1;
                const crop = cropMap[pageNum];

                if (isPerspectiveCropActive(crop) && pdfDocRef.current) {
                    setAutoStatus(`Deskewing page ${pageNum}/${srcPageCount}...`);
                    const pdfjsPage = await pdfDocRef.current.getPage(pageNum);
                    const baseVp = pdfjsPage.getViewport({ scale: 1 });
                    const hiScale = Math.min(4.5, Math.max(2.2, 3000 / Math.max(baseVp.width, baseVp.height)));
                    const vp = pdfjsPage.getViewport({ scale: hiScale });

                    const workCanvas = document.createElement('canvas');
                    workCanvas.width = Math.max(24, Math.floor(vp.width));
                    workCanvas.height = Math.max(24, Math.floor(vp.height));
                    const workCtx = workCanvas.getContext('2d', { willReadFrequently: true, alpha: false });
                    workCtx.fillStyle = '#ffffff';
                    workCtx.fillRect(0, 0, workCanvas.width, workCanvas.height);
                    await pdfjsPage.render({ canvasContext: workCtx, viewport: vp }).promise;

                    const { data } = workCtx.getImageData(0, 0, workCanvas.width, workCanvas.height);
                    const warped = warpRgbaPerspective(data, workCanvas.width, workCanvas.height, crop.quad, null, 3000);

                    const rectCanvas = document.createElement('canvas');
                    rectCanvas.width = warped.width;
                    rectCanvas.height = warped.height;
                    const rectCtx = rectCanvas.getContext('2d', { alpha: false });
                    const imgData = rectCtx.createImageData(warped.width, warped.height);
                    imgData.data.set(warped.data);
                    rectCtx.putImageData(imgData, 0, 0);

                    const pngBlob = await new Promise((resolve, reject) => {
                        rectCanvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encode failed'))), 'image/png');
                    });
                    const embedded = await outPdf.embedPng(await pngBlob.arrayBuffer());
                    const bbox = quadToBoundingBox(crop.quad);
                    const targetPtW = Math.max(72, baseVp.width * (bbox.w / 100));
                    const aspect = embedded.height / Math.max(1, embedded.width);
                    const outPage = outPdf.addPage([targetPtW, targetPtW * aspect]);
                    outPage.drawImage(embedded, { x: 0, y: 0, width: targetPtW, height: targetPtW * aspect });

                    // Preserve selectable PDF text invisibly when original page contained text
                    try {
                        const textContent = await pdfjsPage.getTextContent();
                        const textStr = (textContent?.items || [])
                            .map((item) => item?.str || '')
                            .join(' ')
                            .replace(/[^\x20-\x7E\n]/g, ' ')
                            .replace(/\s{2,}/g, ' ')
                            .trim();
                        if (textStr) {
                            if (!searchFont) searchFont = await outPdf.embedFont(StandardFonts.Helvetica);
                            outPage.drawText(textStr.slice(0, 600), {
                                x: 18,
                                y: 20,
                                size: 8,
                                font: searchFont,
                                color: rgb(0, 0, 0),
                                opacity: 0
                            });
                        }
                    } catch {
                        // Skip optional invisible text preservation if font/encoding fails
                    }
                    croppedCount++;
                    continue;
                }

                const [copiedPage] = await outPdf.copyPages(srcPdf, [i]);
                if (crop && isCustomCropBox(crop)) {
                    const rectCrop = crop.mode === 'perspective' && crop.quad ? quadToBoundingBox(crop.quad) : crop;
                    const viewBox = copiedPage.getCropBox() || copiedPage.getMediaBox();
                    const rotAngle = copiedPage.getRotation()?.angle || 0;
                    const targetRect = computePdfCropBoxRect(viewBox, rotAngle, rectCrop);

                    copiedPage.setCropBox(targetRect.x, targetRect.y, targetRect.width, targetRect.height);
                    copiedPage.setTrimBox(targetRect.x, targetRect.y, targetRect.width, targetRect.height);
                    croppedCount++;
                }
                outPdf.addPage(copiedPage);
            }

            const outBytes = await outPdf.save();
            const blob = new Blob([outBytes], { type: 'application/pdf' });
            const finalName = buildCroppedOutputFilename(outputName || file?.name);

            revokeResultUrl();
            const url = URL.createObjectURL(blob);
            resultUrlRef.current = url;
            triggerBlobDownload(url, finalName);

            setCropResult({
                fileName: finalName,
                totalPages: srcPageCount,
                croppedCount,
                sizeBytes: blob.size,
                blob
            });
            setSuccess('Cropped PDF downloaded!');
            setTimeout(() => setSuccess(null), 2400);
        } catch (err) {
            console.error('PDF crop export error:', err);
            setError('Failed to export cropped PDF.');
        } finally {
            setProcessing(false);
            setAutoStatus('');
        }
    };

    const chainTools = useMemo(() => getChainTargets('pdf-crop', 1), []);

    const handleSendToTool = (tool) => {
        if (!cropResult?.blob || handoffBusyId) return;
        setHandoffBusyId(tool.id);
        try {
            const outFile = new File([cropResult.blob], cropResult.fileName, {
                type: 'application/pdf',
                lastModified: Date.now()
            });
            setHandoffFiles([outFile], 'pdf-crop');
            navigate(`${tool.route}?handoff=1`);
        } catch (err) {
            setError(err.message || 'Could not pass cropped PDF to next tool.');
        } finally {
            setHandoffBusyId(null);
        }
    };

    const resetSession = () => {
        loadSessionRef.current += 1;
        if (renderTaskRef.current) {
            try { renderTaskRef.current.cancel(); } catch { /* ignore */ }
        }
        if (pdfDocRef.current) {
            pdfDocRef.current.destroy?.().catch?.(() => {});
            pdfDocRef.current = null;
        }
        revokeResultUrl();
        revokeThumbUrls();
        setFile(null);
        setFileBytes(null);
        setNumPages(0);
        setActivePage(1);
        setPageThumbnails({});
        setCropMap({});
        setCropResult(null);
        setPreviewDeskewUrl(null);
        setStageReady(false);
        setOutputName('');
        setAutoStatus('');
        setError(null);
        setSuccess(null);
    };

    const croppedPagesCount = Object.values(cropMap).filter(isCustomCropBox).length;

    return (
        <main className="container pop-in pdf-crop-container">
            <SEO
                title="Crop PDF Pages Online Free - Auto Boundary Trim"
                description="Automatically trim white margins, dark scan borders, or custom areas on any PDF page privately in your browser."
                canonicalPath="/workspace/pdf-crop"
                structuredData={buildToolStructuredData({
                    name: 'Crop PDF Pages Online Free',
                    description: 'Automatically detect content boundaries and crop PDF pages locally in your browser.',
                    path: '/workspace/pdf-crop'
                })}
            />

            <header className="pcr-header">
                <div className="pcr-header-left">
                    <button
                        type="button"
                        onClick={() => navigate('/workspace')}
                        className="pcr-bare-back-btn"
                        aria-label="Back to workspace"
                    >
                        <ChevronLeft size={20} strokeWidth={2.1} />
                    </button>
                    <div className="pcr-header-brand">
                        <Crop size={17} strokeWidth={2} className="pcr-brand-icon" />
                        <h1 className="pcr-title">Crop PDF</h1>
                    </div>
                </div>

                {file && (
                    <button
                        type="button"
                        onClick={resetSession}
                        className="pcr-bare-clear-btn"
                    >
                        <X size={14} strokeWidth={2.1} />
                        <span>{cropResult ? 'New PDF' : 'Clear'}</span>
                    </button>
                )}
            </header>

            <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileUpload}
                accept=".pdf,application/pdf"
                style={{ display: 'none' }}
            />

            {cropResult ? (
                <section className="pcr-complete-wrap">
                    <div className="pcr-complete-card">
                        <div className="pcr-complete-badge">
                            <Check size={13} strokeWidth={2.4} />
                            <span>Ready</span>
                        </div>
                        <h2 className="pcr-complete-heading">Cropped PDF Saved</h2>

                        <div className="pcr-final-file-well">
                            <div className="pcr-final-file-row">
                                <div className="pcr-final-thumb">
                                    <Crop size={18} />
                                </div>
                                <div className="pcr-final-meta-col">
                                    <p className="pcr-final-filename">{cropResult.fileName}</p>
                                    <p className="pcr-final-specs">
                                        {cropResult.totalPages}p · {cropResult.croppedCount} cropped · {formatBytesCompact(cropResult.sizeBytes)}
                                    </p>
                                </div>
                            </div>
                        </div>

                        <div className="pcr-complete-actions">
                            <button
                                type="button"
                                onClick={() => resultUrlRef.current && triggerBlobDownload(resultUrlRef.current, cropResult.fileName)}
                                className="pcr-export-btn"
                            >
                                <Download size={15} />
                                <span>Download Again</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setCropResult(null)}
                                className="pcr-secondary-btn"
                            >
                                <ChevronLeft size={14} />
                                <span>Adjust Crop</span>
                            </button>
                        </div>
                    </div>

                    <div className="pcr-other-tools">
                        <h3>Other Tools</h3>
                        <div className="pcr-other-grid">
                            {chainTools.map((tool) => {
                                const meta = TOOL_CARD_META[tool.id] || { icon: FileText, desc: 'Continue' };
                                const ToolIcon = meta.icon;
                                return (
                                    <button
                                        key={tool.id}
                                        type="button"
                                        onClick={() => handleSendToTool(tool)}
                                        className="pcr-other-card"
                                    >
                                        <span className="pcr-other-icon"><ToolIcon size={15} /></span>
                                        <span className="pcr-other-text">
                                            <strong>{tool.label}</strong>
                                            <span>{meta.desc}</span>
                                        </span>
                                        <ArrowRight size={13} className="pcr-other-arrow" />
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </section>
            ) : !file ? (
                <section className="pcr-empty-wrap">
                    <div
                        className={`pcr-dropzone ${isDraggingOver ? 'is-dragging' : ''}`}
                        onDragOver={(e) => { e.preventDefault(); setIsDraggingOver(true); }}
                        onDragLeave={() => setIsDraggingOver(false)}
                        onDrop={(e) => {
                            e.preventDefault();
                            setIsDraggingOver(false);
                            const dropped = e.dataTransfer?.files?.[0];
                            if (dropped) loadPdfFile(dropped);
                        }}
                        onClick={() => fileInputRef.current?.click()}
                    >
                        <div className="pcr-hero-emblem" aria-hidden="true">
                            <div className="pcr-sheet-card back" />
                            <div className="pcr-sheet-card front" />
                            <div className="pcr-drop-icon">
                                <Crop size={21} strokeWidth={2} />
                            </div>
                        </div>

                        <h2 className="pcr-drop-title">Drop PDF or <span>browse</span></h2>
                        <p className="pcr-drop-sub">Auto boundary trim &amp; custom page margins</p>

                        <button type="button" className="pcr-export-btn pcr-pick-btn">
                            <Upload size={15} />
                            <span>Select PDF</span>
                        </button>
                    </div>

                    <div className="pcr-capabilities">
                        <div className="pcr-cap-pill">
                            <Sparkles size={13} className="is-teal" />
                            <span>Auto Boundary</span>
                        </div>
                        <div className="pcr-cap-pill">
                            <Layers size={13} className="is-teal" />
                            <span>All / Per Page</span>
                        </div>
                        <div className="pcr-cap-pill">
                            <Check size={13} className="is-teal" />
                            <span>100% Local</span>
                        </div>
                    </div>
                </section>
            ) : (
                <section className="pcr-studio">
                    {/* Horizontal Page Thumbnail Strip */}
                    {numPages > 1 && (
                        <div className="pcr-thumbs-well">
                            <div className="pcr-thumbs-track">
                                {Array.from({ length: numPages }, (_, idx) => {
                                    const pageNum = idx + 1;
                                    const isActive = pageNum === activePage;
                                    const hasCrop = isCustomCropBox(cropMap[pageNum]);
                                    return (
                                        <button
                                            key={pageNum}
                                            type="button"
                                            onClick={() => {
                                                setPreviewDeskewUrl(null);
                                                setActivePage(pageNum);
                                            }}
                                            className={`pcr-thumb-card ${isActive ? 'active' : ''}`}
                                        >
                                            <div className={`pcr-thumb-img-box ${!pageThumbnails[pageNum] ? 'is-loading' : ''}`}>
                                                {pageThumbnails[pageNum] ? (
                                                    <img
                                                        src={pageThumbnails[pageNum]}
                                                        alt={`Page ${pageNum}`}
                                                        className="pcr-thumb-img-reveal"
                                                    />
                                                ) : (
                                                    <div
                                                        className="pcr-thumb-shimmer-card"
                                                        style={{ '--stagger-delay': `${(idx % 8) * 85}ms` }}
                                                    >
                                                        <span className="pcr-thumb-line l1" />
                                                        <span className="pcr-thumb-line l2" />
                                                        <span className="pcr-thumb-line l3" />
                                                        <span className="pcr-thumb-placeholder">P{pageNum}</span>
                                                    </div>
                                                )}
                                                {hasCrop && <span className="pcr-cropped-dot" title="Cropped" />}
                                            </div>
                                            <span className="pcr-thumb-label">P{pageNum}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    <div className="pcr-workspace-grid">
                        {/* Interactive Canvas & 8-Handle Crop Stage */}
                        <div className="pcr-stage-well">
                            {loadingPdf ? (
                                <div className="pcr-scan-loader" role="status" aria-live="polite">
                                    <div className="pcr-scan-stage">
                                        <div className="pcr-scan-back-sheet" aria-hidden="true" />
                                        <div className="pcr-scan-sheet">
                                            <span className="pcr-scan-corner tl" />
                                            <span className="pcr-scan-corner tr" />
                                            <span className="pcr-scan-corner br" />
                                            <span className="pcr-scan-corner bl" />
                                            <div className="pcr-scan-lines" aria-hidden="true">
                                                <span className="pcr-sline w-65" />
                                                <span className="pcr-sline w-90" />
                                                <span className="pcr-sline w-85" />
                                                <span className="pcr-sline w-70" />
                                                <span className="pcr-sline w-80" />
                                                <span className="pcr-sline w-45" />
                                            </div>
                                            <div className="pcr-laser-beam" aria-hidden="true" />
                                        </div>
                                    </div>
                                    <div className="pcr-scan-status-pill">
                                        <span className="pcr-pulse-dot" />
                                        <span>{autoStatus || 'Preparing page preview...'}</span>
                                    </div>
                                </div>
                            ) : previewDeskewUrl ? (
                                <div className="pcr-deskew-preview-wrap">
                                    <img src={previewDeskewUrl} alt="Perspective straightened preview" className="pcr-deskew-preview-img" />
                                    <button
                                        type="button"
                                        onClick={() => setPreviewDeskewUrl(null)}
                                        className="pcr-preview-back-pill"
                                    >
                                        <ChevronLeft size={13} /> Edit Corners
                                    </button>
                                </div>
                            ) : (
                                <div className={`pcr-canvas-holder ${isPageRendering ? 'is-rendering' : 'is-ready'}`} ref={stageRef}>
                                    <canvas ref={stageCanvasRef} className="pcr-stage-canvas" />
                                    {isPageRendering && (
                                        <div className="pcr-page-render-curtain" aria-hidden="true">
                                            <div className="pcr-curtain-sweep" />
                                            <span className="pcr-curtain-tag">Page {activePage}...</span>
                                        </div>
                                    )}
                                    {stageReady && !isPageRendering && currentCrop.quad && (
                                        (() => {
                                            const q = currentCrop.quad;
                                            const lerp = (a, b, t) => ({
                                                x: a.x + (b.x - a.x) * t,
                                                y: a.y + (b.y - a.y) * t
                                            });
                                            const h1a = lerp(q.tl, q.bl, 0.333);
                                            const h1b = lerp(q.tr, q.br, 0.333);
                                            const h2a = lerp(q.tl, q.bl, 0.667);
                                            const h2b = lerp(q.tr, q.br, 0.667);
                                            const v1a = lerp(q.tl, q.tr, 0.333);
                                            const v1b = lerp(q.bl, q.br, 0.333);
                                            const v2a = lerp(q.tl, q.tr, 0.667);
                                            const v2b = lerp(q.bl, q.br, 0.667);
                                            return (
                                                <div className="pcr-quad-overlay">
                                                    <svg className="pcr-quad-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
                                                        <path
                                                            className="pcr-quad-mask"
                                                            fillRule="evenodd"
                                                            d={`M 0 0 H 100 V 100 H 0 Z M ${q.tl.x} ${q.tl.y} L ${q.tr.x} ${q.tr.y} L ${q.br.x} ${q.br.y} L ${q.bl.x} ${q.bl.y} Z`}
                                                        />
                                                        <line x1={h1a.x} y1={h1a.y} x2={h1b.x} y2={h1b.y} className="pcr-quad-grid" />
                                                        <line x1={h2a.x} y1={h2a.y} x2={h2b.x} y2={h2b.y} className="pcr-quad-grid" />
                                                        <line x1={v1a.x} y1={v1a.y} x2={v1b.x} y2={v1b.y} className="pcr-quad-grid" />
                                                        <line x1={v2a.x} y1={v2a.y} x2={v2b.x} y2={v2b.y} className="pcr-quad-grid" />
                                                        <polygon
                                                            className="pcr-quad-poly"
                                                            points={`${q.tl.x},${q.tl.y} ${q.tr.x},${q.tr.y} ${q.br.x},${q.br.y} ${q.bl.x},${q.bl.y}`}
                                                            onPointerDown={startDragPerspectiveCorner('move')}
                                                        />
                                                    </svg>
                                                    {['tl', 'tr', 'br', 'bl'].map((cornerKey) => (
                                                        <button
                                                            key={cornerKey}
                                                            type="button"
                                                            className={`pcr-corner-pin ${dragHandle === cornerKey ? 'is-dragging' : ''}`}
                                                            style={{ left: `${q[cornerKey].x}%`, top: `${q[cornerKey].y}%` }}
                                                            onPointerDown={startDragPerspectiveCorner(cornerKey)}
                                                            aria-label={`Drag ${cornerKey.toUpperCase()} perspective corner`}
                                                        />
                                                    ))}
                                                </div>
                                            );
                                        })()
                                    )}
                                </div>
                            )}

                            <div className="pcr-stage-footer">
                                {numPages > 1 && !loadingPdf && (
                                    <div className="pcr-page-nav">
                                        <button
                                            type="button"
                                            disabled={activePage <= 1}
                                            onClick={() => {
                                                setPreviewDeskewUrl(null);
                                                setActivePage((p) => Math.max(1, p - 1));
                                            }}
                                            className="pcr-nav-pill"
                                        >
                                            <ChevronLeft size={14} /> Prev
                                        </button>
                                        <span className="pcr-page-indicator">
                                            Page {activePage} / {numPages}
                                        </span>
                                        <button
                                            type="button"
                                            disabled={activePage >= numPages}
                                            onClick={() => {
                                                setPreviewDeskewUrl(null);
                                                setActivePage((p) => Math.min(numPages, p + 1));
                                            }}
                                            className="pcr-nav-pill"
                                        >
                                            Next <ChevronRight size={14} />
                                        </button>
                                    </div>
                                )}
                                {currentCrop.mode === 'perspective' && !loadingPdf && stageReady && (
                                    <button
                                        type="button"
                                        onClick={handleToggleDeskewPreview}
                                        className={`pcr-nav-pill ${previewDeskewUrl ? 'is-active' : ''}`}
                                    >
                                        <Eye size={13} />
                                        <span>{previewDeskewUrl ? 'Edit Corners' : 'Preview Straight'}</span>
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* Sidebar Controls */}
                        <aside className="pcr-sidebar">
                            <div className="pcr-sidebar-card">
                                <div className="pcr-side-head">
                                    <div>
                                        <h3>Crop Setup</h3>
                                        <p className="pcr-side-sub">
                                            Keeping {Math.round(currentCrop.w)}% × {Math.round(currentCrop.h)}% · Page {activePage}
                                        </p>
                                    </div>
                                    <span className="pcr-side-badge">
                                        {croppedPagesCount}/{numPages} edited
                                    </span>
                                </div>

                                {autoStatus && (
                                    <div className="pcr-inline-progress">
                                        <RotateCw size={12} className="spin" />
                                        <span>{autoStatus}</span>
                                    </div>
                                )}

                                <div className="pcr-section-box">
                                    <div className="pcr-label-row">
                                        <span className="pcr-label">Actions</span>
                                        {numPages > 1 && croppedPagesCount > 0 && (
                                            <button type="button" className="pcr-inline-link" onClick={handleResetAll}>
                                                Reset all
                                            </button>
                                        )}
                                    </div>
                                    <div className="pcr-nudge-row">
                                        <button
                                            type="button"
                                            onClick={handleToggleDeskewPreview}
                                            disabled={loadingPdf || !stageReady}
                                            className={`pcr-tool-btn ${previewDeskewUrl ? 'active' : ''}`}
                                        >
                                            <Eye size={13} />
                                            <span>{previewDeskewUrl ? 'Edit' : 'Preview Straight'}</span>
                                        </button>
                                        {numPages > 1 && (
                                            <button
                                                type="button"
                                                className="pcr-tool-btn"
                                                onClick={handleApplyToAll}
                                                disabled={loadingPdf || processing}
                                            >
                                                <Copy size={12} />
                                                <span>Apply All</span>
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            className="pcr-tool-btn"
                                            onClick={handleResetPage}
                                            disabled={loadingPdf || !isCustomCropBox(currentCrop)}
                                        >
                                            <RotateCcw size={12} />
                                            <span>Reset</span>
                                        </button>
                                    </div>
                                </div>

                                <div className="pcr-field-group">
                                    <label htmlFor="pcr-output-name" className="pcr-label">Save as</label>
                                    <div className="pcr-filename-row">
                                        <input
                                            id="pcr-output-name"
                                            type="text"
                                            value={outputName}
                                            onChange={(e) => setOutputName(e.target.value)}
                                            className="pcr-filename-input"
                                            placeholder="document"
                                        />
                                        <span className="pcr-ext-badge">_cropped.pdf</span>
                                    </div>
                                </div>

                                <button
                                    type="button"
                                    onClick={handleExportCroppedPdf}
                                    disabled={loadingPdf || processing || !fileBytes}
                                    className="pcr-export-btn"
                                >
                                    {processing ? (
                                        <>
                                            <RotateCw size={15} className="spin" />
                                            <span>{autoStatus || 'Cropping...'}</span>
                                        </>
                                    ) : (
                                        <>
                                            <Download size={15} />
                                            <span>Crop &amp; Download</span>
                                        </>
                                    )}
                                </button>
                            </div>
                        </aside>
                    </div>
                </section>
            )}

            {error && createPortal(
                <div className="pcr-toast error">
                    <AlertCircle size={17} color="#f43f5e" />
                    <span>{error}</span>
                    <button type="button" onClick={() => setError(null)} className="pcr-toast-close"><X size={15} /></button>
                </div>,
                document.body
            )}

            {success && createPortal(
                <div className="pcr-toast success">
                    <Check size={16} color="#ffffff" />
                    <span>{success}</span>
                </div>,
                document.body
            )}

            <style>{`
                /* Crop PDF - Teal Depth UI Palette */
                .pdf-crop-container {
                    width: 100% !important;
                    max-width: 100% !important;
                    padding-left: clamp(1rem, 2.5vw, 2.25rem);
                    padding-right: clamp(1rem, 2.5vw, 2.25rem);
                    min-height: 100vh;
                    min-height: 100svh;
                    display: flex;
                    flex-direction: column;
                    padding-top: 0.75rem;
                    padding-bottom: 3.5rem;
                    --pcr-depth-card: 0 10px 26px -14px rgba(15, 23, 42, 0.14), 0 4px 12px -6px rgba(13, 148, 136, 0.16), inset 0 1px 0 #ffffff;
                    --pcr-depth-inset: inset 0 4px 10px rgba(13, 148, 136, 0.1), inset 0 -1px 0 rgba(255, 255, 255, 0.88);
                }

                .pcr-header {
                    position: sticky; top: 0; z-index: 40; display: flex; align-items: center; justify-content: space-between;
                    gap: 0.75rem; padding: 0.45rem 0 0.75rem; margin-bottom: 0.85rem;
                    background: linear-gradient(180deg, rgba(248, 250, 252, 0.96) 72%, rgba(248, 250, 252, 0) 100%);
                    backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
                }
                .pcr-header-left { display: flex; align-items: center; gap: 0.5rem; min-width: 0; }
                .pcr-bare-back-btn {
                    width: 30px; height: 30px; padding: 0; border: none; border-radius: 999px; background: transparent;
                    color: #334155; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
                }
                .pcr-bare-back-btn:hover { color: #0d9488; transform: translateX(-1px); }
                .pcr-header-brand { display: inline-flex; align-items: center; gap: 0.45rem; }
                .pcr-brand-icon { color: #0d9488; flex-shrink: 0; }
                .pcr-title { font-size: 1.05rem; font-weight: 550; color: #0f172a; margin: 0; letter-spacing: -0.015em; }
                .pcr-bare-clear-btn {
                    display: inline-flex; align-items: center; gap: 0.28rem; padding: 0.25rem 0.2rem; border: none;
                    background: transparent; color: #0d9488; font-size: 0.78rem; font-weight: 500; cursor: pointer;
                }

                /* Empty Upload Hero */
                .pcr-empty-wrap { width: 100%; max-width: 680px; margin: auto; display: flex; flex-direction: column; gap: 1rem; }
                .pcr-dropzone {
                    position: relative; border: 1.5px dashed rgba(13, 148, 136, 0.36); border-radius: 22px;
                    background: linear-gradient(135deg, rgb(240, 253, 250) 0%, rgb(204, 251, 241) 52%, rgb(224, 250, 245) 100%);
                    display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center;
                    padding: 1.65rem 1.25rem; box-shadow: var(--pcr-depth-inset), 0 12px 26px -16px rgba(13, 148, 136, 0.24);
                    cursor: pointer; transition: transform 0.22s ease, border-color 0.2s ease; overflow: hidden;
                }
                .pcr-dropzone.is-dragging { transform: translateY(-2px); border-color: #0d9488; }
                .pcr-hero-emblem { position: relative; width: 78px; height: 48px; display: flex; align-items: center; justify-content: center; margin-bottom: 0.7rem; }
                .pcr-sheet-card {
                    position: absolute; width: 32px; height: 38px; border-radius: 6px; background: #ffffff;
                    border: 1px solid rgba(13, 148, 136, 0.22); box-shadow: 0 6px 14px -6px rgba(15, 23, 42, 0.16);
                }
                .pcr-sheet-card.back { transform: translate(-18px, 3px) rotate(-13deg); opacity: 0.9; }
                .pcr-sheet-card.front { transform: translate(18px, 3px) rotate(13deg); opacity: 0.94; }
                .pcr-drop-icon {
                    position: relative; z-index: 2; width: 44px; height: 44px; border-radius: 13px;
                    background: linear-gradient(135deg, #14b8a6 0%, #0d9488 100%); color: #ffffff;
                    border: 1px solid rgba(255, 255, 255, 0.35);
                    box-shadow: 0 8px 18px -6px rgba(13, 148, 136, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.32);
                    display: flex; align-items: center; justify-content: center;
                }
                .pcr-drop-title { margin: 0 0 0.2rem; font-size: 1rem; font-weight: 550; color: #0f172a; }
                .pcr-drop-title span { color: #0d9488; }
                .pcr-drop-sub { margin: 0 0 1.05rem; font-size: 0.78rem; color: #475569; }
                .pcr-pick-btn { width: auto !important; min-width: 160px; padding: 0.66rem 1.25rem !important; }

                .pcr-capabilities { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.5rem; width: 100%; }
                .pcr-cap-pill {
                    display: inline-flex; align-items: center; justify-content: center; gap: 0.35rem; padding: 0.42rem 0.55rem;
                    background: linear-gradient(180deg, #ffffff 0%, rgb(240, 253, 250) 100%);
                    border: 1px solid rgba(13, 148, 136, 0.16); border-radius: 999px;
                    font-size: 0.72rem; font-weight: 500; color: #334155; white-space: nowrap;
                }
                .pcr-cap-pill .is-teal { color: #0d9488; flex-shrink: 0; }

                /* Crop Studio */
                .pcr-studio { width: 100%; display: flex; flex-direction: column; gap: 0.9rem; }
                .pcr-thumbs-well {
                    background: linear-gradient(135deg, rgb(240, 253, 250) 0%, rgb(204, 251, 241) 100%);
                    border: 1.5px solid rgba(13, 148, 136, 0.18); border-radius: 16px; padding: 0.55rem;
                    box-shadow: var(--pcr-depth-inset); overflow-x: auto; scrollbar-width: thin;
                }
                .pcr-thumbs-track { display: flex; flex-direction: row; flex-wrap: nowrap; gap: 0.55rem; width: max-content; }
                .pcr-thumb-card {
                    flex: 0 0 70px; width: 70px; background: #ffffff; border: 1.5px solid rgba(15, 23, 42, 0.08);
                    padding: 0.25rem; display: flex; flex-direction: column; align-items: center; gap: 0.2rem;
                    cursor: pointer; transition: all 0.15s ease;
                }
                .pcr-thumb-card.active { border-color: #0d9488; box-shadow: 0 0 0 2px rgba(13, 148, 136, 0.22); }
                .pcr-thumb-img-box {
                    position: relative; width: 100%; height: 74px; background: #f8fafc;
                    display: flex; align-items: center; justify-content: center; overflow: hidden;
                }
                .pcr-thumb-img-box img { max-width: 100%; max-height: 100%; object-fit: contain; display: block; }
                .pcr-thumb-img-reveal { animation: pcrThumbFadeIn 0.3s cubic-bezier(0.22, 1, 0.36, 1) both; }
                .pcr-thumb-shimmer-card {
                    position: relative; width: 100%; height: 100%; padding: 10px 8px;
                    display: flex; flex-direction: column; justify-content: center; gap: 6px;
                    background: linear-gradient(160deg, #f8fafc 0%, #f0fdfa 100%);
                    overflow: hidden;
                }
                .pcr-thumb-shimmer-card::after {
                    content: ''; position: absolute; inset: 0;
                    background: linear-gradient(110deg, transparent 22%, rgba(20, 184, 166, 0.16) 50%, transparent 78%);
                    transform: translateX(-120%);
                    animation: pcrWaveShimmer 1.35s ease-in-out infinite;
                    animation-delay: var(--stagger-delay, 0ms);
                }
                .pcr-thumb-line { display: block; height: 4px; border-radius: 99px; background: rgba(13, 148, 136, 0.14); }
                .pcr-thumb-line.l1 { width: 68%; }
                .pcr-thumb-line.l2 { width: 92%; }
                .pcr-thumb-line.l3 { width: 54%; }
                .pcr-thumb-placeholder {
                    position: relative; z-index: 1; align-self: center; margin-top: 2px;
                    font-size: 0.63rem; color: #0d9488; opacity: 0.72; font-weight: 600;
                }
                .pcr-cropped-dot {
                    position: absolute; top: 4px; right: 4px; width: 7px; height: 7px; border-radius: 50%;
                    background: #14b8a6; box-shadow: 0 0 0 2px #ffffff;
                }
                .pcr-thumb-label { font-size: 0.65rem; font-weight: 600; color: #475569; }

                .pcr-workspace-grid { display: grid; grid-template-columns: 1fr; gap: 1.1rem; align-items: start; width: 100%; }
                @media (min-width: 880px) {
                    .pcr-workspace-grid { grid-template-columns: minmax(0, 1fr) 315px; }
                }

                .pcr-stage-well {
                    background: linear-gradient(135deg, rgb(240, 253, 250) 0%, rgb(204, 251, 241) 55%, rgb(224, 250, 245) 100%);
                    border: 1.5px solid rgba(13, 148, 136, 0.2); border-radius: 20px;
                    padding: clamp(0.75rem, 2vw, 1.3rem); box-shadow: var(--pcr-depth-inset);
                    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.8rem;
                    min-height: clamp(280px, 58vh, 560px); overflow: hidden;
                }
                .pcr-scan-loader {
                    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1rem;
                    padding: 1rem 0;
                }
                .pcr-scan-stage {
                    position: relative; width: 132px; height: 172px;
                    display: flex; align-items: center; justify-content: center;
                }
                .pcr-scan-back-sheet {
                    position: absolute; inset: 6px 4px 2px 10px; border-radius: 12px;
                    background: rgba(255, 255, 255, 0.58); border: 1px solid rgba(13, 148, 136, 0.14);
                    transform: rotate(3.5deg);
                    animation: pcrBackSheetFloat 2.4s ease-in-out infinite;
                }
                .pcr-scan-sheet {
                    position: relative; width: 118px; height: 158px; border-radius: 12px;
                    background: linear-gradient(180deg, #ffffff 0%, #f0fdfa 100%);
                    border: 1px solid rgba(13, 148, 136, 0.22);
                    box-shadow: 0 14px 28px -12px rgba(13, 148, 136, 0.28), inset 0 1px 0 #ffffff;
                    padding: 20px 14px; overflow: hidden;
                    animation: pcrSheetFloat 2.4s ease-in-out infinite;
                }
                .pcr-scan-lines { display: flex; flex-direction: column; gap: 9px; }
                .pcr-sline {
                    display: block; height: 6px; border-radius: 99px;
                    background: linear-gradient(90deg, rgba(13, 148, 136, 0.12) 0%, rgba(20, 184, 166, 0.22) 100%);
                }
                .pcr-sline.w-65 { width: 65%; }
                .pcr-sline.w-90 { width: 92%; }
                .pcr-sline.w-85 { width: 84%; }
                .pcr-sline.w-70 { width: 70%; }
                .pcr-sline.w-80 { width: 78%; }
                .pcr-sline.w-45 { width: 45%; }

                .pcr-scan-corner {
                    position: absolute; width: 13px; height: 13px; border-color: #0d9488; border-style: solid;
                    border-width: 0; pointer-events: none; z-index: 2;
                    animation: pcrCornerLock 1.7s cubic-bezier(0.4, 0, 0.2, 1) infinite;
                }
                .pcr-scan-corner.tl { top: 8px; left: 8px; border-top-width: 2.5px; border-left-width: 2.5px; border-top-left-radius: 4px; --cx: 3px; --cy: 3px; }
                .pcr-scan-corner.tr { top: 8px; right: 8px; border-top-width: 2.5px; border-right-width: 2.5px; border-top-right-radius: 4px; --cx: -3px; --cy: 3px; }
                .pcr-scan-corner.br { bottom: 8px; right: 8px; border-bottom-width: 2.5px; border-right-width: 2.5px; border-bottom-right-radius: 4px; --cx: -3px; --cy: -3px; }
                .pcr-scan-corner.bl { bottom: 8px; left: 8px; border-bottom-width: 2.5px; border-left-width: 2.5px; border-bottom-left-radius: 4px; --cx: 3px; --cy: -3px; }

                .pcr-laser-beam {
                    position: absolute; left: 0; right: 0; top: 0; height: 28px; pointer-events: none;
                    background: linear-gradient(180deg, rgba(20, 184, 166, 0) 0%, rgba(20, 184, 166, 0.22) 72%, rgba(13, 148, 136, 0.72) 100%);
                    border-bottom: 2px solid #0d9488;
                    animation: pcrLaserSweep 1.7s cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite;
                }
                .pcr-scan-status-pill {
                    display: inline-flex; align-items: center; gap: 0.45rem;
                    padding: 0.36rem 0.8rem; border-radius: 999px;
                    background: rgba(255, 255, 255, 0.88); border: 1px solid rgba(13, 148, 136, 0.2);
                    box-shadow: 0 6px 16px -8px rgba(13, 148, 136, 0.28);
                    color: #0f766e; font-size: 0.76rem; font-weight: 550;
                }
                .pcr-pulse-dot {
                    width: 7px; height: 7px; border-radius: 50%; background: #14b8a6;
                    animation: pcrPulseDot 1.2s ease-in-out infinite;
                }

                .pcr-canvas-holder {
                    position: relative; display: inline-flex; max-width: 100%; overflow: visible;
                    background: #ffffff; box-shadow: 0 12px 28px -8px rgba(15, 23, 42, 0.18); user-select: none;
                    transition: opacity 0.26s ease, transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
                }
                .pcr-canvas-holder.is-ready { animation: pcrCanvasReveal 0.3s cubic-bezier(0.22, 1, 0.36, 1) both; }
                .pcr-page-render-curtain {
                    position: absolute; inset: 0; z-index: 5;
                    display: flex; align-items: center; justify-content: center;
                    background: rgba(240, 253, 250, 0.72); backdrop-filter: blur(4px); overflow: hidden;
                }
                .pcr-curtain-sweep {
                    position: absolute; inset: 0;
                    background: linear-gradient(105deg, transparent 25%, rgba(20, 184, 166, 0.18) 50%, transparent 75%);
                    animation: pcrWaveShimmer 1.1s ease-in-out infinite;
                }
                .pcr-curtain-tag {
                    position: relative; z-index: 1; padding: 0.32rem 0.72rem; border-radius: 999px;
                    background: #ffffff; border: 1px solid rgba(13, 148, 136, 0.22);
                    color: #0d9488; font-size: 0.72rem; font-weight: 600;
                    box-shadow: 0 6px 14px -6px rgba(13, 148, 136, 0.26);
                }
                .pcr-stage-canvas { max-width: 100%; max-height: clamp(250px, 54vh, 520px); width: auto; height: auto; display: block; }
                .pcr-quad-overlay { position: absolute; inset: 0; pointer-events: none; }
                .pcr-quad-svg { width: 100%; height: 100%; display: block; overflow: hidden; }
                .pcr-quad-mask { fill: rgba(15, 23, 42, 0.44); pointer-events: none; }
                .pcr-quad-poly {
                    fill: rgba(20, 184, 166, 0.04); stroke: #14b8a6; stroke-width: 2;
                    vector-effect: non-scaling-stroke; cursor: move; pointer-events: auto;
                }
                .pcr-quad-grid {
                    stroke: rgba(20, 184, 166, 0.42); stroke-width: 1; vector-effect: non-scaling-stroke;
                    pointer-events: none;
                }
                .pcr-corner-pin {
                    position: absolute; width: 20px; height: 20px; border-radius: 50%; padding: 0;
                    background: #0d9488; border: 2.5px solid #ffffff;
                    box-shadow: 0 3px 10px rgba(15, 23, 42, 0.38); transform: translate(-50%, -50%);
                    pointer-events: auto; touch-action: none; cursor: grab;
                }
                .pcr-corner-pin.is-dragging { cursor: grabbing; transform: translate(-50%, -50%) scale(1.16); background: #14b8a6; }

                .pcr-deskew-preview-wrap {
                    position: relative; display: flex; flex-direction: column; align-items: center; gap: 0.65rem; max-width: 100%;
                }
                .pcr-deskew-preview-img {
                    max-width: 100%; max-height: clamp(250px, 54vh, 520px); object-fit: contain; display: block;
                    background: #ffffff; box-shadow: 0 12px 28px -8px rgba(15, 23, 42, 0.18);
                }
                .pcr-preview-back-pill {
                    display: inline-flex; align-items: center; gap: 0.25rem; border: 1px solid rgba(13, 148, 136, 0.28);
                    background: #ffffff; color: #0d9488; font-size: 0.72rem; font-weight: 550; padding: 0.34rem 0.75rem;
                    border-radius: 999px; cursor: pointer;
                }

                .pcr-stage-footer { display: flex; align-items: center; justify-content: center; gap: 0.65rem; flex-wrap: wrap; }
                .pcr-page-nav { display: inline-flex; align-items: center; gap: 0.55rem; }
                .pcr-nav-pill {
                    display: inline-flex; align-items: center; gap: 0.25rem; border: 1px solid rgba(15, 23, 42, 0.1);
                    background: #ffffff; color: #334155; font-size: 0.72rem; font-weight: 550; padding: 0.34rem 0.72rem;
                    border-radius: 999px; cursor: pointer;
                }
                .pcr-nav-pill.is-active {
                    background: linear-gradient(135deg, #14b8a6 0%, #0d9488 100%); color: #ffffff; border-color: transparent;
                }
                .pcr-nav-pill:disabled { opacity: 0.45; cursor: not-allowed; }
                .pcr-page-indicator { font-size: 0.74rem; font-weight: 600; color: #0f172a; }
                .pcr-mode-tabs { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.35rem; }

                /* Sidebar */
                .pcr-sidebar { min-width: 0; width: 100%; }
                .pcr-sidebar-card {
                    background: linear-gradient(180deg, #ffffff 0%, rgb(244, 253, 250) 100%);
                    border: 1px solid rgba(13, 148, 136, 0.16); border-radius: 20px; padding: 1.05rem;
                    box-shadow: var(--pcr-depth-card); display: flex; flex-direction: column; gap: 0.82rem;
                    position: sticky; top: 3.6rem;
                }
                .pcr-side-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 0.5rem; }
                .pcr-side-head h3 { margin: 0; font-size: 0.94rem; font-weight: 600; color: #0f172a; }
                .pcr-side-sub { margin: 0.14rem 0 0; font-size: 0.68rem; color: #64748b; }
                .pcr-side-badge {
                    font-size: 0.68rem; font-weight: 600; color: #0d9488; background: rgba(13, 148, 136, 0.1);
                    padding: 0.2rem 0.55rem; border-radius: 999px; white-space: nowrap;
                }
                .pcr-quality-pill {
                    display: inline-flex; align-items: center; gap: 0.32rem;
                    padding: 0.34rem 0.62rem; border-radius: 10px;
                    background: rgba(16, 185, 129, 0.09); border: 1px solid rgba(16, 185, 129, 0.22);
                    color: #047857; font-size: 0.69rem; font-weight: 550;
                }
                .pcr-section-box {
                    display: flex; flex-direction: column; gap: 0.42rem;
                    padding: 0.65rem; border-radius: 14px;
                    background: rgba(255, 255, 255, 0.85);
                    border: 1px solid rgba(15, 23, 42, 0.06);
                }
                .pcr-inline-progress {
                    display: inline-flex; align-items: center; gap: 0.4rem; padding: 0.36rem 0.65rem;
                    border-radius: 10px; background: rgb(240, 253, 250); border: 1px solid rgba(13, 148, 136, 0.22);
                    color: #0d9488; font-size: 0.71rem; font-weight: 550;
                }
                .pcr-pad-block { display: flex; flex-direction: column; gap: 0.35rem; }
                .pcr-label { font-size: 0.7rem; font-weight: 600; color: #334155; }
                .pcr-helper-note { margin: 0; font-size: 0.66rem; color: #64748b; line-height: 1.35; }
                .pcr-pad-pills { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.35rem; }
                .pcr-chip {
                    border: 1px solid rgba(15, 23, 42, 0.1); background: #ffffff; color: #475569;
                    font-size: 0.71rem; font-weight: 550; padding: 0.4rem 0.45rem; border-radius: 10px; cursor: pointer;
                }
                .pcr-chip-icon { display: inline-flex; align-items: center; justify-content: center; gap: 0.3rem; }
                .pcr-chip.active {
                    background: linear-gradient(135deg, #14b8a6 0%, #0d9488 100%); color: #ffffff; border-color: transparent;
                }
                .pcr-label-row { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
                .pcr-inline-link {
                    border: none; background: transparent; padding: 0; font-size: 0.67rem; font-weight: 550;
                    color: #0d9488; cursor: pointer; text-decoration: underline;
                }
                .pcr-action-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.4rem; }
                .pcr-action-grid.single { grid-template-columns: 1fr; }
                .pcr-nudge-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(76px, 1fr)); gap: 0.36rem; }
                .pcr-reset-row { display: flex; align-items: center; gap: 0.4rem; margin-top: 0.1rem; }
                .pcr-subtle-btn {
                    flex: 1; display: inline-flex; align-items: center; justify-content: center; gap: 0.28rem;
                    border: 1px dashed rgba(15, 23, 42, 0.15); background: transparent; color: #475569;
                    font-size: 0.69rem; font-weight: 550; padding: 0.38rem 0.5rem; border-radius: 9px; cursor: pointer;
                }
                .pcr-subtle-btn:hover:not(:disabled) { background: rgba(13, 148, 136, 0.06); color: #0d9488; border-color: rgba(13, 148, 136, 0.3); }
                .pcr-subtle-btn:disabled { opacity: 0.42; cursor: not-allowed; }
                .pcr-preview-btn { width: 100%; margin-top: 0.1rem; }
                .pcr-tool-btn {
                    display: inline-flex; align-items: center; justify-content: center; gap: 0.32rem;
                    border: 1px solid rgba(15, 23, 42, 0.1); background: #ffffff; color: #334155;
                    font-size: 0.71rem; font-weight: 550; padding: 0.48rem 0.42rem; border-radius: 10px; cursor: pointer;
                }
                .pcr-tool-btn.active {
                    background: linear-gradient(135deg, #14b8a6 0%, #0d9488 100%); color: #ffffff; border-color: transparent;
                }
                .pcr-tool-btn:disabled { opacity: 0.45; cursor: not-allowed; }
                .pcr-link-reset {
                    align-self: flex-start; border: none; background: transparent; padding: 0;
                    color: #0d9488; font-size: 0.71rem; font-weight: 500; cursor: pointer; text-decoration: underline;
                }
                .pcr-field-group { display: flex; flex-direction: column; gap: 0.32rem; }
                .pcr-filename-row { display: flex; align-items: center; gap: 0.35rem; }
                .pcr-filename-input {
                    flex: 1; min-width: 0; padding: 0.48rem 0.65rem; font-size: 0.76rem; font-weight: 500;
                    border: 1px solid rgba(15, 23, 42, 0.12); border-radius: 11px; color: #0f172a; background: #ffffff; outline: none;
                }
                .pcr-filename-input:focus { border-color: #0d9488; box-shadow: 0 0 0 3px rgba(13, 148, 136, 0.12); }
                .pcr-ext-badge {
                    font-size: 0.67rem; font-weight: 550; color: #0d9488; background: rgba(13, 148, 136, 0.1);
                    padding: 0.42rem 0.5rem; border-radius: 10px; flex-shrink: 0;
                }
                .pcr-export-btn {
                    width: 100%; border: none; padding: 0.72rem 1rem; font-weight: 550;
                    display: inline-flex; align-items: center; justify-content: center; gap: 7px;
                    cursor: pointer; font-size: 0.8rem; border-radius: 999px; color: #ffffff;
                    background: linear-gradient(135deg, #14b8a6 0%, #0d9488 100%);
                    box-shadow: 0 8px 18px -6px rgba(13, 148, 136, 0.38), inset 0 1px 0 rgba(255, 255, 255, 0.32);
                }
                .pcr-export-btn:disabled { opacity: 0.5; cursor: not-allowed; }
                .pcr-secondary-btn {
                    display: inline-flex; align-items: center; justify-content: center; gap: 0.3rem;
                    border: 1px solid rgba(15, 23, 42, 0.12); background: #ffffff; color: #334155;
                    border-radius: 999px; padding: 0.7rem 1.05rem; font-size: 0.78rem; font-weight: 550; cursor: pointer;
                }

                /* Completion Screen */
                .pcr-complete-wrap { width: 100%; max-width: 720px; margin: 0.75rem auto 0; display: flex; flex-direction: column; gap: 1.4rem; }
                .pcr-complete-card {
                    background: linear-gradient(180deg, #ffffff 0%, rgb(244, 253, 250) 100%);
                    border: 1px solid rgba(13, 148, 136, 0.18); border-radius: 22px; padding: 1.35rem;
                    box-shadow: var(--pcr-depth-card); display: flex; flex-direction: column; gap: 0.95rem;
                }
                .pcr-complete-badge {
                    align-self: flex-start; display: inline-flex; align-items: center; gap: 0.32rem;
                    padding: 0.26rem 0.7rem; border-radius: 999px; background: #ecfdf5; color: #059669;
                    border: 1px solid rgba(16, 185, 129, 0.22); font-size: 0.72rem; font-weight: 550;
                }
                .pcr-complete-heading { margin: 0; font-size: 1.1rem; font-weight: 600; color: #0f172a; }
                .pcr-final-file-well {
                    background: linear-gradient(135deg, rgb(240, 253, 250) 0%, rgb(204, 251, 241) 100%);
                    border: 1px solid rgba(13, 148, 136, 0.18); border-radius: 16px; padding: 0.85rem; box-shadow: var(--pcr-depth-inset);
                }
                .pcr-final-file-row { background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.08); padding: 0.7rem 0.85rem; display: flex; align-items: center; gap: 0.85rem; }
                .pcr-final-thumb {
                    width: 42px; height: 50px; background: rgba(13, 148, 136, 0.1); color: #0d9488;
                    display: flex; align-items: center; justify-content: center; flex-shrink: 0;
                }
                .pcr-final-meta-col { min-width: 0; flex: 1; }
                .pcr-final-filename { margin: 0 0 0.2rem; font-size: 0.9rem; font-weight: 600; color: #0f172a; word-break: break-word; }
                .pcr-final-specs { margin: 0; font-size: 0.74rem; color: #64748b; }
                .pcr-complete-actions { display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap; }
                .pcr-complete-actions .pcr-export-btn { flex: 1; min-width: 170px; }
                .pcr-other-tools h3 { margin: 0 0 0.65rem; font-size: 0.9rem; font-weight: 550; color: #0f172a; }
                .pcr-other-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 0.65rem; }
                .pcr-other-card {
                    display: flex; align-items: center; gap: 0.65rem; padding: 0.7rem 0.85rem; background: #ffffff;
                    border: 1px solid rgba(15, 23, 42, 0.08); border-radius: 16px; cursor: pointer; text-align: left;
                }
                .pcr-other-icon { width: 32px; height: 32px; border-radius: 10px; background: rgba(13, 148, 136, 0.1); color: #0d9488; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
                .pcr-other-text { display: flex; flex-direction: column; min-width: 0; flex: 1; }
                .pcr-other-text strong { font-size: 0.78rem; font-weight: 550; color: #0f172a; }
                .pcr-other-text span { font-size: 0.67rem; color: #64748b; }
                .pcr-other-arrow { color: #94a3b8; }

                .pcr-toast {
                    position: fixed; bottom: 2rem; left: 50%; transform: translateX(-50%); z-index: 10000;
                    padding: 0.78rem 1.2rem; border-radius: 999px; display: flex; align-items: center; gap: 0.5rem;
                    font-size: 0.8rem; font-weight: 550; box-shadow: 0 18px 36px rgba(15, 23, 42, 0.2);
                }
                .pcr-toast.error { background: #ffffff; color: #0f172a; border: 1px solid #fecdd3; border-radius: 14px; }
                .pcr-toast.success { background: #0f172a; color: #ffffff; }
                .pcr-toast-close { background: none; border: none; color: #94a3b8; cursor: pointer; display: inline-flex; }
                .spin { animation: spin 1s linear infinite; }
                @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
                @keyframes pcrSheetFloat {
                    0%, 100% { transform: translateY(0px); }
                    50% { transform: translateY(-4px); }
                }
                @keyframes pcrBackSheetFloat {
                    0%, 100% { transform: rotate(3.5deg) translateY(0px); }
                    50% { transform: rotate(4.5deg) translateY(-2px); }
                }
                @keyframes pcrLaserSweep {
                    0% { transform: translateY(-28px); opacity: 0.2; }
                    15% { opacity: 1; }
                    85% { opacity: 1; }
                    100% { transform: translateY(156px); opacity: 0.2; }
                }
                @keyframes pcrCornerLock {
                    0%, 100% { transform: translate(0, 0); opacity: 0.72; }
                    50% { transform: translate(var(--cx, 0px), var(--cy, 0px)); opacity: 1; }
                }
                @keyframes pcrPulseDot {
                    0%, 100% { transform: scale(0.9); opacity: 0.65; }
                    50% { transform: scale(1.25); opacity: 1; }
                }
                @keyframes pcrWaveShimmer {
                    0% { transform: translateX(-120%); }
                    100% { transform: translateX(130%); }
                }
                @keyframes pcrThumbFadeIn {
                    from { opacity: 0; transform: scale(0.94); }
                    to { opacity: 1; transform: scale(1); }
                }
                @keyframes pcrCanvasReveal {
                    from { opacity: 0.45; transform: scale(0.985); }
                    to { opacity: 1; transform: scale(1); }
                }

                @media (max-width: 768px) {
                    .pdf-crop-container { padding-top: 0 !important; padding-bottom: 5.5rem !important; }
                    .pcr-stage-well { min-height: 250px; padding: 0.7rem; }
                    .pcr-sidebar-card { position: static; padding: 0.9rem; }
                    .pcr-other-grid { grid-template-columns: 1fr; }
                }
            `}</style>
        </main>
    );
};

export default PdfCrop;
