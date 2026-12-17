import SEO from '../../components/SEO';
import { buildToolStructuredData } from '../../utils/seoSchemas';
import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
    Scan, ChevronLeft, Camera, Upload, Trash2, Download,
    RefreshCw, Sparkles, AlertCircle, Plus, Check, RotateCw,
    RotateCcw, FlipHorizontal, FlipVertical, Crop, X,
    GripVertical, ArrowRight, Eye, Minimize2, Droplets, Lock, Unlock,
    SlidersHorizontal, FileText, ZoomIn, Copy, Layers, Type
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import JSZip from 'jszip';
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
import { formatBytesCompact } from '../../utils/pdfMergeHelpers';
import { getChainTargets, setHandoffFiles } from '../../services/toolHandoffStore';
import { playCameraShutterSound, warmAudioContext } from '../../utils/notificationSound';
import {
    DOC_SIZE_PRESETS,
    SCAN_PROFILES,
    AUTO_CAPTURE_SPEED_PRESETS,
    IDENTITY_QUAD,
    isIdentityQuad,
    cropToQuad,
    hasPerspectiveSkew,
    computeAspectFitCrop,
    computeRenderedVideoBox,
    smoothDocumentQuad,
    resolveCaptureAutoFitCrop,
    warpRgbaPerspective,
    enhanceScannedRgba
} from '../../utils/scannerAutoFit';
import {
    detectDocumentInWorker,
    processScanPixelsInWorker,
    terminateScannerWorker
} from '../../services/scannerWorkerClient';
import {
    recognizePagesOcr,
    combineDeckOcrText,
    normalizeOcrText
} from '../../utils/scannerOcr';

const FILTER_PRESETS = [
    { id: 'original', label: 'Original' },
    { id: 'magic', label: 'Auto Enhance' },
    { id: 'grayscale', label: 'Grayscale' },
    { id: 'monochrome', label: 'Black & White' },
    { id: 'color_doc', label: 'Color Document' },
    { id: 'invert', label: 'Negative' }
];

const TOOL_CARD_META = {
    'pdf-viewer': { icon: Eye, desc: 'Read & annotate' },
    'pdf-compressor': { icon: Minimize2, desc: 'Reduce file size' },
    'pdf-watermark': { icon: Droplets, desc: 'Add text or stamp' },
    'pdf-protect': { icon: Lock, desc: 'Set password lock' },
    'pdf-unlock': { icon: Unlock, desc: 'Remove security' }
};

const DEFAULT_SETTINGS = {
    filter: 'magic',
    brightness: 100,
    contrast: 105,
    rotation: 0,
    flipH: false,
    flipV: false,
    cropTop: 0,
    cropBottom: 0,
    cropLeft: 0,
    cropRight: 0,
    quad: IDENTITY_QUAD
};

const MAX_SCAN_DIMENSION = 2400;
const RAW_CAPTURE_SOURCE_DIM = 3000;
const LIVE_CAPTURE_MAX_DIM = 2400;
const LIVE_DETECT_INTERVAL_MS = 90;

const releaseCanvasMemory = (canvas) => {
    if (!canvas) return;
    canvas.width = 0;
    canvas.height = 0;
};

const canvasToPreviewDataUrl = (canvas, quality = 0.9, maxEdge = 960) => {
    const w = canvas.width || 1;
    const h = canvas.height || 1;
    const scale = Math.min(1, maxEdge / Math.max(w, h));
    if (scale >= 0.999) {
        return canvas.toDataURL('image/jpeg', quality);
    }
    const thumb = document.createElement('canvas');
    thumb.width = Math.max(1, Math.round(w * scale));
    thumb.height = Math.max(1, Math.round(h * scale));
    const ctx = thumb.getContext('2d', { alpha: false });
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, thumb.width, thumb.height);
    ctx.drawImage(canvas, 0, 0, thumb.width, thumb.height);
    const dataUrl = thumb.toDataURL('image/jpeg', quality);
    releaseCanvasMemory(thumb);
    return dataUrl;
};

const cloneToStableBlob = async (fileOrBlob) => {
    if (!fileOrBlob) return null;
    if (typeof fileOrBlob.arrayBuffer === 'function') {
        const bytes = await fileOrBlob.arrayBuffer();
        return new Blob([bytes], { type: fileOrBlob.type || 'image/jpeg' });
    }
    return fileOrBlob;
};

const loadBitmapOrImage = (src) => new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image.'));
    img.src = src;
});

const canvasToJpgBlob = (canvas, quality = 0.95) => new Promise((resolve, reject) => {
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

const warpCanvasByQuad = (srcCanvas, quadPct, targetAspect = null, maxDimension = MAX_SCAN_DIMENSION) => {
    const srcW = srcCanvas.width;
    const srcH = srcCanvas.height;
    const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true, alpha: false });
    const imgData = srcCtx.getImageData(0, 0, srcW, srcH);
    const warped = warpRgbaPerspective(imgData.data, srcW, srcH, quadPct, targetAspect, maxDimension);

    const dstCanvas = document.createElement('canvas');
    dstCanvas.width = warped.width;
    dstCanvas.height = warped.height;
    const dstCtx = dstCanvas.getContext('2d', { willReadFrequently: true, alpha: false });
    const outImgData = dstCtx.createImageData(warped.width, warped.height);
    outImgData.data.set(warped.data);
    dstCtx.putImageData(outImgData, 0, 0);
    return dstCanvas;
};

const enhanceCanvasPixels = (targetCanvas, { filter = 'magic', brightness = 100, contrast = 105 } = {}) => {
    const needsPixelPass = filter !== 'original' || brightness !== 100 || contrast !== 100;
    if (!needsPixelPass) return;
    const w = targetCanvas.width;
    const h = targetCanvas.height;
    const ctx = targetCanvas.getContext('2d', { willReadFrequently: true, alpha: false });
    const imgData = ctx.getImageData(0, 0, w, h);
    enhanceScannedRgba(imgData.data, w, h, { filter, brightness, contrast });
    ctx.putImageData(imgData, 0, 0);
};

const putRgbaToCanvas = (rgba, width, height, recycleCanvas = null) => {
    const target = recycleCanvas || document.createElement('canvas');
    if (target.width !== width || target.height !== height) {
        target.width = width;
        target.height = height;
    }
    const ctx = target.getContext('2d', { alpha: false });
    const imgData = new ImageData(new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, rgba.byteLength), width, height);
    ctx.putImageData(imgData, 0, 0);
    return target;
};

/**
 * Renders the oriented (rotated + flipped) source, applies any rectangular crop, then offloads
 * 4-corner perspective deskew & document enhancement in a single zero-copy Web Worker pass.
 */
const processScannedImageBlob = async (srcUrl, settings = DEFAULT_SETTINGS) => {
    const {
        filter = 'magic',
        brightness = 100,
        contrast = 105,
        rotation = 0,
        flipH = false,
        flipV = false,
        cropTop = 0,
        cropBottom = 0,
        cropLeft = 0,
        cropRight = 0,
        quad = IDENTITY_QUAD
    } = settings;

    const img = await loadBitmapOrImage(srcUrl);
    const rawW = img.naturalWidth || img.width;
    const rawH = img.naturalHeight || img.height;
    if (!rawW || !rawH) {
        throw new Error('Invalid image dimensions.');
    }

    // Downscale oversized mobile camera captures cleanly while keeping crisp legibility
    const downscale = Math.min(1, MAX_SCAN_DIMENSION / Math.max(rawW, rawH));
    const drawW = Math.max(1, Math.round(rawW * downscale));
    const drawH = Math.max(1, Math.round(rawH * downscale));

    const rotNorm = ((rotation % 360) + 360) % 360;
    const isSwapped = rotNorm === 90 || rotNorm === 270;

    // Step 1: Orient image (rotate + flip) onto orientedCanvas
    const orientedCanvas = document.createElement('canvas');
    orientedCanvas.width = isSwapped ? drawH : drawW;
    orientedCanvas.height = isSwapped ? drawW : drawH;
    const orientedCtx = orientedCanvas.getContext('2d', { willReadFrequently: true, alpha: false });
    orientedCtx.imageSmoothingEnabled = true;
    orientedCtx.imageSmoothingQuality = 'high';
    orientedCtx.fillStyle = '#ffffff';
    orientedCtx.fillRect(0, 0, orientedCanvas.width, orientedCanvas.height);

    orientedCtx.save();
    orientedCtx.translate(orientedCanvas.width / 2, orientedCanvas.height / 2);
    orientedCtx.rotate((rotNorm * Math.PI) / 180);
    orientedCtx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
    orientedCtx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    orientedCtx.restore();

    const hasWarp = Boolean(quad && !isIdentityQuad(quad));
    const hasTrim = cropLeft > 0 || cropRight > 0 || cropTop > 0 || cropBottom > 0;
    const needsWorkerPixels = hasWarp || filter !== 'original' || brightness !== 100 || contrast !== 100;

    let outCanvas = orientedCanvas;

    if (!hasWarp && !needsWorkerPixels && !hasTrim) {
        const blob = await canvasToJpgBlob(outCanvas, 0.95);
        const previewUrl = canvasToPreviewDataUrl(outCanvas, 0.9, 960);
        const outW = outCanvas.width;
        const outH = outCanvas.height;
        releaseCanvasMemory(orientedCanvas);
        return { blob, previewUrl, width: outW, height: outH };
    }

    // Read pixels once & run perspective warp + enhancement together in Worker (with safe inline fallback)
    if (needsWorkerPixels) {
        const baseW = orientedCanvas.width;
        const baseH = orientedCanvas.height;
        try {
            const baseImgData = orientedCtx.getImageData(0, 0, baseW, baseH);
            const processed = await processScanPixelsInWorker({
                rgba: baseImgData.data,
                width: baseW,
                height: baseH,
                hasWarp,
                quadPct: hasWarp ? quad : null,
                maxDim: MAX_SCAN_DIMENSION,
                filter,
                brightness,
                contrast,
                transfer: true
            });
            outCanvas = putRgbaToCanvas(processed.data, processed.width, processed.height, orientedCanvas);
        } catch {
            outCanvas = hasWarp ? warpCanvasByQuad(orientedCanvas, quad) : orientedCanvas;
            if (outCanvas !== orientedCanvas) releaseCanvasMemory(orientedCanvas);
            enhanceCanvasPixels(outCanvas, { filter, brightness, contrast });
        }
    }

    if (hasTrim) {
        const safeLeft = Math.max(0, Math.min(45, cropLeft));
        const safeRight = Math.max(0, Math.min(90 - safeLeft, cropRight));
        const safeTop = Math.max(0, Math.min(45, cropTop));
        const safeBottom = Math.max(0, Math.min(90 - safeTop, cropBottom));

        const cropX = Math.round((safeLeft / 100) * outCanvas.width);
        const cropY = Math.round((safeTop / 100) * outCanvas.height);
        const cropW = Math.max(10, Math.round(outCanvas.width * (1 - (safeLeft + safeRight) / 100)));
        const cropH = Math.max(10, Math.round(outCanvas.height * (1 - (safeTop + safeBottom) / 100)));

        const trimCanvas = document.createElement('canvas');
        trimCanvas.width = cropW;
        trimCanvas.height = cropH;
        const trimCtx = trimCanvas.getContext('2d', { alpha: false });
        trimCtx.imageSmoothingEnabled = true;
        trimCtx.imageSmoothingQuality = 'high';
        trimCtx.drawImage(outCanvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
        releaseCanvasMemory(outCanvas);
        outCanvas = trimCanvas;
    }

    const outW = outCanvas.width;
    const outH = outCanvas.height;
    const blob = await canvasToJpgBlob(outCanvas, 0.95);
    const previewUrl = canvasToPreviewDataUrl(outCanvas, 0.9, 960);
    releaseCanvasMemory(outCanvas);
    return { blob, previewUrl, width: outW, height: outH };
};

const SortableScannedCard = ({ page, index, onEdit, onRotate, onZoom, onDelete }) => {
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
            className={`sc-page-card ${isDragging ? 'is-dragging' : ''}`}
        >
            <div className="sc-thumb-box" onClick={() => onZoom(page)}>
                <img
                    src={page.previewUrl}
                    alt={`Scanned page ${index + 1}`}
                    draggable={false}
                />
                <button
                    type="button"
                    className="sc-card-zoom-btn"
                    onClick={(e) => {
                        e.stopPropagation();
                        onZoom(page);
                    }}
                    aria-label={`Zoom page ${index + 1}`}
                    title="Inspect larger"
                >
                    <ZoomIn size={11} />
                </button>
            </div>

            <div className="sc-card-footer">
                <div className="sc-footer-left" {...attributes} {...listeners}>
                    <GripVertical size={12} className="sc-drag-grip" />
                    <span className="sc-page-num">P{index + 1}</span>
                </div>
                <div className="sc-footer-actions">
                    <button
                        type="button"
                        className="sc-card-icon-btn"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                            e.stopPropagation();
                            onRotate?.(page);
                        }}
                        aria-label={`Rotate page ${index + 1}`}
                        title="Rotate 90°"
                    >
                        <RotateCw size={11} strokeWidth={2.2} />
                    </button>
                    <button
                        type="button"
                        className="sc-card-icon-btn"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                            e.stopPropagation();
                            onEdit(page);
                        }}
                        aria-label={`Edit page ${index + 1}`}
                        title="Edit filter & crop"
                    >
                        <SlidersHorizontal size={11} strokeWidth={2.2} />
                    </button>
                    <button
                        type="button"
                        className="sc-card-delete-btn"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                            e.stopPropagation();
                            onDelete(index);
                        }}
                        aria-label={`Delete page ${index + 1}`}
                        title={`Delete P${index + 1}`}
                    >
                        <Trash2 size={11} strokeWidth={2.1} />
                    </button>
                </div>
            </div>
        </div>
    );
};

const Scanner = () => {
    const navigate = useNavigate();
    const [scannedPages, setScannedPages] = useState([]);
    const [deletedHistory, setDeletedHistory] = useState([]);

    // Camera & live document auto-fit states
    const [isCameraActive, setIsCameraActive] = useState(false);
    const [cameraReady, setCameraReady] = useState(false);
    const [facingMode, setFacingMode] = useState('environment');
    const [cameraError, setCameraError] = useState(null);
    const [stream, setStream] = useState(null);
    const [docPreset, setDocPreset] = useState('auto'); // 'auto' | 'a4' | 'letter' | 'full'
    const [docOrientation, setDocOrientation] = useState('portrait'); // 'portrait' | 'landscape'
    const [autoFitEnabled, setAutoFitEnabled] = useState(true);
    const [autoSnapEnabled, setAutoSnapEnabled] = useState(false);
    const [autoCaptureSpeed, setAutoCaptureSpeed] = useState('balanced'); // 'fast' | 'balanced' | 'strict'
    const [camGuideUi, setCamGuideUi] = useState({ detected: false, skew: false, phase: 'searching', progress: 0 });
    const [videoBox, setVideoBox] = useState({ left: 0, top: 0, width: 0, height: 0 });
    const [videoDims, setVideoDims] = useState({ width: 1280, height: 720 });
    const [draggingCorner, setDraggingCorner] = useState(null);

    // Scan profile (Document / Notes / Book / Certificate) & batch live-cam mode
    const [scanProfile, setScanProfile] = useState('document');
    const [batchMode, setBatchMode] = useState(false);
    const [shutterFlash, setShutterFlash] = useState(false);

    // Editor state: editing either a new capture/upload OR an existing deck page (`editingPageId`)
    const [editorSourceUrl, setEditorSourceUrl] = useState(null);
    const [orientedPreviewUrl, setOrientedPreviewUrl] = useState(null);
    const [editingPageId, setEditingPageId] = useState(null);
    const [editorTab, setEditorTab] = useState('filter'); // 'filter' | 'crop' | 'tune' | 'ocr'
    const [settings, setSettings] = useState(DEFAULT_SETTINGS);
    const [editorOcrText, setEditorOcrText] = useState('');

    // Lazy client-side OCR extraction state
    const [ocrBusy, setOcrBusy] = useState(false);
    const [ocrStatus, setOcrStatus] = useState('');
    const [ocrModalOpen, setOcrModalOpen] = useState(false);

    const [outputName, setOutputName] = useState('scanned_notes');
    const [fullscreenPage, setFullscreenPage] = useState(null);
    const [isDraggingOver, setIsDraggingOver] = useState(false);

    const [processing, setProcessing] = useState(false);
    const [batchStatus, setBatchStatus] = useState('');
    const [scanResult, setScanResult] = useState(null);
    const [handoffBusyId, setHandoffBusyId] = useState(null);
    const [success, setSuccess] = useState(null);
    const [error, setError] = useState(null);

    const videoRef = useRef(null);
    const videoFrameRef = useRef(null);
    const editorPreviewRef = useRef(null);
    const analysisCanvasRef = useRef(null);
    const liveBoundsRef = useRef({
        detected: false,
        confidence: 0,
        quad: IDENTITY_QUAD,
        cropTop: 0,
        cropBottom: 0,
        cropLeft: 0,
        cropRight: 0,
        skewAngleDeg: 0,
        maxDelta: 0
    });
    const quadSvgRef = useRef(null);
    const quadMaskRef = useRef(null);
    const quadPolyRef = useRef(null);
    const cornerDotRefs = useRef({});
    const shutterRingRef = useRef(null);
    const targetGuideQuadRef = useRef(cropToQuad({ cropTop: 6, cropBottom: 6, cropLeft: 6, cropRight: 6 }));
    const renderedQuadRef = useRef(cropToQuad({ cropTop: 6, cropBottom: 6, cropLeft: 6, cropRight: 6 }));
    const steadyMsRef = useRef(0);
    const lastDetectAtRef = useRef(0);
    const detectBusyRef = useRef(false);
    const awaitResetAfterCaptureRef = useRef(false);
    const autoSnapLockRef = useRef(false);
    const captureBusyRef = useRef(false);
    const scannedCountRef = useRef(0);
    const camGuideStateRef = useRef({ detected: false, skew: false, phase: 'searching', progress: 0 });
    const editorRawBlobRef = useRef(null);
    const fileInputRef = useRef(null);
    const activeStreamRef = useRef(null);
    const imageCapturerRef = useRef(null);
    const cameraSessionRef = useRef(0);
    const objectUrlsRef = useRef(new Set());
    const resultUrlRef = useRef(null);

    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
        useSensor(TouchSensor, { activationConstraint: { delay: 140, tolerance: 6 } })
    );

    const trackUrl = (url) => {
        if (url && typeof url === 'string' && url.startsWith('blob:')) {
            objectUrlsRef.current.add(url);
        }
        return url;
    };

    const revokeResultUrl = () => {
        if (resultUrlRef.current && typeof URL?.revokeObjectURL === 'function') {
            URL.revokeObjectURL(resultUrlRef.current);
            resultUrlRef.current = null;
        }
    };

    const revokeAllTrackedUrls = () => {
        if (typeof URL?.revokeObjectURL === 'function') {
            for (const url of objectUrlsRef.current) {
                URL.revokeObjectURL(url);
            }
        }
        objectUrlsRef.current.clear();
    };

    useEffect(() => {
        activeStreamRef.current = stream;
    }, [stream]);

    useEffect(() => {
        scannedCountRef.current = scannedPages.length;
    }, [scannedPages.length]);

    // Bind active stream safely once <video> mounts or stream changes
    useEffect(() => {
        if (isCameraActive && stream && videoRef.current) {
            videoRef.current.srcObject = stream;
        }
    }, [isCameraActive, stream]);

    const updateLiveVideoBox = useCallback(() => {
        const frameEl = videoFrameRef.current;
        const videoEl = videoRef.current;
        if (!frameEl || !videoEl || !videoEl.videoWidth || !videoEl.videoHeight) return;
        const box = computeRenderedVideoBox(
            frameEl.clientWidth,
            frameEl.clientHeight,
            videoEl.videoWidth,
            videoEl.videoHeight
        );
        setVideoBox((prev) => (
            prev.left === box.left && prev.top === box.top && prev.width === box.width && prev.height === box.height
                ? prev
                : box
        ));
        setVideoDims((prev) => (
            prev.width === videoEl.videoWidth && prev.height === videoEl.videoHeight
                ? prev
                : { width: videoEl.videoWidth, height: videoEl.videoHeight }
        ));
    }, []);

    // Cleanup streams, worker threads, and object URLs on unmount
    useEffect(() => {
        return () => {
            cameraSessionRef.current += 1;
            if (activeStreamRef.current) {
                activeStreamRef.current.getTracks().forEach((track) => track.stop());
            }
            if (analysisCanvasRef.current) {
                releaseCanvasMemory(analysisCanvasRef.current);
                analysisCanvasRef.current = null;
            }
            terminateScannerWorker();
            revokeAllTrackedUrls();
            revokeResultUrl();
        };
    }, []);

    // Generate persistent data-URL pre-oriented preview so browser idle/HMR/blob revocation never breaks the image
    useEffect(() => {
        if (!editorSourceUrl) {
            setOrientedPreviewUrl(null);
            return undefined;
        }

        let cancelled = false;

        (async () => {
            try {
                let img;
                try {
                    img = await loadBitmapOrImage(editorSourceUrl);
                } catch {
                    if (editorRawBlobRef.current) {
                        const refreshedUrl = trackUrl(URL.createObjectURL(editorRawBlobRef.current));
                        if (!cancelled) setEditorSourceUrl(refreshedUrl);
                        img = await loadBitmapOrImage(refreshedUrl);
                    } else {
                        throw new Error('Preview source missing.');
                    }
                }
                if (cancelled) return;
                const rawW = img.naturalWidth || img.width;
                const rawH = img.naturalHeight || img.height;
                const scale = Math.min(1, 960 / Math.max(rawW, rawH));
                const drawW = Math.max(1, Math.round(rawW * scale));
                const drawH = Math.max(1, Math.round(rawH * scale));

                const rotNorm = ((settings.rotation % 360) + 360) % 360;
                const isSwapped = rotNorm === 90 || rotNorm === 270;

                const canvas = document.createElement('canvas');
                canvas.width = isSwapped ? drawH : drawW;
                canvas.height = isSwapped ? drawW : drawH;
                const ctx = canvas.getContext('2d', { alpha: false });
                ctx.imageSmoothingEnabled = true;
                ctx.imageSmoothingQuality = 'high';
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, canvas.width, canvas.height);

                ctx.translate(canvas.width / 2, canvas.height / 2);
                ctx.rotate((rotNorm * Math.PI) / 180);
                ctx.scale(settings.flipH ? -1 : 1, settings.flipV ? -1 : 1);
                ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);

                const dataPreview = canvasToPreviewDataUrl(canvas, 0.92, 1400);
                if (!cancelled) setOrientedPreviewUrl(dataPreview);
            } catch {
                if (!cancelled) setOrientedPreviewUrl(editorSourceUrl);
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [editorSourceUrl, settings.rotation, settings.flipH, settings.flipV]);

    const handleEditorPreviewError = useCallback(() => {
        if (editorRawBlobRef.current) {
            const refreshed = trackUrl(URL.createObjectURL(editorRawBlobRef.current));
            setEditorSourceUrl(refreshed);
        }
    }, []);

    const resetLiveGuideState = useCallback(() => {
        steadyMsRef.current = 0;
        detectBusyRef.current = false;
        awaitResetAfterCaptureRef.current = false;
        autoSnapLockRef.current = false;
        liveBoundsRef.current = {
            detected: false,
            confidence: 0,
            quad: IDENTITY_QUAD,
            cropTop: 0,
            cropBottom: 0,
            cropLeft: 0,
            cropRight: 0,
            skewAngleDeg: 0,
            maxDelta: 0
        };
        const nextUi = { detected: false, skew: false, phase: 'searching', progress: 0 };
        camGuideStateRef.current = nextUi;
        setCamGuideUi(nextUi);
    }, []);

    const stopCamera = useCallback(() => {
        cameraSessionRef.current += 1;
        imageCapturerRef.current = null;
        if (activeStreamRef.current) {
            activeStreamRef.current.getTracks().forEach((track) => track.stop());
            activeStreamRef.current = null;
        }
        if (videoRef.current) {
            videoRef.current.srcObject = null;
        }
        resetLiveGuideState();
        setStream(null);
        setCameraReady(false);
        setIsCameraActive(false);
    }, [resetLiveGuideState]);

    const startCamera = async (preferredFacing = facingMode) => {
        warmAudioContext();
        const session = ++cameraSessionRef.current;
        if (activeStreamRef.current) {
            activeStreamRef.current.getTracks().forEach((t) => t.stop());
            activeStreamRef.current = null;
        }

        resetLiveGuideState();
        setCameraError(null);
        setError(null);
        setCameraReady(false);
        setEditorSourceUrl(null);
        setEditingPageId(null);
        setScanResult(null);
        setIsCameraActive(true);

        if (!navigator?.mediaDevices?.getUserMedia) {
            setIsCameraActive(false);
            setCameraError('Camera is not supported in this browser. Upload note photos instead.');
            return;
        }

        try {
            let mediaStream;
            try {
                mediaStream = await navigator.mediaDevices.getUserMedia({
                    video: {
                        facingMode: preferredFacing,
                        width: { ideal: 3840 },
                        height: { ideal: 2160 }
                    },
                    audio: false
                });
            } catch {
                try {
                    mediaStream = await navigator.mediaDevices.getUserMedia({
                        video: {
                            facingMode: preferredFacing,
                            width: { ideal: 1920 },
                            height: { ideal: 1080 }
                        },
                        audio: false
                    });
                } catch {
                    mediaStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
                }
            }

            // If user cancelled while permission prompt was open, stop stream cleanly
            if (cameraSessionRef.current !== session) {
                mediaStream.getTracks().forEach((t) => t.stop());
                return;
            }
            const videoTrack = mediaStream.getVideoTracks()[0];
            if (videoTrack) {
                if (typeof videoTrack.applyConstraints === 'function') {
                    videoTrack.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
                }
                if (typeof window !== 'undefined' && typeof window.ImageCapture === 'function') {
                    try {
                        imageCapturerRef.current = new window.ImageCapture(videoTrack);
                    } catch {
                        imageCapturerRef.current = null;
                    }
                }
            }
            setStream(mediaStream);
        } catch {
            if (cameraSessionRef.current === session) {
                setIsCameraActive(false);
                setCameraError('Could not access camera. Check permissions or upload an image instead.');
            }
        }
    };

    const toggleCameraFacing = () => {
        const nextMode = facingMode === 'environment' ? 'user' : 'environment';
        setFacingMode(nextMode);
        startCamera(nextMode);
    };

    const getProfileSettings = useCallback((profileId = scanProfile) => {
        const profile = SCAN_PROFILES.find((p) => p.id === profileId) || SCAN_PROFILES[0];
        return {
            ...DEFAULT_SETTINGS,
            filter: profile.filter || 'magic',
            quad: IDENTITY_QUAD
        };
    }, [scanProfile]);

    const capturePhoto = useCallback(async () => {
        if (captureBusyRef.current) return;
        const video = videoRef.current;
        if (!video || !video.videoWidth || !video.videoHeight) {
            setError('Camera warming up...');
            return;
        }

        captureBusyRef.current = true;
        // Immediate mechanical shutter sound + flash on tap (zero lag)
        playCameraShutterSound();
        setShutterFlash(true);
        setTimeout(() => setShutterFlash(false), 150);

        try {
            const snapshotBounds = liveBoundsRef.current;
            let sourceDrawable = video;
            let srcW = video.videoWidth;
            let srcH = video.videoHeight;
            let tempPhotoUrl = null;
            let bitmapToClose = null;

            // Prefer full-resolution hardware still sensor via ImageCapture.takePhoto() when available
            const capturer = imageCapturerRef.current;
            if (capturer && typeof capturer.takePhoto === 'function') {
                try {
                    const stillBlob = await Promise.race([
                        capturer.takePhoto(),
                        new Promise((_, rej) => setTimeout(() => rej(new Error('takePhoto timeout')), 950))
                    ]);
                    if (stillBlob && stillBlob.size > 0) {
                        if (typeof createImageBitmap === 'function') {
                            bitmapToClose = await createImageBitmap(stillBlob);
                            sourceDrawable = bitmapToClose;
                            srcW = bitmapToClose.width;
                            srcH = bitmapToClose.height;
                        } else {
                            tempPhotoUrl = URL.createObjectURL(stillBlob);
                            const loadedStill = await loadBitmapOrImage(tempPhotoUrl);
                            sourceDrawable = loadedStill;
                            srcW = loadedStill.naturalWidth || loadedStill.width;
                            srcH = loadedStill.naturalHeight || loadedStill.height;
                        }
                    }
                } catch {
                    // Fallback seamlessly to high-res video stream frame
                }
            }

            const rawScale = Math.min(1, RAW_CAPTURE_SOURCE_DIM / Math.max(srcW, srcH));
            const capW = Math.max(24, Math.round(srcW * rawScale));
            const capH = Math.max(24, Math.round(srcH * rawScale));
            const canvas = document.createElement('canvas');
            canvas.width = capW;
            canvas.height = capH;
            const ctx = canvas.getContext('2d', { willReadFrequently: true, alpha: false });
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(sourceDrawable, 0, 0, capW, capH);

            if (bitmapToClose && typeof bitmapToClose.close === 'function') {
                bitmapToClose.close();
            }
            if (tempPhotoUrl && typeof URL?.revokeObjectURL === 'function') {
                URL.revokeObjectURL(tempPhotoUrl);
            }

            await new Promise((resolve) => requestAnimationFrame(resolve));

            const autoFitResult = resolveCaptureAutoFitCrop({
                frameWidth: capW,
                frameHeight: capH,
                presetId: docPreset,
                orientation: docOrientation,
                detectedBounds: snapshotBounds,
                autoFitEnabled
            });

            const targetPresetObj = DOC_SIZE_PRESETS.find((p) => p.id === docPreset);
            const targetAspect = targetPresetObj?.aspect
                ? (docOrientation === 'landscape' ? (1 / targetPresetObj.aspect) : targetPresetObj.aspect)
                : null;
            const shouldWarp = autoFitEnabled && docPreset !== 'full' && !isIdentityQuad(autoFitResult.quad);
            const profileSettings = getProfileSettings(scanProfile);

            if (batchMode) {
                // Capture un-filtered warped rawBlob AND worker-enhanced finalBlob cleanly in worker thread
                const rawImgData = ctx.getImageData(0, 0, capW, capH);
                const warpedRes = shouldWarp
                    ? await processScanPixelsInWorker({
                        rgba: rawImgData.data,
                        width: capW,
                        height: capH,
                        hasWarp: true,
                        quadPct: autoFitResult.quad,
                        targetAspect,
                        maxDim: LIVE_CAPTURE_MAX_DIM,
                        filter: 'original',
                        brightness: 100,
                        contrast: 100,
                        transfer: true
                    })
                    : { data: rawImgData.data, width: capW, height: capH };

                const rawCanvas = putRgbaToCanvas(warpedRes.data, warpedRes.width, warpedRes.height, canvas);
                const rawBlob = await canvasToJpgBlob(rawCanvas, 0.94);

                const enhancedRes = await processScanPixelsInWorker({
                    rgba: warpedRes.data,
                    width: warpedRes.width,
                    height: warpedRes.height,
                    hasWarp: false,
                    filter: profileSettings.filter,
                    brightness: profileSettings.brightness,
                    contrast: profileSettings.contrast,
                    transfer: true
                });

                const enhancedCanvas = putRgbaToCanvas(enhancedRes.data, enhancedRes.width, enhancedRes.height, rawCanvas);
                const finalBlob = await canvasToJpgBlob(enhancedCanvas, 0.94);
                const previewUrl = canvasToPreviewDataUrl(enhancedCanvas, 0.9, 960);
                releaseCanvasMemory(enhancedCanvas);

                const rawUrl = trackUrl(URL.createObjectURL(rawBlob));
                const nextCount = scannedCountRef.current + 1;
                scannedCountRef.current = nextCount;
                setScannedPages((prev) => [
                    ...prev,
                    {
                        id: `sc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                        rawUrl,
                        rawBlob,
                        previewUrl,
                        blob: finalBlob,
                        settings: { ...profileSettings },
                        ocrText: ''
                    }
                ]);

                steadyMsRef.current = 0;
                awaitResetAfterCaptureRef.current = true;
                setCamGuideUi((prev) => ({ ...prev, phase: 'locked', progress: 0 }));
                setTimeout(() => { autoSnapLockRef.current = false; }, 1200);
                setSuccess(shouldWarp ? `Added & deskewed Page ${nextCount}` : `Added Page ${nextCount}`);
                setTimeout(() => setSuccess(null), 1600);
                return;
            }

            let outputCanvas = canvas;
            let appliedPerspective = false;
            if (shouldWarp) {
                const rawImgData = ctx.getImageData(0, 0, capW, capH);
                const warpedRes = await processScanPixelsInWorker({
                    rgba: rawImgData.data,
                    width: capW,
                    height: capH,
                    hasWarp: true,
                    quadPct: autoFitResult.quad,
                    targetAspect,
                    maxDim: LIVE_CAPTURE_MAX_DIM,
                    filter: 'original',
                    brightness: 100,
                    contrast: 100,
                    transfer: true
                });
                outputCanvas = putRgbaToCanvas(warpedRes.data, warpedRes.width, warpedRes.height, canvas);
                appliedPerspective = true;
            }

            const blob = await canvasToJpgBlob(outputCanvas, 0.96);
            releaseCanvasMemory(outputCanvas);
            editorRawBlobRef.current = blob;
            const rawUrl = trackUrl(URL.createObjectURL(blob));

            stopCamera();
            setEditingPageId(null);
            setEditorOcrText('');
            setSettings(profileSettings);
            setEditorTab('filter');
            setEditorSourceUrl(rawUrl);

            if (appliedPerspective) {
                const label = docPreset === 'a4' || docPreset === 'letter'
                    ? `Fitted to ${docPreset.toUpperCase()}`
                    : hasPerspectiveSkew(autoFitResult.quad)
                        ? 'Perspective corrected'
                        : 'Edges fitted';
                setSuccess(label);
                setTimeout(() => setSuccess(null), 2000);
            }
        } catch {
            setError('Could not capture photo from camera.');
        } finally {
            captureBusyRef.current = false;
        }
    }, [autoFitEnabled, batchMode, docOrientation, docPreset, getProfileSettings, scanProfile, stopCamera]);

    // Worker-offloaded rAF-throttled detection + sharpness/stability auto-capture with 0 unnecessary re-renders
    useEffect(() => {
        if (!isCameraActive || !cameraReady) return undefined;

        let cancelled = false;
        let detectRafId = null;

        const syncOverlayClasses = (detected) => {
            if (quadSvgRef.current) {
                quadSvgRef.current.classList.toggle('is-detected', Boolean(detected));
            }
            for (const key of ['tl', 'tr', 'br', 'bl']) {
                const dot = cornerDotRefs.current[key];
                if (dot) dot.classList.toggle('is-detected', Boolean(detected));
            }
        };

        const syncShutterRing = (pct) => {
            if (shutterRingRef.current) {
                const circumference = 176;
                const offset = circumference - (circumference * Math.max(0, Math.min(100, pct))) / 100;
                shutterRingRef.current.style.strokeDashoffset = `${offset}`;
                shutterRingRef.current.style.opacity = pct > 5 ? '1' : '0';
            }
        };

        const resolveGuideQuadForOverlay = (bounds) => {
            if (!autoFitEnabled || docPreset === 'full') {
                return cropToQuad({ cropTop: 3, cropBottom: 3, cropLeft: 3, cropRight: 3 });
            }
            if (docPreset === 'auto') {
                return (bounds.detected && bounds.quad)
                    ? bounds.quad
                    : cropToQuad({ cropTop: 6, cropBottom: 6, cropLeft: 6, cropRight: 6 });
            }
            if (bounds.detected && bounds.quad) {
                return bounds.quad;
            }
            const vEl = videoRef.current;
            return cropToQuad(computeAspectFitCrop(vEl?.videoWidth || 1280, vEl?.videoHeight || 720, docPreset, docOrientation));
        };

        const tickDetect = async (now) => {
            if (cancelled) return;
            detectRafId = requestAnimationFrame(tickDetect);

            if (document.hidden || detectBusyRef.current || captureBusyRef.current) return;
            if (now - lastDetectAtRef.current < LIVE_DETECT_INTERVAL_MS) return;

            const video = videoRef.current;
            if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;

            const prevDetectAt = lastDetectAtRef.current || now;
            const elapsedMs = Math.min(350, Math.max(40, now - prevDetectAt));
            lastDetectAtRef.current = now;
            updateLiveVideoBox();

            const targetW = 160;
            const targetH = Math.max(48, Math.round((video.videoHeight / video.videoWidth) * targetW));
            if (!analysisCanvasRef.current) {
                analysisCanvasRef.current = document.createElement('canvas');
            }
            const work = analysisCanvasRef.current;
            if (work.width !== targetW || work.height !== targetH) {
                work.width = targetW;
                work.height = targetH;
            }
            const ctx = work.getContext('2d', { willReadFrequently: true, alpha: false });
            if (!ctx) return;

            ctx.drawImage(video, 0, 0, targetW, targetH);
            const imgData = ctx.getImageData(0, 0, targetW, targetH);

            detectBusyRef.current = true;
            try {
                const rawQuad = await detectDocumentInWorker(imgData.data, targetW, targetH, {
                    measureSharpness: autoSnapEnabled,
                    transfer: true
                });
                if (cancelled) return;

                const smoothed = smoothDocumentQuad(liveBoundsRef.current, rawQuad, 0.4, 3);
                liveBoundsRef.current = smoothed;
                targetGuideQuadRef.current = resolveGuideQuadForOverlay(smoothed);
                syncOverlayClasses(smoothed.detected);

                // Reset batch duplicate-capture lock once page shifts or exits view
                if (awaitResetAfterCaptureRef.current) {
                    if (!rawQuad.detected || smoothed.maxDelta > 4.5) {
                        awaitResetAfterCaptureRef.current = false;
                    }
                }

                const speedCfg = AUTO_CAPTURE_SPEED_PRESETS[autoCaptureSpeed] || AUTO_CAPTURE_SPEED_PRESETS.balanced;
                const isSharp = !autoSnapEnabled || (rawQuad.sharpness || 0) >= speedCfg.minSharpness;
                const isReliable = smoothed.detected && smoothed.confidence >= speedCfg.minConfidence;

                let phase = 'searching';
                let pct = 0;

                if (smoothed.detected) {
                    if (autoSnapEnabled) {
                        if (!isSharp) {
                            steadyMsRef.current = Math.max(0, steadyMsRef.current - elapsedMs * 0.5);
                            phase = 'blurry';
                        } else if (
                            isReliable &&
                            smoothed.maxDelta <= speedCfg.maxCornerDelta &&
                            !awaitResetAfterCaptureRef.current
                        ) {
                            steadyMsRef.current = Math.min(speedCfg.holdMs, steadyMsRef.current + elapsedMs);
                            pct = Math.round((steadyMsRef.current / speedCfg.holdMs) * 100);
                            phase = pct >= 100 ? 'locked' : 'holding';
                        } else {
                            steadyMsRef.current = Math.max(0, steadyMsRef.current - elapsedMs * 0.65);
                            phase = 'locked';
                        }
                    } else {
                        steadyMsRef.current = 0;
                        phase = 'locked';
                    }
                } else {
                    steadyMsRef.current = 0;
                }

                syncShutterRing(autoSnapEnabled ? pct : 0);

                const skew = smoothed.detected && hasPerspectiveSkew(smoothed.quad);
                const quantizedPct = Math.min(100, Math.round(pct / 25) * 25);
                const prevUi = camGuideStateRef.current;
                if (
                    prevUi.detected !== smoothed.detected ||
                    prevUi.skew !== skew ||
                    prevUi.phase !== phase ||
                    prevUi.progress !== quantizedPct
                ) {
                    const nextUi = { detected: smoothed.detected, skew, phase, progress: quantizedPct };
                    camGuideStateRef.current = nextUi;
                    setCamGuideUi(nextUi);
                }

                if (
                    autoSnapEnabled &&
                    pct >= 100 &&
                    !autoSnapLockRef.current &&
                    !awaitResetAfterCaptureRef.current
                ) {
                    autoSnapLockRef.current = true;
                    capturePhoto();
                }
            } catch {
                // Ignore transient worker cancellation on unmount/stop
            } finally {
                detectBusyRef.current = false;
            }
        };

        detectRafId = requestAnimationFrame(tickDetect);
        window.addEventListener('resize', updateLiveVideoBox);
        window.addEventListener('orientationchange', updateLiveVideoBox);
        return () => {
            cancelled = true;
            if (detectRafId !== null) cancelAnimationFrame(detectRafId);
            window.removeEventListener('resize', updateLiveVideoBox);
            window.removeEventListener('orientationchange', updateLiveVideoBox);
        };
    }, [
        isCameraActive,
        cameraReady,
        autoSnapEnabled,
        autoCaptureSpeed,
        autoFitEnabled,
        docPreset,
        docOrientation,
        capturePhoto,
        updateLiveVideoBox
    ]);

    const computeDetectionDims = (rawW, rawH) => {
        const minTarget = 120;
        const maxTarget = 260;
        const desiredScale = Math.min(maxTarget / Math.max(rawW, rawH), Math.max(180 / rawW, minTarget / Math.min(rawW, rawH)));
        return {
            sampleW: Math.max(64, Math.round(rawW * desiredScale)),
            sampleH: Math.max(64, Math.round(rawH * desiredScale))
        };
    };

    const handleAutoFitEditorPage = async () => {
        const targetSrc = orientedPreviewUrl || editorSourceUrl;
        if (!targetSrc) return;
        try {
            const img = await loadBitmapOrImage(targetSrc);
            const rawW = img.naturalWidth || img.width;
            const rawH = img.naturalHeight || img.height;
            if (!rawW || !rawH) return;

            const { sampleW, sampleH } = computeDetectionDims(rawW, rawH);
            const canvas = document.createElement('canvas');
            canvas.width = sampleW;
            canvas.height = sampleH;
            const ctx = canvas.getContext('2d', { willReadFrequently: true, alpha: false });
            ctx.drawImage(img, 0, 0, sampleW, sampleH);
            const { data } = ctx.getImageData(0, 0, sampleW, sampleH);
            releaseCanvasMemory(canvas);

            const detected = await detectDocumentInWorker(data, sampleW, sampleH, {
                measureSharpness: false,
                transfer: true
            });
            const fallbackA4 = computeAspectFitCrop(rawW, rawH, 'a4', rawW > rawH ? 'landscape' : 'portrait');
            const targetQuad = detected.detected ? detected.quad : cropToQuad(fallbackA4);

            setSettings((s) => ({
                ...s,
                quad: targetQuad,
                cropTop: 0,
                cropBottom: 0,
                cropLeft: 0,
                cropRight: 0
            }));
            setSuccess(detected.detected
                ? (hasPerspectiveSkew(detected.quad) ? 'Detected tilted corners — drag pins or Add Page to deskew.' : 'Auto-fitted page borders.')
                : 'Fitted corners to A4 proportion.');
            setTimeout(() => setSuccess(null), 2400);
        } catch {
            setError('Could not detect page edges cleanly.');
        }
    };

    const handleEditorCornerPointerDown = (cornerKey) => (e) => {
        e.preventDefault();
        e.stopPropagation();
        setDraggingCorner(cornerKey);
        const frameEl = editorPreviewRef.current;
        if (!frameEl) return;

        const updatePoint = (clientX, clientY) => {
            const rect = frameEl.getBoundingClientRect();
            const nx = Number(Math.max(0, Math.min(100, ((clientX - rect.left) / Math.max(1, rect.width)) * 100)).toFixed(1));
            const ny = Number(Math.max(0, Math.min(100, ((clientY - rect.top) / Math.max(1, rect.height)) * 100)).toFixed(1));
            setSettings((prev) => ({
                ...prev,
                quad: {
                    ...(prev.quad || IDENTITY_QUAD),
                    [cornerKey]: { x: nx, y: ny }
                }
            }));
        };

        updatePoint(e.clientX, e.clientY);

        const onMove = (ev) => updatePoint(ev.clientX, ev.clientY);
        const onUp = () => {
            setDraggingCorner(null);
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            window.removeEventListener('pointercancel', onUp);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
    };

    const detectInitialQuadFromUrl = async (imgUrl) => {
        try {
            const img = await loadBitmapOrImage(imgUrl);
            const rawW = img.naturalWidth || img.width;
            const rawH = img.naturalHeight || img.height;
            if (!rawW || !rawH) return IDENTITY_QUAD;
            const { sampleW, sampleH } = computeDetectionDims(rawW, rawH);
            const canvas = document.createElement('canvas');
            canvas.width = sampleW;
            canvas.height = sampleH;
            const ctx = canvas.getContext('2d', { willReadFrequently: true, alpha: false });
            ctx.drawImage(img, 0, 0, sampleW, sampleH);
            const { data } = ctx.getImageData(0, 0, sampleW, sampleH);
            releaseCanvasMemory(canvas);
            const detected = await detectDocumentInWorker(data, sampleW, sampleH, {
                measureSharpness: false,
                transfer: true
            });
            return detected.detected ? detected.quad : IDENTITY_QUAD;
        } catch {
            return IDENTITY_QUAD;
        }
    };

    const handleFilesIncoming = async (incomingFiles) => {
        const validImages = Array.from(incomingFiles || []).filter(
            (f) => f && ((f.type && f.type.startsWith('image/')) || /\.(png|jpe?g|webp|bmp|gif)$/i.test(f.name || ''))
        );
        if (validImages.length === 0) {
            setError('Please upload valid note images (JPG, PNG, WebP).');
            return;
        }

        stopCamera();
        setScanResult(null);
        setError(null);
        const baseSettings = getProfileSettings(scanProfile);

        if (validImages.length === 1 && scannedPages.length === 0 && !editorSourceUrl) {
            const stableBlob = await cloneToStableBlob(validImages[0]);
            editorRawBlobRef.current = stableBlob;
            const rawUrl = trackUrl(URL.createObjectURL(stableBlob));
            const autoQuad = await detectInitialQuadFromUrl(rawUrl);
            setEditingPageId(null);
            setEditorOcrText('');
            setSettings({ ...baseSettings, quad: autoQuad });
            setEditorTab('filter');
            setEditorSourceUrl(rawUrl);
            if (!isIdentityQuad(autoQuad)) {
                setSuccess('Auto-detected document boundaries');
                setTimeout(() => setSuccess(null), 2000);
            }
            return;
        }

        // Fast batch import preserving immutable memory blobs + automatic edge detection on every uploaded photo
        setProcessing(true);
        const imported = [];
        try {
            for (let i = 0; i < validImages.length; i++) {
                setBatchStatus(`Enhancing photo ${i + 1}/${validImages.length}...`);
                const stableBlob = await cloneToStableBlob(validImages[i]);
                const rawUrl = trackUrl(URL.createObjectURL(stableBlob));
                const autoQuad = await detectInitialQuadFromUrl(rawUrl);
                const itemSettings = { ...baseSettings, quad: autoQuad };
                const result = await processScannedImageBlob(rawUrl, itemSettings);
                imported.push({
                    id: `sc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                    rawUrl,
                    rawBlob: stableBlob,
                    previewUrl: result.previewUrl,
                    blob: result.blob,
                    settings: itemSettings,
                    ocrText: ''
                });
            }
            setScannedPages((prev) => [...prev, ...imported]);
            setSuccess(`Added ${imported.length} scanned ${imported.length === 1 ? 'page' : 'pages'}.`);
            setTimeout(() => setSuccess(null), 2200);
        } catch (err) {
            setError(err.message || 'Could not process selected images.');
        } finally {
            setProcessing(false);
            setBatchStatus('');
        }
    };

    const handleFileUpload = (e) => {
        if (e.target.files?.length) {
            handleFilesIncoming(e.target.files);
        }
        e.target.value = '';
    };

    const handleSaveEditorPage = async () => {
        if (!editorSourceUrl && !editorRawBlobRef.current) return;
        setProcessing(true);
        setBatchStatus('Applying scan filters...');

        try {
            let sourceToProcess = editorSourceUrl;
            let result;
            try {
                result = await processScannedImageBlob(sourceToProcess, settings);
            } catch {
                if (editorRawBlobRef.current) {
                    sourceToProcess = trackUrl(URL.createObjectURL(editorRawBlobRef.current));
                    result = await processScannedImageBlob(sourceToProcess, settings);
                } else {
                    throw new Error('Source image missing.');
                }
            }

            if (editingPageId) {
                setScannedPages((prev) => prev.map((p) => (
                    p.id === editingPageId
                        ? {
                            ...p,
                            previewUrl: result.previewUrl,
                            blob: result.blob,
                            rawBlob: p.rawBlob || editorRawBlobRef.current,
                            settings: { ...settings },
                            ocrText: editorOcrText
                        }
                        : p
                )));
                setSuccess('Updated scanned page.');
            } else {
                setScannedPages((prev) => [
                    ...prev,
                    {
                        id: `sc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                        rawUrl: sourceToProcess,
                        rawBlob: editorRawBlobRef.current,
                        previewUrl: result.previewUrl,
                        blob: result.blob,
                        settings: { ...settings },
                        ocrText: editorOcrText
                    }
                ]);
                setSuccess('Added scanned page to deck.');
            }

            editorRawBlobRef.current = null;
            setEditorSourceUrl(null);
            setEditingPageId(null);
            setEditorOcrText('');
            setTimeout(() => setSuccess(null), 2000);
        } catch (err) {
            console.error('Filter processing failed:', err);
            setError('Failed to apply scan filters to image.');
        } finally {
            setProcessing(false);
            setBatchStatus('');
        }
    };

    const handleEditDeckPage = (page) => {
        const stableBlob = page.rawBlob || page.blob || null;
        editorRawBlobRef.current = stableBlob;
        const nextUrl = stableBlob ? trackUrl(URL.createObjectURL(stableBlob)) : (page.rawUrl || page.previewUrl);
        setEditingPageId(page.id);
        setSettings(page.settings || DEFAULT_SETTINGS);
        setEditorOcrText(page.ocrText || '');
        setEditorTab('filter');
        setEditorSourceUrl(nextUrl);
    };

    const handleRotateDeckPage = async (page) => {
        const sourceBlob = page.rawBlob || page.blob;
        const srcUrl = sourceBlob ? trackUrl(URL.createObjectURL(sourceBlob)) : (page.rawUrl || page.previewUrl);
        if (!srcUrl) return;
        const nextSettings = {
            ...(page.settings || DEFAULT_SETTINGS),
            rotation: (((page.settings?.rotation || 0) + 90) % 360)
        };
        try {
            const result = await processScannedImageBlob(srcUrl, nextSettings);
            setScannedPages((prev) => prev.map((p) => (
                p.id === page.id
                    ? { ...p, previewUrl: result.previewUrl, blob: result.blob, settings: nextSettings }
                    : p
            )));
        } catch {
            setError('Could not rotate scanned page.');
        }
    };

    const handleDragEnd = (event) => {
        const { active, over } = event;
        if (!over || active.id === over.id) return;
        setScannedPages((items) => {
            const oldIdx = items.findIndex((p) => p.id === active.id);
            const newIdx = items.findIndex((p) => p.id === over.id);
            if (oldIdx === -1 || newIdx === -1) return items;
            return arrayMove(items, oldIdx, newIdx);
        });
    };

    const handleDeletePage = (index) => {
        const target = scannedPages[index];
        if (!target) return;
        setScannedPages((prev) => prev.filter((_, idx) => idx !== index));
        setDeletedHistory((prev) => [...prev, { page: target, index }]);
        if (fullscreenPage?.id === target.id) setFullscreenPage(null);
    };

    const handleUndoDelete = useCallback(() => {
        if (!deletedHistory.length) return;
        const latest = deletedHistory[deletedHistory.length - 1];
        setDeletedHistory((prev) => prev.slice(0, -1));
        setScannedPages((cur) => {
            if (cur.some((p) => p.id === latest.page.id)) return cur;
            const copy = [...cur];
            const safeIdx = Math.max(0, Math.min(latest.index, copy.length));
            copy.splice(safeIdx, 0, latest.page);
            return copy;
        });
    }, [deletedHistory]);

    const handleRestoreAllDeleted = () => {
        if (!deletedHistory.length) return;
        setScannedPages((cur) => {
            const copy = [...cur];
            for (let i = deletedHistory.length - 1; i >= 0; i--) {
                const entry = deletedHistory[i];
                if (!copy.some((p) => p.id === entry.page.id)) {
                    const safeIdx = Math.max(0, Math.min(entry.index, copy.length));
                    copy.splice(safeIdx, 0, entry.page);
                }
            }
            return copy;
        });
        setDeletedHistory([]);
    };

    useEffect(() => {
        const handleKeyDown = (e) => {
            if (fullscreenPage) {
                const idx = scannedPages.findIndex((p) => p.id === fullscreenPage.id);
                if (e.key === 'ArrowLeft' && idx > 0) setFullscreenPage(scannedPages[idx - 1]);
                else if (e.key === 'ArrowRight' && idx < scannedPages.length - 1) setFullscreenPage(scannedPages[idx + 1]);
                else if (e.key === 'Escape') setFullscreenPage(null);
            } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
                const tag = document.activeElement?.tagName?.toLowerCase();
                if (tag === 'input' || tag === 'textarea') return;
                if (deletedHistory.length > 0 && !scanResult && !editorSourceUrl) {
                    e.preventDefault();
                    handleUndoDelete();
                }
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [fullscreenPage, scannedPages, deletedHistory.length, scanResult, editorSourceUrl, handleUndoDelete]);

    const triggerBlobDownload = (url, fileName) => {
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const handleCompilePdf = async () => {
        if (scannedPages.length === 0) return;
        setProcessing(true);
        setBatchStatus('Building PDF...');
        setError(null);

        try {
            const pdfDoc = await PDFDocument.create();
            const hasSearchableOcr = scannedPages.some((p) => normalizeOcrText(p.ocrText || '').length > 0);
            const ocrFont = hasSearchableOcr ? await pdfDoc.embedFont(StandardFonts.Helvetica) : null;

            for (let i = 0; i < scannedPages.length; i++) {
                setBatchStatus(`Embedding page ${i + 1}/${scannedPages.length}...`);
                const bytes = await scannedPages[i].blob.arrayBuffer();
                const embeddedImage = await pdfDoc.embedJpg(bytes);
                const page = pdfDoc.addPage([embeddedImage.width, embeddedImage.height]);
                page.drawImage(embeddedImage, {
                    x: 0,
                    y: 0,
                    width: embeddedImage.width,
                    height: embeddedImage.height
                });

                const safeOcr = normalizeOcrText(scannedPages[i].ocrText || '')
                    .replace(/[^\x20-\x7E\n]/g, ' ')
                    .trim();
                if (ocrFont && safeOcr) {
                    const ocrLines = safeOcr.split('\n').slice(0, 120);
                    const stepY = Math.max(10, Math.floor((embeddedImage.height - 40) / Math.max(1, ocrLines.length)));
                    ocrLines.forEach((line, lineIdx) => {
                        if (!line.trim()) return;
                        page.drawText(line.slice(0, 160), {
                            x: 24,
                            y: Math.max(16, embeddedImage.height - 28 - lineIdx * stepY),
                            size: 9,
                            font: ocrFont,
                            color: rgb(0, 0, 0),
                            opacity: 0
                        });
                    });
                }
            }

            const pdfBytes = await pdfDoc.save();
            const blob = new Blob([pdfBytes], { type: 'application/pdf' });
            const rawBase = (outputName || 'scanned_notes').trim().replace(/\.pdf$/i, '') || 'scanned_notes';
            const finalName = `${rawBase}.pdf`;

            revokeResultUrl();
            const url = URL.createObjectURL(blob);
            resultUrlRef.current = url;
            triggerBlobDownload(url, finalName);

            setScanResult({
                fileName: finalName,
                pageCount: scannedPages.length,
                sizeBytes: blob.size,
                blob,
                previewThumb: scannedPages[0]?.previewUrl || null,
                hasSearchableOcr
            });
            setSuccess(hasSearchableOcr ? 'Searchable OCR PDF downloaded!' : 'Scanned PDF downloaded!');
            setTimeout(() => setSuccess(null), 2600);
        } catch (err) {
            console.error('Compilation error:', err);
            setError('Failed to build scanned PDF.');
        } finally {
            setProcessing(false);
            setBatchStatus('');
        }
    };

    const handleRunPageOcr = async () => {
        if (!editorSourceUrl || ocrBusy) return;
        setOcrBusy(true);
        setOcrStatus('Preparing OCR...');
        setError(null);
        try {
            const enhanced = await processScannedImageBlob(editorSourceUrl, settings);
            trackUrl(enhanced.previewUrl);
            const [result] = await recognizePagesOcr([enhanced.blob], {
                onProgress: ({ percent = 0 }) => {
                    setOcrStatus(`Reading text ${Math.round(percent)}%`);
                }
            });
            const extracted = normalizeOcrText(result?.text || '');
            setEditorOcrText(extracted);
            setSuccess(extracted ? 'Text extracted from page!' : 'No clear printed text detected.');
            setTimeout(() => setSuccess(null), 2400);
        } catch (err) {
            setError(err.message || 'Could not extract text from this image.');
        } finally {
            setOcrBusy(false);
            setOcrStatus('');
        }
    };

    const handleRunDeckOcr = async () => {
        if (scannedPages.length === 0 || ocrBusy) return;
        setOcrBusy(true);
        setOcrStatus(`Scanning text 0/${scannedPages.length}...`);
        setError(null);
        try {
            const pending = scannedPages
                .map((p, idx) => ({ page: p, idx }))
                .filter(({ page }) => !normalizeOcrText(page.ocrText || ''));

            if (pending.length > 0) {
                const results = await recognizePagesOcr(
                    pending.map(({ page }) => page.blob || page.previewUrl),
                    {
                        onProgress: ({ pageIndex = 0, totalPages = pending.length, percent = 0 }) => {
                            setOcrStatus(`OCR Page ${pageIndex + 1}/${totalPages} (${Math.round(percent)}%)`);
                        }
                    }
                );
                const textById = new Map();
                pending.forEach(({ page }, rIdx) => {
                    textById.set(page.id, results[rIdx]?.text || '');
                });
                setScannedPages((prev) => prev.map((p) => (
                    textById.has(p.id) ? { ...p, ocrText: textById.get(p.id) } : p
                )));
            }
            setOcrModalOpen(true);
            setSuccess('OCR complete — searchable PDF ready!');
            setTimeout(() => setSuccess(null), 2400);
        } catch (err) {
            setError(err.message || 'Could not run OCR on scanned pages.');
        } finally {
            setOcrBusy(false);
            setOcrStatus('');
        }
    };

    const handleCopyText = async (text) => {
        const clean = normalizeOcrText(text || '');
        if (!clean) return;
        try {
            await navigator.clipboard.writeText(clean);
            setSuccess('Copied OCR text to clipboard.');
            setTimeout(() => setSuccess(null), 2000);
        } catch {
            setError('Clipboard permission unavailable.');
        }
    };

    const handleDownloadOcrTxt = () => {
        const combined = combineDeckOcrText(scannedPages);
        if (!combined) return;
        const base = (outputName || 'scanned_notes').trim().replace(/\.pdf$/i, '') || 'scanned_notes';
        const txtBlob = new Blob([combined], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(txtBlob);
        triggerBlobDownload(url, `${base}_ocr.txt`);
        setTimeout(() => URL.revokeObjectURL(url), 1500);
    };

    const handleCompileZip = async () => {
        if (scannedPages.length === 0) return;
        setProcessing(true);
        setBatchStatus('Packaging ZIP...');
        setError(null);

        try {
            const zip = new JSZip();
            const base = (outputName || 'scanned_notes').trim().replace(/\.pdf$/i, '') || 'scanned_notes';

            for (let i = 0; i < scannedPages.length; i++) {
                const bytes = await scannedPages[i].blob.arrayBuffer();
                zip.file(`${base}_page_${String(i + 1).padStart(3, '0')}.jpg`, bytes);
            }

            const zipBlob = await zip.generateAsync({ type: 'blob' });
            const url = URL.createObjectURL(zipBlob);
            triggerBlobDownload(url, `${base}_pages.zip`);
            setTimeout(() => URL.revokeObjectURL(url), 1500);

            setSuccess('Scanned pages ZIP downloaded!');
            setTimeout(() => setSuccess(null), 2600);
        } catch (err) {
            console.error('ZIP error:', err);
            setError('Failed to export scanned pages as ZIP.');
        } finally {
            setProcessing(false);
            setBatchStatus('');
        }
    };

    const handleDownloadAgain = () => {
        if (!scanResult || !resultUrlRef.current) return;
        triggerBlobDownload(resultUrlRef.current, scanResult.fileName);
    };

    const chainTools = useMemo(() => getChainTargets('scanner', 1), []);

    const handleSendToTool = async (tool) => {
        if (!scanResult?.blob || handoffBusyId) return;
        setHandoffBusyId(tool.id);
        try {
            const outFile = new File([scanResult.blob], scanResult.fileName, {
                type: 'application/pdf',
                lastModified: Date.now()
            });
            setHandoffFiles([outFile], 'scanner');
            navigate(`${tool.route}?handoff=1`);
        } catch (err) {
            setError(err.message || 'Could not pass file to the selected tool.');
        } finally {
            setHandoffBusyId(null);
        }
    };

    const resetScanSession = () => {
        stopCamera();
        revokeAllTrackedUrls();
        revokeResultUrl();
        setScannedPages([]);
        setDeletedHistory([]);
        setEditorSourceUrl(null);
        setEditingPageId(null);
        setEditorOcrText('');
        setOcrModalOpen(false);
        setScanResult(null);
        setFullscreenPage(null);
        setOutputName('scanned_notes');
        setError(null);
        setSuccess(null);
    };

    const totalDeckBytes = scannedPages.reduce((sum, p) => sum + (p.blob?.size || 0), 0);
    const ocrReadyCount = scannedPages.filter((p) => normalizeOcrText(p.ocrText || '').length > 0).length;
    const combinedDeckOcr = useMemo(() => combineDeckOcrText(scannedPages), [scannedPages]);
    const hasDeckWorkspace = scannedPages.length > 0 && !isCameraActive && !editorSourceUrl && !scanResult;

    const previewFilterCss = `brightness(${settings.brightness}%) contrast(${settings.contrast}%) ${settings.filter === 'grayscale' ? 'grayscale(1)' :
        settings.filter === 'monochrome' ? 'contrast(2.1) grayscale(1)' :
            settings.filter === 'magic' ? 'brightness(1.06) contrast(1.22)' :
                settings.filter === 'color_doc' ? 'saturate(1.22) contrast(1.12)' :
                    settings.filter === 'invert' ? 'invert(1)' : ''
        }`;

    const liveGuideQuad = useMemo(() => {
        const bounds = liveBoundsRef.current;
        if (!autoFitEnabled || docPreset === 'full') {
            return cropToQuad({ cropTop: 3, cropBottom: 3, cropLeft: 3, cropRight: 3 });
        }
        if (docPreset === 'auto') {
            return (bounds.detected && bounds.quad)
                ? bounds.quad
                : cropToQuad({ cropTop: 6, cropBottom: 6, cropLeft: 6, cropRight: 6 });
        }
        if (bounds.detected && bounds.quad) {
            return bounds.quad;
        }
        return cropToQuad(computeAspectFitCrop(videoDims.width, videoDims.height, docPreset, docOrientation));
    }, [autoFitEnabled, docPreset, docOrientation, videoDims.width, videoDims.height]);

    useEffect(() => {
        targetGuideQuadRef.current = liveGuideQuad;
    }, [liveGuideQuad]);

    // 60fps butter-smooth SVG polygon, cutout mask & corner dot interpolation via direct DOM refs
    useEffect(() => {
        if (!isCameraActive || !cameraReady || videoBox.width <= 0) return undefined;

        let rafId = null;
        const corners = ['tl', 'tr', 'br', 'bl'];
        const applyQuadToDom = (q) => {
            if (quadMaskRef.current) {
                quadMaskRef.current.setAttribute(
                    'd',
                    `M 0 0 H 100 V 100 H 0 Z M ${q.tl.x.toFixed(2)} ${q.tl.y.toFixed(2)} L ${q.tr.x.toFixed(2)} ${q.tr.y.toFixed(2)} L ${q.br.x.toFixed(2)} ${q.br.y.toFixed(2)} L ${q.bl.x.toFixed(2)} ${q.bl.y.toFixed(2)} Z`
                );
            }
            if (quadPolyRef.current) {
                quadPolyRef.current.setAttribute(
                    'points',
                    `${q.tl.x.toFixed(2)},${q.tl.y.toFixed(2)} ${q.tr.x.toFixed(2)},${q.tr.y.toFixed(2)} ${q.br.x.toFixed(2)},${q.br.y.toFixed(2)} ${q.bl.x.toFixed(2)},${q.bl.y.toFixed(2)}`
                );
            }
            for (const key of corners) {
                const dot = cornerDotRefs.current[key];
                if (dot) {
                    dot.style.left = `${q[key].x.toFixed(2)}%`;
                    dot.style.top = `${q[key].y.toFixed(2)}%`;
                }
            }
        };

        renderedQuadRef.current = {
            tl: { ...targetGuideQuadRef.current.tl },
            tr: { ...targetGuideQuadRef.current.tr },
            br: { ...targetGuideQuadRef.current.br },
            bl: { ...targetGuideQuadRef.current.bl }
        };
        applyQuadToDom(renderedQuadRef.current);

        const stepFrame = () => {
            const target = targetGuideQuadRef.current;
            const cur = renderedQuadRef.current;
            const ease = 0.24;
            for (const key of corners) {
                cur[key].x += (target[key].x - cur[key].x) * ease;
                cur[key].y += (target[key].y - cur[key].y) * ease;
            }
            applyQuadToDom(cur);
            rafId = requestAnimationFrame(stepFrame);
        };

        rafId = requestAnimationFrame(stepFrame);
        return () => {
            if (rafId !== null) cancelAnimationFrame(rafId);
        };
    }, [isCameraActive, cameraReady, videoBox.width]);

    return (
        <main className="container pop-in scanner-container">
            <SEO
                title="Quick Scanner - Scan Physical Notes to PDF Free"
                description="Convert physical paper notes and documents into high-quality digital PDF scans. Clean, fast, and free mobile document scanner on Noteground."
                canonicalPath="/workspace/scanner"
                structuredData={buildToolStructuredData({
                    name: 'Quick Scanner - Scan Physical Notes to PDF Free',
                    description: 'Convert physical paper notes and documents into high-quality digital PDF scans. Clean, fast, and free mobile document scanner on Noteground.',
                    path: '/workspace/scanner'
                })}
            />

            <header className="sc-header">
                <div className="sc-header-left">
                    <button
                        type="button"
                        onClick={() => {
                            if (scanResult) setScanResult(null);
                            else if (editorSourceUrl) {
                                setEditorSourceUrl(null);
                                setEditingPageId(null);
                            } else if (isCameraActive) stopCamera();
                            else navigate('/workspace');
                        }}
                        className="sc-bare-back-btn"
                        aria-label="Back"
                        title="Back"
                    >
                        <ChevronLeft size={20} strokeWidth={2.1} />
                    </button>
                    <div className="sc-header-brand">
                        <Scan size={17} strokeWidth={2} className="sc-brand-icon" />
                        <h1 className="sc-title">Quick Scanner</h1>
                    </div>
                </div>

                <div className="sc-header-actions">
                    {hasDeckWorkspace && deletedHistory.length > 0 && (
                        <button
                            type="button"
                            onClick={handleUndoDelete}
                            className="sc-undo-inline-btn"
                            title="Undo last deleted page"
                        >
                            <RotateCcw size={13} strokeWidth={2.2} />
                            <span>Undo</span>
                        </button>
                    )}
                    {(scannedPages.length > 0 || scanResult) && (
                        <button
                            type="button"
                            onClick={resetScanSession}
                            className="sc-bare-clear-btn"
                            title="Clear session"
                        >
                            <X size={14} strokeWidth={2.1} />
                            <span>{scanResult ? 'New Scan' : 'Clear'}</span>
                        </button>
                    )}
                </div>
            </header>

            <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileUpload}
                accept="image/*"
                multiple
                style={{ display: 'none' }}
            />

            {scanResult ? (
                <section className="sc-complete-wrap" aria-label="Scanned PDF Ready">
                    <div className="sc-complete-card">
                        <div className="sc-complete-top">
                            <span className="sc-complete-badge">
                                <Check size={13} strokeWidth={2.5} />
                                <span>Download Complete</span>
                            </span>
                            <h2 className="sc-complete-heading">Your scanned PDF is ready</h2>
                        </div>

                        <div className="sc-final-file-well">
                            <div className="sc-final-file-row">
                                <div className="sc-final-thumb">
                                    {scanResult.previewThumb ? (
                                        <img src={scanResult.previewThumb} alt={`${scanResult.fileName} cover`} />
                                    ) : (
                                        <FileText size={20} color="#06b5d4" />
                                    )}
                                </div>
                                <div className="sc-final-meta-col">
                                    <p className="sc-final-filename">{scanResult.fileName}</p>
                                    <p className="sc-final-specs">
                                        {scanResult.pageCount} {scanResult.pageCount === 1 ? 'page' : 'pages'} · {formatBytesCompact(scanResult.sizeBytes)}
                                        {scanResult.hasSearchableOcr ? ' · Searchable OCR' : ''}
                                    </p>
                                </div>
                            </div>
                        </div>

                        <div className="sc-complete-actions">
                            <button
                                type="button"
                                onClick={handleDownloadAgain}
                                className="sc-export-btn sc-download-again-btn"
                            >
                                <Download size={15} />
                                <span>Download Again</span>
                            </button>
                            {combinedDeckOcr && (
                                <button
                                    type="button"
                                    onClick={() => handleCopyText(combinedDeckOcr)}
                                    className="sc-secondary-pill-btn"
                                >
                                    <Copy size={14} />
                                    <span>Copy OCR</span>
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => setScanResult(null)}
                                className="sc-secondary-pill-btn"
                            >
                                <ChevronLeft size={14} />
                                <span>Back to Deck</span>
                            </button>
                        </div>
                    </div>

                    <div className="sc-other-tools-section">
                        <div className="sc-other-tools-header">
                            <h3>Other Tools</h3>
                            <button
                                type="button"
                                onClick={() => navigate('/workspace')}
                                className="sc-all-tools-link"
                            >
                                <span>All Tools</span>
                                <ArrowRight size={13} />
                            </button>
                        </div>

                        <div className="sc-other-tools-grid">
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
                                        className="sc-other-tool-card"
                                    >
                                        <span className="sc-other-tool-icon">
                                            {isBusy ? <RotateCw size={16} className="spin" /> : <ToolIcon size={16} strokeWidth={2} />}
                                        </span>
                                        <span className="sc-other-tool-text">
                                            <strong>{tool.label}</strong>
                                            <span>{meta.desc}</span>
                                        </span>
                                        <ArrowRight size={13} className="sc-other-tool-arrow" />
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </section>
            ) : editorSourceUrl ? (
                <section className="sc-editor-wrap">
                    <div className="sc-editor-card">
                        <div className="sc-editor-top">
                            <div>
                                <h2 className="sc-section-title">
                                    {editingPageId ? 'Edit Page' : 'Adjust Scan'}
                                </h2>
                            </div>
                            <div className="sc-editor-top-actions">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setEditorSourceUrl(null);
                                        setEditingPageId(null);
                                    }}
                                    className="sc-secondary-pill-btn sc-compact-btn"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    onClick={handleSaveEditorPage}
                                    disabled={processing}
                                    className="sc-export-btn sc-compact-save-btn"
                                >
                                    {processing ? <RotateCw size={14} className="spin" /> : <Check size={14} />}
                                    <span>{editingPageId ? 'Save' : 'Add'}</span>
                                </button>
                            </div>
                        </div>

                        <div className="sc-editor-workspace">
                            <div className="sc-editor-stage">
                                <div className="sc-preview-frame" ref={editorPreviewRef}>
                                    <img
                                        src={orientedPreviewUrl || editorSourceUrl}
                                        alt="Page enhancement preview"
                                        style={{ filter: previewFilterCss }}
                                        onError={handleEditorPreviewError}
                                    />
                                    {(() => {
                                        const edQuad = settings.quad || IDENTITY_QUAD;
                                        const showQuadOverlay = !isIdentityQuad(edQuad) || editorTab === 'crop';
                                        if (!showQuadOverlay) {
                                            return (
                                                <div
                                                    className="sc-crop-rect"
                                                    style={{
                                                        top: `${settings.cropTop}%`,
                                                        bottom: `${settings.cropBottom}%`,
                                                        left: `${settings.cropLeft}%`,
                                                        right: `${settings.cropRight}%`
                                                    }}
                                                />
                                            );
                                        }
                                        return (
                                            <div className="sc-editor-quad-layer">
                                                <svg className="sc-quad-svg is-detected" viewBox="0 0 100 100" preserveAspectRatio="none">
                                                    <path
                                                        className="sc-quad-mask"
                                                        fillRule="evenodd"
                                                        d={`M 0 0 H 100 V 100 H 0 Z M ${edQuad.tl.x} ${edQuad.tl.y} L ${edQuad.tr.x} ${edQuad.tr.y} L ${edQuad.br.x} ${edQuad.br.y} L ${edQuad.bl.x} ${edQuad.bl.y} Z`}
                                                    />
                                                    <polygon
                                                        className="sc-quad-poly"
                                                        points={`${edQuad.tl.x},${edQuad.tl.y} ${edQuad.tr.x},${edQuad.tr.y} ${edQuad.br.x},${edQuad.br.y} ${edQuad.bl.x},${edQuad.bl.y}`}
                                                    />
                                                </svg>
                                                {showQuadOverlay && ['tl', 'tr', 'br', 'bl'].map((cornerKey) => (
                                                    <button
                                                        key={cornerKey}
                                                        type="button"
                                                        className={`sc-quad-handle ${draggingCorner === cornerKey ? 'is-dragging' : ''}`}
                                                        style={{
                                                            left: `${edQuad[cornerKey].x}%`,
                                                            top: `${edQuad[cornerKey].y}%`
                                                        }}
                                                        onPointerDown={handleEditorCornerPointerDown(cornerKey)}
                                                        aria-label={`Drag ${cornerKey.toUpperCase()} perspective corner`}
                                                    />
                                                ))}
                                            </div>
                                        );
                                    })()}
                                </div>
                            </div>

                            <div className="sc-editor-controls">
                                <div className="sc-seg-tabs sc-seg-tabs-4">
                                    {[
                                        { id: 'filter', label: 'Filters' },
                                        { id: 'crop', label: 'Crop' },
                                        { id: 'tune', label: 'Tune' },
                                        { id: 'ocr', label: 'OCR' }
                                    ].map((tab) => (
                                        <button
                                            key={tab.id}
                                            type="button"
                                            className={`sc-seg-tab ${editorTab === tab.id ? 'active' : ''}`}
                                            onClick={() => setEditorTab(tab.id)}
                                        >
                                            {tab.label}
                                        </button>
                                    ))}
                                </div>

                                {editorTab === 'filter' && (
                                    <div className="sc-control-panel">
                                        <div className="sc-filter-pills">
                                            {FILTER_PRESETS.map((f) => (
                                                <button
                                                    key={f.id}
                                                    type="button"
                                                    className={`sc-option-pill ${settings.filter === f.id ? 'active' : ''}`}
                                                    onClick={() => setSettings((s) => ({ ...s, filter: f.id }))}
                                                >
                                                    {f.label}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {editorTab === 'crop' && (
                                    <div className="sc-control-panel">
                                        <div className="sc-transform-row">
                                            <button
                                                type="button"
                                                className="sc-option-pill active"
                                                onClick={handleAutoFitEditorPage}
                                            >
                                                <Sparkles size={12} /> <span>Auto-Fit &amp; Deskew</span>
                                            </button>
                                            {!isIdentityQuad(settings.quad) && (
                                                <button
                                                    type="button"
                                                    className="sc-option-pill"
                                                    onClick={() => setSettings((s) => ({ ...s, quad: IDENTITY_QUAD }))}
                                                >
                                                    <RotateCcw size={12} /> <span>Reset</span>
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                className="sc-option-pill"
                                                onClick={() => setSettings((s) => ({ ...s, rotation: (s.rotation + 90) % 360 }))}
                                            >
                                                <RotateCw size={12} /> <span>Rotate</span>
                                            </button>
                                            <button
                                                type="button"
                                                className={`sc-option-pill ${settings.flipH ? 'active' : ''}`}
                                                onClick={() => setSettings((s) => ({ ...s, flipH: !s.flipH }))}
                                            >
                                                <FlipHorizontal size={12} /> <span>Flip H</span>
                                            </button>
                                            <button
                                                type="button"
                                                className={`sc-option-pill ${settings.flipV ? 'active' : ''}`}
                                                onClick={() => setSettings((s) => ({ ...s, flipV: !s.flipV }))}
                                            >
                                                <FlipVertical size={12} /> <span>Flip V</span>
                                            </button>
                                        </div>

                                        <p className="sc-crop-hint">
                                            Drag corners on image to crop.
                                        </p>
                                    </div>
                                )}

                                {editorTab === 'tune' && (
                                    <div className="sc-control-panel">
                                        <div className="sc-sliders-grid">
                                            <div className="sc-slider-item">
                                                <div className="sc-slider-head">
                                                    <span>Brightness</span>
                                                    <span>{settings.brightness}%</span>
                                                </div>
                                                <input
                                                    type="range"
                                                    min="60"
                                                    max="140"
                                                    value={settings.brightness}
                                                    onChange={(e) => setSettings((s) => ({ ...s, brightness: parseInt(e.target.value, 10) || 100 }))}
                                                    className="sc-range-slider"
                                                />
                                            </div>
                                            <div className="sc-slider-item">
                                                <div className="sc-slider-head">
                                                    <span>Contrast</span>
                                                    <span>{settings.contrast}%</span>
                                                </div>
                                                <input
                                                    type="range"
                                                    min="60"
                                                    max="140"
                                                    value={settings.contrast}
                                                    onChange={(e) => setSettings((s) => ({ ...s, contrast: parseInt(e.target.value, 10) || 100 }))}
                                                    className="sc-range-slider"
                                                />
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            className="sc-reset-chip"
                                            onClick={() => setSettings(getProfileSettings(scanProfile))}
                                        >
                                            Reset defaults
                                        </button>
                                    </div>
                                )}

                                {editorTab === 'ocr' && (
                                    <div className="sc-control-panel sc-ocr-panel">
                                        <div className="sc-ocr-panel-actions">
                                            <button
                                                type="button"
                                                className="sc-option-pill active"
                                                onClick={handleRunPageOcr}
                                                disabled={ocrBusy}
                                            >
                                                {ocrBusy ? (
                                                    <>
                                                        <RotateCw size={12} className="spin" />
                                                        <span>{ocrStatus || 'Reading...'}</span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <Type size={12} />
                                                        <span>{editorOcrText ? 'Re-scan' : 'Extract'}</span>
                                                    </>
                                                )}
                                            </button>
                                            {editorOcrText && (
                                                <button
                                                    type="button"
                                                    className="sc-option-pill"
                                                    onClick={() => handleCopyText(editorOcrText)}
                                                >
                                                    <Copy size={12} />
                                                    <span>Copy</span>
                                                </button>
                                            )}
                                        </div>
                                        <textarea
                                            value={editorOcrText}
                                            onChange={(e) => setEditorOcrText(e.target.value)}
                                            placeholder="Tap Extract to pull text from this page..."
                                            rows={5}
                                            className="sc-ocr-textarea"
                                        />
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </section>
            ) : scannedPages.length === 0 ? (
                <section className="sc-empty-wrap">
                    <div
                        onDragOver={(e) => {
                            e.preventDefault();
                            setIsDraggingOver(true);
                        }}
                        onDragLeave={() => setIsDraggingOver(false)}
                        onDrop={(e) => {
                            e.preventDefault();
                            setIsDraggingOver(false);
                            if (e.dataTransfer?.files?.length) {
                                handleFilesIncoming(e.dataTransfer.files);
                            }
                        }}
                        className={`sc-dropzone ${isDraggingOver ? 'is-dragging' : ''}`}
                    >
                        <div className="sc-hero-emblem" aria-hidden="true">
                            <div className="sc-paper-card sc-paper-back">
                                <span className="sc-mini-line" />
                                <span className="sc-mini-line short" />
                            </div>
                            <div className="sc-paper-card sc-paper-front">
                                <span className="sc-mini-line" />
                                <span className="sc-mini-line short" />
                            </div>
                            <div className="sc-dropzone-icon">
                                <Scan size={20} strokeWidth={2} />
                            </div>
                        </div>

                        <h2 className="sc-dropzone-title">
                            Scan pages into <span>clean PDFs</span>
                        </h2>
                        <p className="sc-dropzone-sub">
                            Camera or drop photos
                        </p>

                        <div className="sc-profile-strip" role="group" aria-label="Document scan mode">
                            {SCAN_PROFILES.map((prof) => (
                                <button
                                    key={prof.id}
                                    type="button"
                                    onClick={() => setScanProfile(prof.id)}
                                    className={`sc-profile-chip ${scanProfile === prof.id ? 'active' : ''}`}
                                >
                                    {prof.label}
                                </button>
                            ))}
                        </div>

                        <div className="sc-empty-actions">
                            <button
                                type="button"
                                onClick={() => startCamera()}
                                className="sc-export-btn sc-action-btn"
                            >
                                <Camera size={15} />
                                <span>Camera</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                className="sc-secondary-pill-btn sc-action-btn"
                            >
                                <Upload size={15} />
                                <span>Upload</span>
                            </button>
                        </div>
                    </div>

                    {processing && batchStatus && (
                        <div className="sc-inline-status">
                            <RotateCw size={14} className="spin" />
                            <span>{batchStatus}</span>
                        </div>
                    )}

                    <div className="sc-capabilities">
                        <div className="sc-cap-item">
                            <Crop size={14} className="sc-cap-bare-icon is-cyan" />
                            <div className="sc-cap-text">
                                <h3>Auto Edge</h3>
                            </div>
                        </div>
                        <div className="sc-cap-item">
                            <Type size={14} className="sc-cap-bare-icon is-amber" />
                            <div className="sc-cap-text">
                                <h3>OCR Text</h3>
                            </div>
                        </div>
                        <div className="sc-cap-item">
                            <Layers size={14} strokeWidth={2.2} className="sc-cap-bare-icon is-green" />
                            <div className="sc-cap-text">
                                <h3>Multi-Page</h3>
                            </div>
                        </div>
                    </div>
                </section>
            ) : (
                <div className="scanner-layout-grid has-files">
                    <div className="scanner-main">
                        <section className="sc-deck-section">
                            <div className="sc-section-bar">
                                <div className="sc-section-title-group">
                                    <h2 className="sc-section-title">Pages</h2>
                                    <span className="sc-count-badge">
                                        {scannedPages.length}
                                    </span>
                                </div>
                                <div className="sc-bar-actions">
                                    <button
                                        type="button"
                                        onClick={() => startCamera()}
                                        className="sc-add-pill-btn"
                                    >
                                        <Camera size={12} /> Scan
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => fileInputRef.current?.click()}
                                        className="sc-add-pill-btn"
                                    >
                                        <Plus size={12} /> Add
                                    </button>
                                </div>
                            </div>

                            {processing && batchStatus && (
                                <div className="sc-inline-status">
                                    <RotateCw size={14} className="spin" />
                                    <span>{batchStatus}</span>
                                </div>
                            )}

                            <div className="sc-pages-well">
                                <DndContext
                                    sensors={sensors}
                                    collisionDetection={closestCenter}
                                    onDragEnd={handleDragEnd}
                                >
                                    <SortableContext
                                        items={scannedPages.map((p) => p.id)}
                                        strategy={horizontalListSortingStrategy}
                                    >
                                        <div className="sc-pages-track">
                                            {scannedPages.map((page, idx) => (
                                                <SortableScannedCard
                                                    key={page.id}
                                                    page={page}
                                                    index={idx}
                                                    onEdit={handleEditDeckPage}
                                                    onRotate={handleRotateDeckPage}
                                                    onZoom={setFullscreenPage}
                                                    onDelete={handleDeletePage}
                                                />
                                            ))}
                                        </div>
                                    </SortableContext>
                                </DndContext>
                            </div>
                        </section>
                    </div>

                    <aside className="scanner-sidebar">
                        <div className="sc-summary-card">
                            <div className="sc-summary-head">
                                <h3 className="sc-summary-title">Export</h3>
                                <span className="sc-summary-count">
                                    {scannedPages.length}p · {formatBytesCompact(totalDeckBytes)}
                                </span>
                            </div>

                            <div className="sc-field-group">
                                <label className="sc-field-label" htmlFor="sc-output-name">File name</label>
                                <div className="sc-filename-row">
                                    <input
                                        id="sc-output-name"
                                        type="text"
                                        value={outputName}
                                        onChange={(e) => setOutputName(e.target.value)}
                                        placeholder="scanned_notes"
                                        className="sc-filename-input"
                                    />
                                    <span className="sc-ext-badge">.pdf</span>
                                </div>
                            </div>

                            <div className="sc-export-actions">
                                <button
                                    type="button"
                                    className={`sc-export-btn ${processing ? 'is-processing' : ''}`}
                                    onClick={handleCompilePdf}
                                    disabled={processing || ocrBusy || scannedPages.length === 0}
                                >
                                    {processing ? (
                                        <>
                                            <RotateCw className="spin" size={15} />
                                            <span>{batchStatus || 'Building PDF...'}</span>
                                        </>
                                    ) : (
                                        <>
                                            <Download size={15} />
                                            <span>
                                                {ocrReadyCount > 0
                                                    ? `Searchable PDF (${scannedPages.length})`
                                                    : `Create PDF (${scannedPages.length})`}
                                            </span>
                                        </>
                                    )}
                                </button>

                                <button
                                    type="button"
                                    className="sc-ocr-btn"
                                    onClick={combinedDeckOcr && ocrReadyCount === scannedPages.length
                                        ? () => setOcrModalOpen(true)
                                        : handleRunDeckOcr}
                                    disabled={processing || ocrBusy || scannedPages.length === 0}
                                >
                                    {ocrBusy ? (
                                        <>
                                            <RotateCw className="spin" size={14} />
                                            <span>{ocrStatus || 'Running OCR...'}</span>
                                        </>
                                    ) : (
                                        <>
                                            <Type size={14} />
                                            <span>
                                                {ocrReadyCount === scannedPages.length && combinedDeckOcr
                                                    ? 'View OCR'
                                                    : ocrReadyCount > 0
                                                        ? `OCR (${ocrReadyCount}/${scannedPages.length})`
                                                        : 'Extract Text (OCR)'}
                                            </span>
                                        </>
                                    )}
                                </button>

                                <button
                                    type="button"
                                    className="sc-zip-btn"
                                    onClick={handleCompileZip}
                                    disabled={processing || ocrBusy || scannedPages.length === 0}
                                >
                                    <FileText size={14} />
                                    <span>Save ZIP</span>
                                </button>
                            </div>
                        </div>
                    </aside>
                </div>
            )}

            {/* Fullscreen Live Camera Portal */}
            {isCameraActive && createPortal(
                <section className="sc-camera-fullscreen" role="dialog" aria-modal="true" aria-label="Full screen document scanner camera">
                    <div className="sc-fs-topbar">
                        <div className="sc-fs-top-left">
                            <button
                                type="button"
                                onClick={stopCamera}
                                className="sc-fs-icon-btn"
                                aria-label="Close camera"
                                title="Close camera"
                            >
                                <X size={18} />
                            </button>
                            <span className={`sc-camera-pill is-fs ${camGuideUi.detected && camGuideUi.phase !== 'blurry' ? 'is-locked' : ''}`}>
                                {!cameraReady
                                    ? 'Starting...'
                                    : !camGuideUi.detected
                                        ? (docPreset === 'a4' || docPreset === 'letter'
                                            ? `Fit ${docPreset.toUpperCase()}`
                                            : 'Align page')
                                        : camGuideUi.phase === 'blurry'
                                            ? 'Focusing...'
                                            : autoSnapEnabled && camGuideUi.progress >= 25
                                                ? `Hold (${camGuideUi.progress}%)`
                                                : camGuideUi.skew
                                                    ? 'Ready · Deskew'
                                                    : 'Ready'}
                            </span>
                        </div>

                        <div className="sc-camera-top-actions">
                            {autoSnapEnabled && (
                                <button
                                    type="button"
                                    onClick={() => setAutoCaptureSpeed((s) => (s === 'fast' ? 'balanced' : s === 'balanced' ? 'strict' : 'fast'))}
                                    className="sc-fs-glass-btn"
                                    title="Adjust auto-capture stability speed"
                                >
                                    <Sparkles size={11} />
                                    <span>{AUTO_CAPTURE_SPEED_PRESETS[autoCaptureSpeed]?.label || 'Balanced'}</span>
                                </button>
                            )}
                            {(docPreset === 'a4' || docPreset === 'letter') && (
                                <button
                                    type="button"
                                    onClick={() => setDocOrientation((o) => (o === 'portrait' ? 'landscape' : 'portrait'))}
                                    className="sc-fs-glass-btn"
                                    title="Switch document orientation"
                                >
                                    <RotateCw size={12} />
                                    <span>{docOrientation === 'portrait' ? 'Portrait' : 'Landscape'}</span>
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={toggleCameraFacing}
                                className="sc-fs-glass-btn"
                                title="Switch camera"
                            >
                                <RefreshCw size={13} />
                                <span>Switch</span>
                            </button>
                        </div>
                    </div>

                    <div className="sc-video-frame is-fullscreen" ref={videoFrameRef}>
                        <video
                            ref={videoRef}
                            autoPlay
                            playsInline
                            muted
                            onLoadedMetadata={() => {
                                setCameraReady(true);
                                updateLiveVideoBox();
                            }}
                            className="sc-video-viewport"
                        />
                        {cameraReady && videoBox.width > 0 && (
                            <div
                                className="sc-video-stage"
                                style={{
                                    left: `${videoBox.left}px`,
                                    top: `${videoBox.top}px`,
                                    width: `${videoBox.width}px`,
                                    height: `${videoBox.height}px`
                                }}
                                aria-hidden="true"
                            >
                                <svg
                                    ref={quadSvgRef}
                                    className={`sc-quad-svg ${camGuideUi.detected ? 'is-detected' : ''}`}
                                    viewBox="0 0 100 100"
                                    preserveAspectRatio="none"
                                >
                                    {autoFitEnabled && docPreset !== 'full' && (
                                        <path
                                            ref={quadMaskRef}
                                            className="sc-quad-mask"
                                            fillRule="evenodd"
                                        />
                                    )}
                                    <polygon
                                        ref={quadPolyRef}
                                        className="sc-quad-poly"
                                    />
                                </svg>
                                {['tl', 'tr', 'br', 'bl'].map((cornerKey) => (
                                    <span
                                        key={cornerKey}
                                        ref={(el) => { cornerDotRefs.current[cornerKey] = el; }}
                                        className={`sc-quad-corner-dot ${camGuideUi.detected ? 'is-detected' : ''}`}
                                    />
                                ))}
                            </div>
                        )}
                        {shutterFlash && <div className="sc-shutter-flash" aria-hidden="true" />}
                    </div>

                    <div className="sc-fs-bottombar">
                        <div className="sc-cam-fit-bar is-fullscreen">
                            <div className="sc-cam-presets" role="group" aria-label="Document size fit">
                                {DOC_SIZE_PRESETS.map((preset) => (
                                    <button
                                        key={preset.id}
                                        type="button"
                                        className={`sc-cam-preset-chip is-fs ${docPreset === preset.id ? 'active' : ''}`}
                                        onClick={() => {
                                            setDocPreset(preset.id);
                                            if (preset.id === 'full') setAutoFitEnabled(false);
                                            else setAutoFitEnabled(true);
                                        }}
                                    >
                                        {preset.label}
                                    </button>
                                ))}
                            </div>

                            <span className="sc-fs-bar-sep" aria-hidden="true" />

                            <div className="sc-cam-toggles">
                                <button
                                    type="button"
                                    className={`sc-cam-preset-chip is-fs ${batchMode ? 'active' : ''}`}
                                    onClick={() => setBatchMode((v) => !v)}
                                    title="Keep scanning multiple pages straight into deck"
                                >
                                    <Layers size={11} />
                                    <span>Batch</span>
                                </button>
                                <button
                                    type="button"
                                    className={`sc-cam-preset-chip is-fs ${autoFitEnabled && docPreset !== 'full' ? 'active' : ''}`}
                                    onClick={() => setAutoFitEnabled((v) => !v)}
                                    title="Automatically crop to detected document bounds on capture"
                                >
                                    <Crop size={11} />
                                    <span>Fit</span>
                                </button>
                                <button
                                    type="button"
                                    className={`sc-cam-preset-chip is-fs ${autoSnapEnabled ? 'active' : ''}`}
                                    onClick={() => {
                                        steadyMsRef.current = 0;
                                        awaitResetAfterCaptureRef.current = false;
                                        autoSnapLockRef.current = false;
                                        setCamGuideUi((prev) => ({ ...prev, progress: 0 }));
                                        setAutoSnapEnabled((v) => !v);
                                    }}
                                    title="Switch between Auto Capture and Manual Capture"
                                >
                                    <Sparkles size={11} />
                                    <span>{autoSnapEnabled ? 'Auto' : 'Manual'}</span>
                                </button>
                            </div>
                        </div>

                        <div className="sc-fs-shutter-row">
                            <button
                                type="button"
                                onClick={stopCamera}
                                className="sc-fs-cancel-btn"
                            >
                                Cancel
                            </button>

                            <button
                                type="button"
                                onClick={capturePhoto}
                                disabled={!cameraReady}
                                className="sc-fs-shutter-btn"
                                aria-label={batchMode ? `Add Page ${scannedPages.length + 1}` : 'Capture Page'}
                            >
                                <svg className="sc-fs-shutter-ring" viewBox="0 0 64 64" aria-hidden="true">
                                    <circle
                                        ref={shutterRingRef}
                                        cx="32"
                                        cy="32"
                                        r="28"
                                        fill="none"
                                        stroke="#34d399"
                                        strokeWidth="3.5"
                                        strokeLinecap="round"
                                        strokeDasharray="176"
                                        strokeDashoffset="176"
                                        style={{ opacity: 0 }}
                                    />
                                </svg>
                                <span className="sc-fs-shutter-core">
                                    <Camera size={22} />
                                </span>
                            </button>

                            <div className="sc-fs-right-slot">
                                {scannedPages.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={stopCamera}
                                        className="sc-fs-done-pill"
                                    >
                                        {scannedPages[scannedPages.length - 1]?.previewUrl && (
                                            <img
                                                src={scannedPages[scannedPages.length - 1].previewUrl}
                                                alt=""
                                                className="sc-fs-done-thumb"
                                            />
                                        )}
                                        <span>Done ({scannedPages.length})</span>
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                </section>,
                document.body
            )}

            {cameraError && (
                <div className="sc-camera-error-box">
                    <AlertCircle size={16} />
                    <span>{cameraError}</span>
                    <button type="button" onClick={() => setCameraError(null)} className="toast-close-btn">
                        <X size={15} />
                    </button>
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

            {hasDeckWorkspace && deletedHistory.length > 0 && createPortal(
                <div className="sc-undo-dock" role="status" aria-live="polite">
                    <div className="sc-undo-dock-info">
                        <span className="sc-undo-dock-icon">
                            <RotateCcw size={13} strokeWidth={2.2} />
                        </span>
                        <span className="sc-undo-dock-text">
                            {deletedHistory.length === 1
                                ? 'Removed scanned page'
                                : `${deletedHistory.length} pages removed`}
                        </span>
                    </div>
                    <div className="sc-undo-dock-actions">
                        <button type="button" onClick={handleUndoDelete} className="sc-undo-dock-btn primary">
                            Undo
                        </button>
                        {deletedHistory.length > 1 && (
                            <button type="button" onClick={handleRestoreAllDeleted} className="sc-undo-dock-btn subtle">
                                Restore all
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => setDeletedHistory([])}
                            className="sc-undo-dock-close"
                            aria-label="Dismiss undo notice"
                            title="Dismiss"
                        >
                            <X size={13} />
                        </button>
                    </div>
                </div>,
                document.body
            )}

            {/* Fullscreen Scanned Page Lightbox */}
            {fullscreenPage && createPortal(
                <div className="sc-zoom-backdrop" onClick={() => setFullscreenPage(null)}>
                    <div className="sc-zoom-dialog" onClick={(e) => e.stopPropagation()}>
                        <div className="sc-zoom-head">
                            <span>
                                Page {scannedPages.findIndex((p) => p.id === fullscreenPage.id) + 1} of {scannedPages.length}
                            </span>
                            <div className="sc-zoom-head-actions">
                                <button
                                    type="button"
                                    className="sc-zoom-pill"
                                    onClick={() => {
                                        const target = fullscreenPage;
                                        setFullscreenPage(null);
                                        handleEditDeckPage(target);
                                    }}
                                >
                                    <SlidersHorizontal size={12} /> Edit
                                </button>
                                <button
                                    type="button"
                                    className="sc-zoom-pill"
                                    onClick={() => triggerBlobDownload(
                                        fullscreenPage.previewUrl,
                                        `scanned_page_${scannedPages.findIndex((p) => p.id === fullscreenPage.id) + 1}.jpg`
                                    )}
                                >
                                    <Download size={12} /> Save JPG
                                </button>
                                <button
                                    type="button"
                                    className="sc-zoom-close"
                                    onClick={() => setFullscreenPage(null)}
                                    aria-label="Close zoom preview"
                                >
                                    <X size={15} />
                                </button>
                            </div>
                        </div>
                        <div className="sc-zoom-body">
                            <img src={fullscreenPage.previewUrl} alt="Scanned page preview" />
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {/* OCR Text Viewer Modal */}
            {ocrModalOpen && createPortal(
                <div className="sc-zoom-backdrop" onClick={() => setOcrModalOpen(false)}>
                    <div className="sc-zoom-dialog sc-ocr-modal" onClick={(e) => e.stopPropagation()}>
                        <div className="sc-zoom-head">
                            <span>Extracted OCR Text ({ocrReadyCount}/{scannedPages.length} pages)</span>
                            <div className="sc-zoom-head-actions">
                                <button
                                    type="button"
                                    className="sc-zoom-pill"
                                    onClick={() => handleCopyText(combinedDeckOcr)}
                                    disabled={!combinedDeckOcr}
                                >
                                    <Copy size={12} /> Copy All
                                </button>
                                <button
                                    type="button"
                                    className="sc-zoom-pill"
                                    onClick={handleDownloadOcrTxt}
                                    disabled={!combinedDeckOcr}
                                >
                                    <Download size={12} /> .TXT
                                </button>
                                <button
                                    type="button"
                                    className="sc-zoom-close"
                                    onClick={() => setOcrModalOpen(false)}
                                    aria-label="Close OCR text viewer"
                                >
                                    <X size={15} />
                                </button>
                            </div>
                        </div>
                        <textarea
                            readOnly
                            value={combinedDeckOcr || 'No readable text detected on these pages.'}
                            rows={12}
                            className="sc-ocr-textarea sc-ocr-modal-text"
                        />
                    </div>
                </div>,
                document.body
            )}

            <style>{`
                /* Quick Scanner - Workspace Cyan Depth UI Palette */
                .scanner-container {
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
                    --sc-depth-card: 0 10px 26px -14px rgba(15, 23, 42, 0.14), 0 4px 12px -6px rgba(6, 181, 212, 0.16), inset 0 1px 0 #ffffff;
                    --sc-depth-inset-lg: inset 0 4px 10px rgba(6, 181, 212, 0.1), inset 0 -1px 0 rgba(255, 255, 255, 0.88);
                    --sc-depth-inset-sm: inset 0 2px 5px rgba(6, 181, 212, 0.08);
                }

                .sc-header {
                    position: sticky; top: 0; z-index: 40; display: flex; align-items: center; justify-content: space-between;
                    gap: 0.75rem; padding: 0.45rem 0 0.75rem; margin-bottom: 0.85rem;
                    background: linear-gradient(180deg, rgba(248, 250, 252, 0.96) 72%, rgba(248, 250, 252, 0) 100%);
                    backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
                }
                .sc-header-left { display: flex; align-items: center; gap: 0.5rem; min-width: 0; }
                .sc-bare-back-btn {
                    width: 30px; height: 30px; padding: 0; border: none; border-radius: 999px; background: transparent;
                    color: #334155; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
                    flex-shrink: 0; transition: transform 0.16s ease, color 0.16s ease;
                }
                .sc-bare-back-btn:hover { color: #0891b2; transform: translateX(-1px); }
                .sc-header-brand { display: inline-flex; align-items: center; gap: 0.45rem; min-width: 0; }
                .sc-brand-icon { color: #06b5d4; flex-shrink: 0; }
                .sc-title { font-size: 1.05rem; font-weight: 550; color: #0f172a; margin: 0; line-height: 1.2; letter-spacing: -0.015em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .sc-header-actions { display: inline-flex; align-items: center; gap: 0.75rem; flex-shrink: 0; }
                .sc-undo-inline-btn {
                    display: inline-flex; align-items: center; gap: 0.28rem; padding: 0.26rem 0.62rem;
                    border: 1px solid rgba(6, 181, 212, 0.26); border-radius: 999px; background: rgb(236, 254, 255);
                    color: #0891b2; font-size: 0.72rem; font-weight: 550; cursor: pointer; transition: transform 0.15s ease;
                }
                .sc-bare-clear-btn {
                    display: inline-flex; align-items: center; gap: 0.28rem; padding: 0.25rem 0.2rem; border: none;
                    background: transparent; color: #0891b2; font-size: 0.78rem; font-weight: 500; cursor: pointer;
                    flex-shrink: 0; transition: opacity 0.16s ease, transform 0.16s ease;
                }
                .sc-bare-clear-btn:hover { opacity: 0.8; transform: translateY(-1px); }

                /* Empty State Dropzone */
                .sc-empty-wrap { width: 100%; max-width: 680px; margin: auto; display: flex; flex-direction: column; gap: 1rem; }
                .sc-dropzone {
                    position: relative; border: 1.5px dashed rgba(6, 181, 212, 0.36); border-radius: 22px;
                    background: linear-gradient(135deg, rgb(236, 254, 255) 0%, rgb(207, 250, 254) 52%, rgb(224, 251, 255) 100%);
                    display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center;
                    padding: 1.5rem 1.25rem; box-shadow: var(--sc-depth-inset-lg), 0 12px 26px -16px rgba(6, 181, 212, 0.24);
                    transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.2s ease, box-shadow 0.2s ease;
                    overflow: hidden;
                }
                .sc-dropzone::before { content: ''; position: absolute; inset: 8px; border-radius: 16px; border: 1px dashed rgba(6, 181, 212, 0.18); pointer-events: none; }
                .sc-dropzone.is-dragging { transform: translateY(-2px); border-color: #06b5d4; box-shadow: var(--sc-depth-inset-lg), 0 18px 34px -14px rgba(6, 181, 212, 0.34); }
                .sc-hero-emblem { position: relative; width: 82px; height: 50px; display: flex; align-items: center; justify-content: center; margin-bottom: 0.65rem; }
                .sc-paper-card {
                    position: absolute; width: 32px; height: 38px; border-radius: 6px; background: #ffffff;
                    border: 1px solid rgba(6, 181, 212, 0.22); box-shadow: 0 6px 14px -6px rgba(15, 23, 42, 0.16);
                    padding: 6px 4px; display: flex; flex-direction: column; gap: 4px;
                    transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
                }
                .sc-paper-back { transform: translate(-18px, 3px) rotate(-13deg); opacity: 0.9; }
                .sc-paper-front { transform: translate(18px, 3px) rotate(13deg); opacity: 0.94; }
                .sc-mini-line { display: block; height: 3px; width: 100%; border-radius: 2px; background: rgba(6, 181, 212, 0.25); }
                .sc-mini-line.short { width: 62%; }
                .sc-dropzone-icon {
                    position: relative; z-index: 2; width: 44px; height: 44px; border-radius: 13px;
                    background: linear-gradient(135deg, #22d3ee 0%, #06b5d4 100%); color: #ffffff;
                    border: 1px solid rgba(255, 255, 255, 0.35);
                    box-shadow: 0 8px 18px -6px rgba(6, 181, 212, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.32);
                    display: flex; align-items: center; justify-content: center;
                }
                .sc-dropzone-title { font-size: 1rem; font-weight: 550; color: #0f172a; margin: 0 0 0.2rem; line-height: 1.3; position: relative; z-index: 2; }
                .sc-dropzone-title span { color: #0891b2; }
                .sc-dropzone-sub { font-size: 0.78rem; font-weight: 450; color: #475569; margin: 0 0 1.05rem; line-height: 1.4; position: relative; z-index: 2; }
                .sc-empty-actions { display: flex; align-items: center; justify-content: center; gap: 0.6rem; flex-wrap: wrap; width: 100%; position: relative; z-index: 2; }
                .sc-action-btn { width: auto !important; min-width: 158px; padding: 0.65rem 1.05rem !important; }

                .sc-capabilities { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.5rem; width: 100%; }
                .sc-cap-item {
                    display: inline-flex; align-items: center; justify-content: center; gap: 0.38rem; padding: 0.42rem 0.55rem;
                    background: linear-gradient(180deg, #ffffff 0%, rgb(243, 253, 255) 100%);
                    border: 1px solid rgba(6, 181, 212, 0.16); border-radius: 999px;
                    box-shadow: 0 4px 10px -6px rgba(6, 181, 212, 0.14), inset 0 1px 0 #ffffff; min-width: 0;
                }
                .sc-cap-bare-icon { flex-shrink: 0; }
                .sc-cap-bare-icon.is-green { color: #10b981; }
                .sc-cap-bare-icon.is-cyan { color: #06b5d4; }
                .sc-cap-bare-icon.is-amber { color: #f59e0b; }
                .sc-cap-text { min-width: 0; }
                .sc-cap-text h3 { font-size: 0.72rem; font-weight: 500; color: #334155; margin: 0; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

                .sc-inline-status {
                    display: inline-flex; align-items: center; gap: 0.5rem; padding: 0.45rem 0.85rem; margin-bottom: 0.7rem;
                    border-radius: 999px; background: rgb(236, 254, 255); border: 1px solid rgba(6, 181, 212, 0.22);
                    color: #0891b2; font-size: 0.74rem; font-weight: 550; align-self: center;
                }

                /* Fullscreen Live Camera View */
                .sc-camera-fullscreen {
                    position: fixed; inset: 0; z-index: 9995; width: 100vw; height: 100vh; height: 100dvh;
                    background: #020617; display: flex; flex-direction: column; overflow: hidden; user-select: none;
                }
                .sc-fs-topbar {
                    flex-shrink: 0; position: relative; z-index: 12;
                    display: flex; align-items: center; justify-content: space-between; gap: 0.5rem;
                    padding: calc(env(safe-area-inset-top, 0px) + 0.6rem) 0.9rem 0.6rem;
                    background: linear-gradient(180deg, #060d1f 0%, #020617 100%);
                    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
                }
                .sc-fs-top-left { display: inline-flex; align-items: center; gap: 0.5rem; min-width: 0; }
                .sc-fs-icon-btn {
                    width: 34px; height: 34px; border-radius: 999px; border: 1px solid rgba(255, 255, 255, 0.16);
                    background: rgba(255, 255, 255, 0.08); color: #ffffff;
                    display: inline-flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0;
                    transition: background 0.15s ease;
                }
                .sc-fs-icon-btn:hover { background: rgba(255, 255, 255, 0.16); }
                .sc-camera-top-actions { display: inline-flex; align-items: center; gap: 0.38rem; flex-shrink: 0; }
                .sc-camera-pill {
                    font-size: 0.72rem; font-weight: 550; color: #0891b2; background: rgb(236, 254, 255);
                    padding: 0.28rem 0.72rem; border-radius: 999px; transition: all 0.2s ease;
                    white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 56vw;
                }
                .sc-camera-pill.is-fs {
                    color: #bae6fd; background: rgba(14, 165, 233, 0.14);
                    border: 1px solid rgba(34, 211, 238, 0.28);
                }
                .sc-camera-pill.is-locked {
                    color: #047857; background: rgb(209, 250, 229); border: 1px solid rgba(16, 185, 129, 0.28);
                }
                .sc-camera-pill.is-fs.is-locked {
                    color: #6ee7b7; background: rgba(16, 185, 129, 0.18); border-color: rgba(52, 211, 153, 0.48);
                    box-shadow: 0 0 12px rgba(16, 185, 129, 0.24);
                }
                .sc-fs-glass-btn {
                    display: inline-flex; align-items: center; gap: 0.3rem; border: 1px solid rgba(255, 255, 255, 0.16);
                    background: rgba(255, 255, 255, 0.08); color: #f8fafc;
                    font-size: 0.72rem; font-weight: 550; padding: 0.34rem 0.7rem; border-radius: 999px; cursor: pointer;
                }
                .sc-video-frame {
                    position: relative; width: 100%; overflow: hidden; background: #000000;
                    display: flex; align-items: center; justify-content: center; flex: 1; min-height: 0;
                }
                .sc-video-frame.is-fullscreen { height: auto; flex: 1; min-height: 0; border-radius: 0; }
                .sc-shutter-flash {
                    position: absolute; inset: 0; z-index: 15; background: #ffffff; pointer-events: none;
                    animation: scShutterBlink 0.16s ease-out forwards;
                }
                @keyframes scShutterBlink {
                    0% { opacity: 0.75; }
                    100% { opacity: 0; }
                }
                .sc-video-viewport {
                    width: 100%; height: 100%; max-height: 100%; object-fit: contain; display: block;
                }
                .sc-video-stage {
                    position: absolute; pointer-events: none; overflow: hidden;
                }
                .sc-quad-svg {
                    position: absolute; inset: 0; width: 100%; height: 100%; display: block;
                }
                .sc-quad-mask {
                    fill: rgba(2, 6, 23, 0.42);
                }
                .sc-quad-poly {
                    fill: none;
                    stroke: rgba(34, 211, 238, 0.92);
                    stroke-width: 1.7;
                    vector-effect: non-scaling-stroke;
                    stroke-dasharray: 4 3;
                    transition: stroke 0.2s ease;
                }
                .sc-quad-svg.is-detected .sc-quad-poly {
                    stroke: #34d399;
                    stroke-width: 2.2;
                    stroke-dasharray: none;
                }
                .sc-quad-corner-dot {
                    position: absolute;
                    width: 13px;
                    height: 13px;
                    border-radius: 50%;
                    background: #22d3ee;
                    border: 2px solid #ffffff;
                    box-shadow: 0 2px 8px rgba(15, 23, 42, 0.45);
                    transform: translate(-50%, -50%);
                    will-change: left, top;
                    transition: background 0.2s ease;
                }
                .sc-quad-corner-dot.is-detected {
                    background: #10b981;
                }
                .sc-fs-bottombar {
                    flex-shrink: 0; position: relative; z-index: 12;
                    display: flex; flex-direction: column; gap: 0.75rem;
                    padding: 0.72rem 0.9rem calc(env(safe-area-inset-bottom, 0px) + 0.9rem);
                    background: linear-gradient(180deg, #060d1f 0%, #020617 100%);
                    border-top: 1px solid rgba(255, 255, 255, 0.08);
                }
                .sc-cam-fit-bar.is-fullscreen {
                    display: flex; align-items: center; justify-content: center; gap: 0.45rem; flex-wrap: nowrap;
                    background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.12);
                    border-radius: 999px; padding: 0.26rem 0.34rem; width: fit-content; max-width: 100%;
                    margin: 0 auto; overflow-x: auto; scrollbar-width: none;
                }
                .sc-cam-fit-bar.is-fullscreen::-webkit-scrollbar { display: none; }
                .sc-cam-presets, .sc-cam-toggles { display: inline-flex; align-items: center; gap: 0.24rem; flex-wrap: nowrap; flex-shrink: 0; }
                .sc-fs-bar-sep { width: 1px; height: 16px; background: rgba(255, 255, 255, 0.16); flex-shrink: 0; }
                .sc-cam-preset-chip.is-fs {
                    display: inline-flex; align-items: center; gap: 0.24rem; border: 1px solid transparent;
                    background: transparent; color: #cbd5e1; font-size: 0.7rem; font-weight: 550;
                    padding: 0.28rem 0.58rem; border-radius: 999px; cursor: pointer; white-space: nowrap; transition: all 0.14s ease;
                }
                .sc-cam-preset-chip.is-fs:hover { color: #ffffff; background: rgba(255, 255, 255, 0.08); }
                .sc-cam-preset-chip.is-fs.active {
                    background: linear-gradient(135deg, #22d3ee 0%, #06b5d4 100%); color: #ffffff;
                    box-shadow: 0 4px 12px -4px rgba(6, 181, 212, 0.55);
                }
                .sc-fs-shutter-row {
                    display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 0.75rem;
                    width: 100%; max-width: 420px; margin: 0 auto;
                }
                .sc-fs-cancel-btn {
                    justify-self: start; border: 1px solid rgba(255, 255, 255, 0.16); background: rgba(255, 255, 255, 0.07);
                    color: #e2e8f0; padding: 0.52rem 0.95rem; border-radius: 999px; font-size: 0.76rem; font-weight: 550; cursor: pointer;
                }
                .sc-fs-shutter-btn {
                    position: relative; justify-self: center; width: 64px; height: 64px; border-radius: 999px; padding: 4px;
                    background: transparent; border: 3px solid rgba(255, 255, 255, 0.92);
                    display: flex; align-items: center; justify-content: center; cursor: pointer;
                    box-shadow: 0 0 24px rgba(6, 181, 212, 0.28);
                    transition: transform 0.1s ease, opacity 0.18s ease;
                }
                .sc-fs-shutter-ring {
                    position: absolute; inset: -4px; width: calc(100% + 8px); height: calc(100% + 8px);
                    transform: rotate(-90deg); pointer-events: none;
                }
                .sc-fs-shutter-ring circle {
                    transition: stroke-dashoffset 0.12s linear, opacity 0.15s ease;
                }
                .sc-fs-shutter-btn:active:not(:disabled) { transform: scale(0.89); }
                .sc-fs-shutter-btn:disabled { opacity: 0.45; cursor: not-allowed; }
                .sc-fs-shutter-core {
                    width: 100%; height: 100%; border-radius: 999px;
                    background: linear-gradient(135deg, #22d3ee 0%, #06b5d4 100%); color: #ffffff;
                    display: flex; align-items: center; justify-content: center;
                    box-shadow: 0 6px 18px rgba(6, 181, 212, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.4);
                }
                .sc-fs-right-slot { justify-self: end; display: flex; align-items: center; }
                .sc-fs-done-pill {
                    display: inline-flex; align-items: center; gap: 0.42rem; padding: 0.26rem 0.72rem 0.26rem 0.28rem;
                    border-radius: 999px; border: 1px solid rgba(52, 211, 153, 0.4); background: rgba(6, 78, 59, 0.68);
                    color: #ecfdf5; font-size: 0.74rem; font-weight: 550; cursor: pointer;
                }
                .sc-fs-done-thumb { width: 24px; height: 28px; object-fit: cover; border-radius: 6px; border: 1px solid rgba(255, 255, 255, 0.35); }
                .sc-crop-hint {
                    margin: 0.2rem 0 0; font-size: 0.74rem; line-height: 1.45; color: #475569;
                    background: rgb(236, 254, 255); border: 1px solid rgba(6, 181, 212, 0.18);
                    border-radius: 12px; padding: 0.55rem 0.72rem;
                }
                .sc-editor-quad-layer {
                    position: absolute;
                    inset: 0;
                    pointer-events: none;
                }
                .sc-quad-handle {
                    position: absolute;
                    width: 22px;
                    height: 22px;
                    border-radius: 50%;
                    background: #06b5d4;
                    border: 2.5px solid #ffffff;
                    box-shadow: 0 3px 10px rgba(15, 23, 42, 0.35);
                    transform: translate(-50%, -50%);
                    pointer-events: auto;
                    touch-action: none;
                    cursor: grab;
                    padding: 0;
                }
                .sc-quad-handle.is-dragging {
                    cursor: grabbing;
                    transform: translate(-50%, -50%) scale(1.16);
                    background: #10b981;
                }

                .sc-cam-fit-bar {
                    display: flex; align-items: center; justify-content: space-between; gap: 0.45rem; flex-wrap: wrap;
                    padding: 0.35rem 0.42rem; border-radius: 14px; background: rgb(246, 253, 255);
                    border: 1px solid rgba(6, 181, 212, 0.16);
                }
                .sc-cam-presets, .sc-cam-toggles {
                    display: inline-flex; align-items: center; gap: 0.28rem; flex-wrap: wrap;
                }
                .sc-cam-preset-chip {
                    display: inline-flex; align-items: center; gap: 0.26rem; border: 1px solid rgba(15, 23, 42, 0.08);
                    background: #ffffff; color: #475569; font-size: 0.7rem; font-weight: 550; padding: 0.28rem 0.62rem;
                    border-radius: 999px; cursor: pointer; transition: all 0.15s ease;
                }
                .sc-cam-preset-chip.active {
                    background: linear-gradient(135deg, #22d3ee 0%, #06b5d4 100%);
                    color: #ffffff; border-color: transparent;
                    box-shadow: 0 4px 10px -4px rgba(6, 181, 212, 0.45);
                }
                .sc-profile-strip { display: flex; align-items: center; justify-content: center; gap: 0.36rem; flex-wrap: wrap; margin: 0 0 0.95rem; position: relative; z-index: 2; }
                .sc-profile-chip {
                    border: 1px solid rgba(6, 181, 212, 0.22); background: rgba(255, 255, 255, 0.86); color: #334155;
                    font-size: 0.71rem; font-weight: 550; padding: 0.3rem 0.7rem; border-radius: 999px; cursor: pointer;
                    transition: all 0.16s ease; box-shadow: inset 0 1px 0 #ffffff;
                }
                .sc-profile-chip.active {
                    background: linear-gradient(135deg, #22d3ee 0%, #06b5d4 100%); color: #ffffff; border-color: transparent;
                    box-shadow: 0 5px 12px -5px rgba(6, 181, 212, 0.45);
                }
                .sc-done-batch-btn {
                    display: inline-flex; align-items: center; gap: 0.3rem; border: 1px solid rgba(16, 185, 129, 0.28);
                    background: #ecfdf5; color: #047857; font-size: 0.76rem; font-weight: 550; padding: 0.62rem 0.92rem;
                    border-radius: 999px; cursor: pointer;
                }
                .sc-camera-controls { display: flex; align-items: center; justify-content: flex-end; gap: 0.55rem; flex-wrap: wrap; }
                .sc-capture-btn { width: auto !important; padding: 0.65rem 1.35rem !important; }

                /* Full-Width Page Enhance & Crop Studio */
                .sc-editor-wrap { width: 100%; max-width: 100%; margin: 0; }
                .sc-editor-card {
                    background: transparent; border: none; padding: 0; box-shadow: none;
                    display: flex; flex-direction: column; gap: 0.9rem; width: 100%;
                }
                .sc-editor-top {
                    display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; flex-wrap: wrap;
                    padding: 0.15rem 0 0.25rem;
                }
                .sc-editor-sub { margin: 0.15rem 0 0; font-size: 0.72rem; color: #64748b; }
                .sc-editor-top-actions { display: inline-flex; align-items: center; gap: 0.48rem; }
                .sc-compact-btn { padding: 0.48rem 0.9rem !important; font-size: 0.74rem !important; }
                .sc-compact-save-btn { width: auto !important; padding: 0.5rem 1.15rem !important; font-size: 0.75rem !important; }

                .sc-editor-workspace { display: grid; grid-template-columns: 1fr; gap: 1.15rem; align-items: start; width: 100%; }
                @media (min-width: 860px) {
                    .sc-editor-workspace { grid-template-columns: minmax(0, 1fr) 330px; gap: 1.25rem; }
                }
                .sc-editor-stage {
                    background: linear-gradient(135deg, rgb(236, 254, 255) 0%, rgb(207, 250, 254) 55%, rgb(224, 251, 255) 100%);
                    border: 1.5px solid rgba(6, 181, 212, 0.2); border-radius: 20px;
                    padding: clamp(0.75rem, 2vw, 1.35rem); box-shadow: var(--sc-depth-inset-lg);
                    display: flex; align-items: center; justify-content: center; width: 100%; min-height: clamp(270px, 56vh, 560px);
                }
                .sc-preview-frame {
                    position: relative; display: inline-flex; max-width: 100%; max-height: clamp(250px, 52vh, 520px);
                    overflow: hidden; background: #ffffff; box-shadow: 0 12px 28px -8px rgba(15, 23, 42, 0.16);
                }
                .sc-preview-frame img { max-width: 100%; max-height: clamp(250px, 52vh, 520px); width: auto; height: auto; display: block; object-fit: contain; }
                .sc-crop-rect { position: absolute; border: 2px dashed #06b5d4; box-shadow: 0 0 0 9999px rgba(15, 23, 42, 0.25); pointer-events: none; transition: all 0.14s ease-out; }

                .sc-editor-controls {
                    display: flex; flex-direction: column; gap: 0.78rem; width: 100%;
                    background: linear-gradient(180deg, #ffffff 0%, rgb(246, 253, 255) 100%);
                    border: 1px solid rgba(6, 181, 212, 0.16); border-radius: 20px; padding: 1rem;
                    box-shadow: var(--sc-depth-card); position: sticky; top: 3.6rem;
                }
                .sc-seg-tabs {
                    display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.3rem; padding: 0.28rem;
                    border-radius: 13px; background: linear-gradient(135deg, rgb(236, 254, 255) 0%, rgb(207, 250, 254) 100%);
                    border: 1px solid rgba(6, 181, 212, 0.14); box-shadow: var(--sc-depth-inset-sm);
                }
                .sc-seg-tabs.sc-seg-tabs-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
                .sc-ocr-panel { display: flex; flex-direction: column; gap: 0.55rem; }
                .sc-ocr-panel-actions { display: flex; align-items: center; gap: 0.4rem; flex-wrap: wrap; }
                .sc-ocr-textarea {
                    width: 100%; box-sizing: border-box; resize: vertical; border: 1px solid rgba(6, 181, 212, 0.22);
                    border-radius: 12px; padding: 0.6rem 0.72rem; font-size: 0.76rem; line-height: 1.48; color: #0f172a;
                    background: #ffffff; font-family: inherit; outline: none;
                }
                .sc-ocr-textarea:focus { border-color: #06b5d4; box-shadow: 0 0 0 3px rgba(6, 181, 212, 0.12); }
                .sc-ocr-modal { width: min(94vw, 620px); }
                .sc-ocr-modal-text { min-height: 240px; }
                .sc-seg-tab {
                    border: none; border-radius: 9px; padding: 0.44rem 0.4rem; background: transparent; color: #475569;
                    font-size: 0.72rem; font-weight: 550; cursor: pointer; transition: all 0.16s ease;
                }
                .sc-seg-tab.active { background: #ffffff; color: #0891b2; box-shadow: 0 4px 10px -4px rgba(6, 181, 212, 0.25), inset 0 1px 0 #ffffff; }
                .sc-control-panel { display: flex; flex-direction: column; gap: 0.75rem; }
                .sc-filter-pills { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.42rem; }
                .sc-transform-row { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.4rem; }
                .sc-option-pill {
                    background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.1); border-radius: 11px; padding: 0.46rem 0.5rem;
                    font-size: 0.72rem; font-weight: 500; color: #475569; cursor: pointer;
                    display: inline-flex; align-items: center; justify-content: center; gap: 0.3rem; transition: all 0.16s ease;
                }
                .sc-option-pill:hover { border-color: rgba(6, 181, 212, 0.35); color: #0891b2; }
                .sc-option-pill.active { background: linear-gradient(135deg, #22d3ee 0%, #06b5d4 100%); color: #ffffff; border-color: transparent; font-weight: 550; }
                .sc-sliders-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.7rem; }
                .sc-slider-item { display: flex; flex-direction: column; gap: 0.2rem; }
                .sc-slider-head { display: flex; justify-content: space-between; font-size: 0.69rem; font-weight: 500; color: #475569; }
                .sc-slider-head span:last-child { font-weight: 600; color: #0891b2; }
                .sc-range-slider { width: 100%; accent-color: #06b5d4; cursor: pointer; }
                .sc-reset-chip {
                    align-self: flex-start; border: 1px solid rgba(15, 23, 42, 0.1); background: #ffffff;
                    color: #475569; border-radius: 999px; padding: 0.3rem 0.72rem; font-size: 0.7rem; font-weight: 500; cursor: pointer;
                }

                /* Responsive 2-Col Deck Layout */
                .scanner-layout-grid { display: grid; grid-template-columns: 1fr; gap: 1.2rem; align-items: start; max-width: 100%; overflow: hidden; }
                .scanner-main { max-width: 100%; overflow: hidden; min-width: 0; }
                .scanner-sidebar { min-width: 0; width: 100%; }
                @media (min-width: 960px) {
                    .scanner-layout-grid.has-files { grid-template-columns: minmax(0, 1fr) 320px; width: 100%; }
                }

                .sc-section-bar { display: flex; align-items: center; justify-content: space-between; gap: 0.65rem; margin-bottom: 0.65rem; }
                .sc-section-title-group { display: flex; align-items: center; gap: 0.45rem; min-width: 0; }
                .sc-section-title { margin: 0; font-size: 0.86rem; font-weight: 550; color: #0f172a; }
                .sc-count-badge { font-size: 0.68rem; font-weight: 550; color: #0891b2; background: rgba(6, 181, 212, 0.1); padding: 0.15rem 0.52rem; border-radius: 999px; }
                .sc-bar-actions { display: inline-flex; gap: 0.38rem; flex-shrink: 0; }
                .sc-add-pill-btn {
                    display: inline-flex; align-items: center; gap: 0.28rem; padding: 0.35rem 0.74rem; border-radius: 999px;
                    border: 1px solid rgba(6, 181, 212, 0.24);
                    background: linear-gradient(135deg, rgba(6, 181, 212, 0.08) 0%, rgba(6, 181, 212, 0.16) 100%);
                    color: #0891b2; font-size: 0.72rem; font-weight: 550; cursor: pointer;
                    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.72); transition: transform 0.15s ease;
                }
                .sc-add-pill-btn:hover { transform: translateY(-1px); }

                .sc-pages-well {
                    background: linear-gradient(135deg, rgb(236, 254, 255) 0%, rgb(207, 250, 254) 52%, rgb(224, 251, 255) 100%);
                    border: 1.5px solid rgba(6, 181, 212, 0.18); border-radius: 18px; padding: 0.82rem;
                    box-shadow: var(--sc-depth-inset-lg); overflow-x: auto; overflow-y: hidden;
                    -webkit-overflow-scrolling: touch; scroll-snap-type: x proximity;
                    scrollbar-width: thin; scrollbar-color: rgba(6, 181, 212, 0.25) transparent;
                }
                .sc-pages-track { display: flex; flex-direction: row; flex-wrap: nowrap; gap: 0.75rem; width: max-content; min-width: 100%; align-items: stretch; touch-action: pan-x; }

                .sc-page-card {
                    flex: 0 0 132px; width: 132px; scroll-snap-align: start; background: #ffffff;
                    border: 1px solid rgba(15, 23, 42, 0.09); border-radius: 0;
                    display: flex; flex-direction: column; position: relative;
                    box-shadow: 0 6px 16px -8px rgba(15, 23, 42, 0.12), inset 0 1px 0 #ffffff;
                    overflow: hidden;
                }
                .sc-page-card.is-dragging { opacity: 0.92; box-shadow: 0 16px 32px rgba(6, 181, 212, 0.26); }
                .sc-thumb-box { flex: 1; display: flex; align-items: center; justify-content: center; background: #f8fafc; padding: 0.2rem; aspect-ratio: 1 / 1.18; position: relative; overflow: hidden; cursor: pointer; }
                .sc-thumb-box img { max-width: 100%; max-height: 100%; box-shadow: 0 3px 10px rgba(15, 23, 42, 0.08); display: block; }
                .sc-card-zoom-btn {
                    position: absolute; top: 5px; right: 5px; width: 22px; height: 22px; border-radius: 6px;
                    border: 1px solid rgba(15, 23, 42, 0.08); background: rgba(255, 255, 255, 0.9); color: #334155;
                    display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
                }
                .sc-card-footer { padding: 0.3rem 0.4rem; background: #ffffff; border-top: 1px solid rgba(15, 23, 42, 0.06); display: flex; align-items: center; justify-content: space-between; gap: 0.2rem; }
                .sc-footer-left { display: inline-flex; align-items: center; gap: 0.16rem; cursor: grab; touch-action: none; }
                .sc-drag-grip { color: #cbd5e1; }
                .sc-page-num { color: #475569; font-weight: 600; font-size: 0.66rem; white-space: nowrap; }
                .sc-footer-actions { display: inline-flex; align-items: center; gap: 0.18rem; }
                .sc-card-icon-btn, .sc-card-delete-btn {
                    width: 22px; height: 22px; padding: 0; border-radius: 6px; border: 1px solid transparent;
                    background: transparent; color: #94a3b8; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; transition: all 0.15s ease;
                }
                .sc-card-icon-btn:hover { background: rgba(6, 181, 212, 0.1); color: #0891b2; }
                .sc-card-delete-btn:hover { background: rgba(244, 63, 94, 0.1); color: #f43f5e; }

                /* Sidebar Summary & Export */
                .sc-summary-card {
                    background: linear-gradient(180deg, #ffffff 0%, rgb(244, 253, 255) 100%);
                    border: 1px solid rgba(6, 181, 212, 0.16); border-radius: 20px; padding: 1.1rem;
                    box-shadow: var(--sc-depth-card); position: sticky; top: 3.4rem; width: 100%; box-sizing: border-box;
                }
                .sc-summary-head { display: flex; align-items: baseline; justify-content: space-between; gap: 0.5rem; margin-bottom: 0.85rem; }
                .sc-summary-title { font-size: 0.92rem; font-weight: 550; margin: 0; color: #0f172a; }
                .sc-summary-count { font-size: 0.7rem; font-weight: 500; color: #64748b; }
                .sc-field-group { margin-bottom: 0.88rem; }
                .sc-field-label { display: block; font-size: 0.7rem; font-weight: 500; color: #475569; margin-bottom: 0.35rem; }
                .sc-filename-row { display: flex; align-items: center; gap: 0.4rem; }
                .sc-filename-input {
                    flex: 1; min-width: 0; padding: 0.5rem 0.68rem; font-size: 0.78rem; font-weight: 500;
                    border: 1px solid rgba(15, 23, 42, 0.12); border-radius: 11px; outline: none; color: #0f172a; background: #ffffff; box-sizing: border-box;
                }
                .sc-filename-input:focus { border-color: #06b5d4; box-shadow: 0 0 0 3px rgba(6, 181, 212, 0.12); }
                .sc-ext-badge { font-size: 0.68rem; font-weight: 550; color: #0891b2; background: rgba(6, 181, 212, 0.1); padding: 0.4rem 0.55rem; border-radius: 10px; flex-shrink: 0; }
                .sc-export-actions { display: flex; flex-direction: column; gap: 0.5rem; }
                .sc-export-btn {
                    width: 100%; border: none; padding: 0.74rem 1rem; font-weight: 550;
                    display: flex; align-items: center; justify-content: center; gap: 7px;
                    cursor: pointer; transition: all 0.2s ease; font-size: 0.82rem; border-radius: 999px; color: #ffffff;
                    background: linear-gradient(135deg, #22d3ee 0%, #06b5d4 100%);
                    box-shadow: 0 8px 18px -6px rgba(6, 181, 212, 0.38), inset 0 1px 0 rgba(255, 255, 255, 0.32);
                }
                .sc-export-btn:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 10px 22px -6px rgba(6, 181, 212, 0.46), inset 0 1px 0 rgba(255, 255, 255, 0.32); }
                .sc-export-btn:disabled { opacity: 0.45; cursor: not-allowed; background: #cbd5e1 !important; box-shadow: none !important; color: #64748b !important; }
                .sc-ocr-btn {
                    width: 100%; padding: 0.6rem 0.9rem; font-size: 0.75rem; font-weight: 550; border-radius: 999px;
                    border: 1px solid rgba(6, 181, 212, 0.28); background: rgb(236, 254, 255); color: #0891b2; cursor: pointer;
                    display: flex; align-items: center; justify-content: center; gap: 6px; transition: all 0.16s ease;
                }
                .sc-ocr-btn:hover:not(:disabled) { border-color: #06b5d4; background: rgb(207, 250, 254); }
                .sc-ocr-btn:disabled { opacity: 0.5; cursor: not-allowed; }
                .sc-zip-btn {
                    width: 100%; padding: 0.6rem 0.9rem; font-size: 0.75rem; font-weight: 550; border-radius: 999px;
                    border: 1px solid rgba(15, 23, 42, 0.1); background: #ffffff; color: #475569; cursor: pointer;
                    display: flex; align-items: center; justify-content: center; gap: 6px;
                }
                .sc-zip-btn:hover:not(:disabled) { border-color: rgba(6, 181, 212, 0.34); color: #0891b2; }

                /* Undo Dock & Zoom Dialog */
                .sc-undo-dock {
                    position: fixed; bottom: 5.2rem; left: 50%; transform: translateX(-50%); z-index: 9990;
                    display: flex; align-items: center; justify-content: space-between; gap: 0.75rem;
                    background: rgba(255, 255, 255, 0.96); backdrop-filter: blur(14px);
                    border: 1px solid rgba(6, 181, 212, 0.26); border-radius: 16px;
                    padding: 0.55rem 0.72rem; box-shadow: 0 14px 32px -10px rgba(15, 23, 42, 0.2), 0 4px 12px -4px rgba(6, 181, 212, 0.18);
                    max-width: min(92vw, 440px);
                }
                .sc-undo-dock-info { display: flex; align-items: center; gap: 0.5rem; min-width: 0; }
                .sc-undo-dock-icon { width: 26px; height: 26px; border-radius: 8px; background: rgb(236, 254, 255); color: #0891b2; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
                .sc-undo-dock-text { font-size: 0.76rem; font-weight: 500; color: #0f172a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .sc-undo-dock-actions { display: flex; align-items: center; gap: 0.35rem; flex-shrink: 0; }
                .sc-undo-dock-btn { border: none; border-radius: 999px; padding: 0.32rem 0.68rem; font-size: 0.72rem; font-weight: 550; cursor: pointer; }
                .sc-undo-dock-btn.primary { background: linear-gradient(135deg, #22d3ee 0%, #06b5d4 100%); color: #ffffff; }
                .sc-undo-dock-btn.subtle { background: #f1f5f9; color: #334155; }
                .sc-undo-dock-close { background: transparent; border: none; color: #94a3b8; cursor: pointer; padding: 0.2rem; display: flex; align-items: center; }

                .sc-zoom-backdrop { position: fixed; inset: 0; z-index: 9999; background: rgba(15, 23, 42, 0.5); backdrop-filter: blur(6px); display: flex; align-items: center; justify-content: center; padding: 1rem; }
                .sc-zoom-dialog { width: min(92vw, 560px); max-height: 90vh; background: #ffffff; border-radius: 20px; padding: 1rem; box-shadow: 0 24px 60px rgba(15, 23, 42, 0.28); display: flex; flex-direction: column; gap: 0.75rem; }
                .sc-zoom-head { display: flex; align-items: center; justify-content: space-between; font-size: 0.82rem; font-weight: 550; color: #0f172a; gap: 0.5rem; }
                .sc-zoom-head-actions { display: inline-flex; align-items: center; gap: 0.35rem; }
                .sc-zoom-pill { display: inline-flex; align-items: center; gap: 0.25rem; border: 1px solid rgba(15, 23, 42, 0.1); background: #f8fafc; color: #334155; border-radius: 999px; padding: 0.28rem 0.62rem; font-size: 0.7rem; font-weight: 550; cursor: pointer; }
                .sc-zoom-close { width: 28px; height: 28px; border-radius: 999px; border: 1px solid rgba(15, 23, 42, 0.1); background: #f8fafc; color: #475569; display: flex; align-items: center; justify-content: center; cursor: pointer; }
                .sc-zoom-body { display: flex; justify-content: center; align-items: center; overflow: auto; max-height: 75vh; background: #f8fafc; border-radius: 12px; padding: 0.5rem; }
                .sc-zoom-body img { max-width: 100%; max-height: 70vh; object-fit: contain; display: block; }

                /* Post-Download Completion & Other Tools */
                .sc-complete-wrap { width: 100%; max-width: 720px; margin: 0.75rem auto 0; display: flex; flex-direction: column; gap: 1.5rem; }
                .sc-complete-card {
                    background: linear-gradient(180deg, #ffffff 0%, rgb(244, 253, 255) 100%);
                    border: 1px solid rgba(6, 181, 212, 0.18); border-radius: 22px; padding: 1.35rem;
                    box-shadow: var(--sc-depth-card); display: flex; flex-direction: column; gap: 1rem;
                }
                .sc-complete-top { display: flex; flex-direction: column; align-items: flex-start; gap: 0.45rem; }
                .sc-complete-badge { display: inline-flex; align-items: center; gap: 0.35rem; padding: 0.28rem 0.72rem; border-radius: 999px; background: #ecfdf5; border: 1px solid rgba(16, 185, 129, 0.22); color: #059669; font-size: 0.72rem; font-weight: 550; }
                .sc-complete-heading { margin: 0; font-size: 1.12rem; font-weight: 600; color: #0f172a; letter-spacing: -0.015em; }
                .sc-final-file-well {
                    background: linear-gradient(135deg, rgb(236, 254, 255) 0%, rgb(207, 250, 254) 52%, rgb(224, 251, 255) 100%);
                    border: 1px solid rgba(6, 181, 212, 0.18); border-radius: 16px; padding: 0.85rem; box-shadow: var(--sc-depth-inset-lg);
                }
                .sc-final-file-row { background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.08); border-radius: 0; padding: 0.7rem 0.85rem; display: flex; align-items: center; gap: 0.85rem; box-shadow: 0 6px 14px -8px rgba(15, 23, 42, 0.12); }
                .sc-final-thumb { width: 44px; height: 58px; border: 1px solid rgba(15, 23, 42, 0.1); border-radius: 0; background: #f8fafc; display: flex; align-items: center; justify-content: center; overflow: hidden; flex-shrink: 0; }
                .sc-final-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
                .sc-final-meta-col { min-width: 0; flex: 1; }
                .sc-final-filename { margin: 0 0 0.22rem; font-size: 0.92rem; font-weight: 600; color: #0f172a; word-break: break-word; }
                .sc-final-specs { margin: 0; font-size: 0.74rem; font-weight: 450; color: #64748b; }
                .sc-complete-actions { display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap; }
                .sc-download-again-btn { flex: 1; min-width: 170px; }
                .sc-secondary-pill-btn {
                    display: inline-flex; align-items: center; justify-content: center; gap: 0.32rem; padding: 0.72rem 1.05rem;
                    border-radius: 999px; border: 1px solid rgba(15, 23, 42, 0.12); background: #ffffff; color: #334155;
                    font-size: 0.8rem; font-weight: 550; cursor: pointer; transition: all 0.18s ease;
                }
                .sc-secondary-pill-btn:hover { border-color: rgba(6, 181, 212, 0.36); color: #0891b2; }

                .sc-other-tools-section { display: flex; flex-direction: column; gap: 0.72rem; }
                .sc-other-tools-header { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
                .sc-other-tools-header h3 { margin: 0; font-size: 0.9rem; font-weight: 550; color: #0f172a; }
                .sc-all-tools-link { display: inline-flex; align-items: center; gap: 0.28rem; border: none; background: transparent; color: #0891b2; font-size: 0.76rem; font-weight: 550; cursor: pointer; padding: 0.2rem 0.1rem; }
                .sc-other-tools-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(195px, 1fr)); gap: 0.65rem; }
                .sc-other-tool-card {
                    display: flex; align-items: center; gap: 0.65rem; padding: 0.72rem 0.85rem; background: #ffffff;
                    border: 1px solid rgba(15, 23, 42, 0.08); border-radius: 16px;
                    box-shadow: 0 6px 16px -10px rgba(15, 23, 42, 0.12), inset 0 1px 0 #ffffff; cursor: pointer; text-align: left;
                    transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
                }
                .sc-other-tool-card:hover { transform: translateY(-2px); border-color: rgba(6, 181, 212, 0.32); box-shadow: 0 10px 22px -10px rgba(6, 181, 212, 0.22); }
                .sc-other-tool-icon { width: 34px; height: 34px; border-radius: 10px; background: rgba(6, 181, 212, 0.1); color: #0891b2; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
                .sc-other-tool-text { display: flex; flex-direction: column; min-width: 0; flex: 1; }
                .sc-other-tool-text strong { font-size: 0.78rem; font-weight: 550; color: #0f172a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .sc-other-tool-text span { font-size: 0.67rem; font-weight: 450; color: #64748b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .sc-other-tool-arrow { color: #94a3b8; flex-shrink: 0; }

                .sc-camera-error-box {
                    width: 100%; max-width: 680px; margin: 1rem auto 0; background: #fff7ed; border: 1px solid #fed7aa; border-radius: 14px;
                    padding: 0.7rem 0.95rem; color: #9a3412; font-size: 0.78rem; display: flex; align-items: center; gap: 0.55rem;
                }
                .error-toast { position: fixed; bottom: 2rem; left: 50%; transform: translateX(-50%); background: #ffffff; padding: 0.85rem 1.35rem; border-radius: 14px; box-shadow: 0 20px 40px rgba(15, 23, 42, 0.14); display: flex; align-items: center; gap: 10px; z-index: 10000; border: 1px solid #fee2e2; font-size: 0.82rem; }
                .success-toast { position: fixed; bottom: 2rem; left: 50%; transform: translateX(-50%); color: #ffffff; padding: 0.78rem 1.35rem; border-radius: 999px; display: flex; align-items: center; gap: 10px; z-index: 10000; font-size: 0.82rem; font-weight: 550; box-shadow: 0 20px 40px rgba(15, 23, 42, 0.2); background: #0f172a; }
                .toast-close-btn { background: none; border: none; color: #94a3b8; cursor: pointer; margin-left: auto; }
                .spin { animation: spin 1s linear infinite; }
                @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }

                @media (max-width: 768px) {
                    .scanner-container { padding-top: 0 !important; padding-bottom: 5.5rem !important; }
                    .sc-header { margin: 0 -0.75rem 0.85rem; padding: calc(env(safe-area-inset-top, 0px) + 0.65rem) 0.75rem 0.65rem; }
                    .sc-title { font-size: 0.94rem; }
                    .sc-cap-item { padding: 0.38rem 0.42rem; gap: 0.3rem; }
                    .sc-cap-text h3 { font-size: 0.66rem; }
                    .sc-video-frame.is-fullscreen { height: 100%; min-height: 0; }
                    .sc-cam-fit-bar.is-fullscreen { padding: 0.32rem 0.38rem; gap: 0.35rem; }
                    .sc-cam-preset-chip.is-fs { font-size: 0.65rem; padding: 0.24rem 0.5rem; }
                    .sc-pages-well { padding: 0.62rem; border-radius: 16px; }
                    .sc-page-card { flex: 0 0 118px; width: 118px; border-radius: 0; }
                    .sc-editor-stage { min-height: 240px; padding: 0.7rem; }
                    .sc-editor-controls { position: static; padding: 0.85rem; }
                    .sc-summary-card { position: static; margin-top: 0.25rem; padding: 1rem; }
                    .sc-complete-card { padding: 1rem; border-radius: 18px; }
                    .sc-other-tools-grid { grid-template-columns: 1fr; }
                }
            `}</style>
        </main>
    );
};

export default Scanner;
