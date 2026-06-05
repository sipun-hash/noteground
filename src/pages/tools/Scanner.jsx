import SEO from '../../components/SEO';
import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { 
    FileText, ChevronLeft, Camera, Upload, 
    Trash2, Download, RefreshCw, Sliders,
    SlidersHorizontal, Sparkles, AlertCircle, Plus, Check, Play, Square,
    ChevronDown, ChevronUp, RotateCw, FlipHorizontal, FlipVertical, Crop, X
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PDFDocument } from 'pdf-lib';
import JSZip from 'jszip';

const Scanner = () => {
    const navigate = useNavigate();
    const [scannedPages, setScannedPages] = useState([]);
    
    // Camera Stream states
    const [isCameraActive, setIsCameraActive] = useState(false);
    const [cameraError, setCameraError] = useState(null);
    const [stream, setStream] = useState(null);
    
    // Uploaded / Snapped raw image
    const [rawImage, setRawImage] = useState(null);
    
    // Processing filter states
    const [activeFilter, setActiveFilter] = useState('magic'); // original, magic, grayscale, monochrome, invert
    const [brightness, setBrightness] = useState(100); // 60 to 140
    const [contrast, setContrast] = useState(100); // 60 to 140
    const [outputName, setOutputName] = useState('scanned_document');
    const [fullscreenPage, setFullscreenPage] = useState(null);

    // Crop & Transform states
    const [rotation, setRotation] = useState(0); // 0, 90, 180, 270
    const [flipH, setFlipH] = useState(false);
    const [flipV, setFlipV] = useState(false);
    const [cropTop, setCropTop] = useState(0); // 0 to 50
    const [cropBottom, setCropBottom] = useState(0); // 0 to 50
    const [cropLeft, setCropLeft] = useState(0); // 0 to 50
    const [cropRight, setCropRight] = useState(0); // 0 to 50

    // Collapsible panels
    const [filtersExpanded, setFiltersExpanded] = useState(true);
    const [transformExpanded, setTransformExpanded] = useState(false);
    const [tuningExpanded, setTuningExpanded] = useState(false);
    
    const [processing, setProcessing] = useState(false);
    const [success, setSuccess] = useState(null);
    const [error, setError] = useState(null);

    const videoRef = useRef(null);
    const fileInputRef = useRef(null);
    const activeStreamRef = useRef(null);

    // Sync stream ref
    useEffect(() => {
        activeStreamRef.current = stream;
    }, [stream]);

    // Stop camera feed when component unmounts
    useEffect(() => {
        return () => {
            if (activeStreamRef.current) {
                activeStreamRef.current.getTracks().forEach(track => track.stop());
            }
        };
    }, []);

    const showPrevFullscreenPage = () => {
        if (!fullscreenPage) return;
        const idx = scannedPages.findIndex(p => p.id === fullscreenPage.id);
        if (idx > 0) {
            setFullscreenPage(scannedPages[idx - 1]);
        }
    };

    const showNextFullscreenPage = () => {
        if (!fullscreenPage) return;
        const idx = scannedPages.findIndex(p => p.id === fullscreenPage.id);
        if (idx < scannedPages.length - 1) {
            setFullscreenPage(scannedPages[idx + 1]);
        }
    };

    // Keyboard handlers for fullscreen preview
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (!fullscreenPage) return;
            if (e.key === 'ArrowLeft') {
                showPrevFullscreenPage();
            } else if (e.key === 'ArrowRight') {
                showNextFullscreenPage();
            } else if (e.key === 'Escape') {
                setFullscreenPage(null);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [fullscreenPage, scannedPages]);

    // Handle Camera activation
    const startCamera = async () => {
        setCameraError(null);
        setIsCameraActive(true);
        setRawImage(null);

        try {
            const constraints = {
                video: {
                    facingMode: 'environment',
                    width: { ideal: 1920 },
                    height: { ideal: 1080 }
                },
                audio: false
            };
            const mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
            setStream(mediaStream);
            if (videoRef.current) {
                videoRef.current.srcObject = mediaStream;
            }
        } catch (err) {
            console.error("Camera access failed:", err);
            try {
                const fallbackStream = await navigator.mediaDevices.getUserMedia({ video: true });
                setStream(fallbackStream);
                if (videoRef.current) {
                    videoRef.current.srcObject = fallbackStream;
                }
            } catch (fallbackErr) {
                setIsCameraActive(false);
                setCameraError("Could not access your camera. Please upload an image or check permissions.");
            }
        }
    };

    const stopCamera = () => {
        if (stream) {
            stream.getTracks().forEach(track => track.stop());
            setStream(null);
        }
        setIsCameraActive(false);
    };

    const resetEditorControls = () => {
        setActiveFilter('magic');
        setBrightness(100);
        setContrast(100);
        setRotation(0);
        setFlipH(false);
        setFlipV(false);
        setCropTop(0);
        setCropBottom(0);
        setCropLeft(0);
        setCropRight(0);
        setFiltersExpanded(true);
        setTransformExpanded(false);
        setTuningExpanded(false);
    };

    // Snap image from live stream
    const capturePhoto = () => {
        if (!videoRef.current) return;
        
        const video = videoRef.current;
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        
        const ctx = canvas.getContext('2d');
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        
        const dataUrl = canvas.toDataURL('image/jpeg');
        resetEditorControls();
        setRawImage(dataUrl);
        stopCamera();
    };

    // Handle file uploads
    const handleFileUpload = (e) => {
        const file = e.target.files[0];
        if (!file || !file.type.startsWith('image/')) {
            setError("Please upload a valid note or document image.");
            return;
        }

        const reader = new FileReader();
        reader.onload = () => {
            resetEditorControls();
            setRawImage(reader.result);
            setIsCameraActive(false);
            stopCamera();
            setError(null);
        };
        reader.readAsDataURL(file);
    };

    const applyProcessedFilters = (imgDataUrl, filter, bVal, cVal, rotVal, fH, fV, cT, cB, cL, cR) => {
        return new Promise((resolve) => {
            const img = new Image();
            img.onload = () => {
                // 1. Calculate cropped source dimensions
                const srcX = (cL / 100) * img.width;
                const srcY = (cT / 100) * img.height;
                const srcW = img.width - ((cL + cR) / 100) * img.width;
                const srcH = img.height - ((cT + cB) / 100) * img.height;

                // 2. Create offscreen canvas for cropping
                const cropCanvas = document.createElement('canvas');
                cropCanvas.width = srcW;
                cropCanvas.height = srcH;
                const cropCtx = cropCanvas.getContext('2d');
                cropCtx.drawImage(img, srcX, srcY, srcW, srcH, 0, 0, srcW, srcH);

                // 3. Create target canvas for rotation & flipping
                const targetCanvas = document.createElement('canvas');
                const isRotated90or270 = (rotVal === 90 || rotVal === 270);
                targetCanvas.width = isRotated90or270 ? srcH : srcW;
                targetCanvas.height = isRotated90or270 ? srcW : srcH;
                const ctx = targetCanvas.getContext('2d');

                // Move origin to center of target canvas
                ctx.translate(targetCanvas.width / 2, targetCanvas.height / 2);

                // Apply rotation
                ctx.rotate((rotVal * Math.PI) / 180);

                // Apply flipping
                const scaleX = fH ? -1 : 1;
                const scaleY = fV ? -1 : 1;
                ctx.scale(scaleX, scaleY);

                // Draw cropped image centered at origin
                ctx.drawImage(cropCanvas, -srcW / 2, -srcH / 2);

                // 4. Apply pixel filters (Brightness, Contrast, filter preset)
                const imgData = ctx.getImageData(0, 0, targetCanvas.width, targetCanvas.height);
                const data = imgData.data;
                
                const bFactor = bVal / 100;
                const cFactor = (cVal - 100) / 100 + 1;
                
                for (let i = 0; i < data.length; i += 4) {
                    let r = data[i];
                    let g = data[i+1];
                    let b = data[i+2];
                    
                    // Contrast
                    r = ((r - 128) * cFactor) + 128;
                    g = ((g - 128) * cFactor) + 128;
                    b = ((b - 128) * cFactor) + 128;
                    
                    // Brightness
                    r *= bFactor;
                    g *= bFactor;
                    b *= bFactor;
                    
                    // Presets
                    if (filter === 'grayscale' || filter === 'monochrome' || filter === 'magic') {
                        const gray = 0.299 * r + 0.587 * g + 0.114 * b;
                        
                        if (filter === 'monochrome') {
                            const v = gray > 120 ? 255 : 0;
                            r = g = b = v;
                        } else if (filter === 'grayscale') {
                            r = g = b = gray;
                        } else if (filter === 'magic') {
                            r = Math.min(255, Math.max(0, r * 1.15));
                            g = Math.min(255, Math.max(0, g * 1.15));
                            b = Math.min(255, Math.max(0, b * 1.15));
                        }
                    } else if (filter === 'invert') {
                        r = 255 - r;
                        g = 255 - g;
                        b = 255 - b;
                    }
                    
                    data[i] = Math.min(255, Math.max(0, r));
                    data[i+1] = Math.min(255, Math.max(0, g));
                    data[i+2] = Math.min(255, Math.max(0, b));
                }
                
                ctx.putImageData(imgData, 0, 0);
                resolve(targetCanvas.toDataURL('image/jpeg', 0.9));
            };
            img.src = imgDataUrl;
        });
    };

    const handleSavePage = async () => {
        if (!rawImage) return;
        setProcessing(true);

        try {
            const processedUrl = await applyProcessedFilters(
                rawImage, 
                activeFilter, 
                brightness, 
                contrast,
                rotation,
                flipH,
                flipV,
                cropTop,
                cropBottom,
                cropLeft,
                cropRight
            );
            setScannedPages(prev => [
                ...prev,
                {
                    id: Math.random().toString(36).substring(2, 9),
                    preview: processedUrl
                }
            ]);
            setRawImage(null);
            setSuccess("Scanned page saved to deck!");
            setTimeout(() => setSuccess(null), 2500);
        } catch (err) {
            console.error("Filter processing failed:", err);
            setError("Failed to apply filters to scanned document.");
        } finally {
            setProcessing(false);
        }
    };

    const handleRemovePage = (id) => {
        setScannedPages(prev => prev.filter(p => p.id !== id));
    };

    const handleCompilePdf = async () => {
        if (scannedPages.length === 0) return;
        setProcessing(true);
        setError(null);

        try {
            const pdfDoc = await PDFDocument.create();
            
            for (const pageObj of scannedPages) {
                const base64Data = pageObj.preview.split(',')[1];
                const imageBytes = Uint8Array.from(atob(base64Data), c => c.charCodeAt(0));
                
                const embeddedImage = await pdfDoc.embedJpg(imageBytes);
                const page = pdfDoc.addPage([embeddedImage.width, embeddedImage.height]);
                
                page.drawImage(embeddedImage, {
                    x: 0,
                    y: 0,
                    width: embeddedImage.width,
                    height: embeddedImage.height
                });
            }

            const pdfBytes = await pdfDoc.save();
            const blob = new Blob([pdfBytes], { type: 'application/pdf' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            const finalName = `${outputName.trim() || 'scanned_document'}.pdf`;
            link.download = finalName;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
            
            setSuccess("Successfully compiled scanned PDF!");
            setTimeout(() => setSuccess(null), 3000);
        } catch (err) {
            console.error("Compilation Error:", err);
            setError("Failed to compile scanner images to PDF.");
        } finally {
            setProcessing(false);
        }
    };

    const handleCompileZip = async () => {
        if (scannedPages.length === 0) return;
        setProcessing(true);
        setError(null);

        try {
            const zip = new JSZip();
            const fileBaseName = outputName.trim() || 'scanned_document';
            
            for (let i = 0; i < scannedPages.length; i++) {
                const page = scannedPages[i];
                const base64Data = page.preview.split(',')[1];
                const imageBytes = Uint8Array.from(atob(base64Data), c => c.charCodeAt(0));
                zip.file(`${fileBaseName}_page_${String(i + 1).padStart(3, '0')}.jpg`, imageBytes);
            }
            
            const zipContent = await zip.generateAsync({ type: 'blob' });
            const url = URL.createObjectURL(zipContent);
            const link = document.createElement('a');
            link.href = url;
            link.download = `${fileBaseName}_images.zip`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);

            setSuccess("Scans compiled into ZIP successfully!");
            setTimeout(() => setSuccess(null), 3000);
        } catch (err) {
            console.error("ZIP Error:", err);
            setError("Failed to bundle scanned pages as ZIP.");
        } finally {
            setProcessing(false);
        }
    };

    const resetScanSession = () => {
        setScannedPages([]);
        setRawImage(null);
        setOutputName('scanned_document');
        setFullscreenPage(null);
        stopCamera();
    };

    return (
        <main className="container pop-in" style={{ paddingBottom: '4rem', paddingTop: '1rem' }}>
            <SEO title="Document Scanner Online – Scan to PDF" description="Document Scanner Online – Scan to PDF quickly and securely right in your browser. No installation required. Free tools by Noteground." />
            <div className="compact-header-row" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', background: 'white', padding: '0.75rem 1.25rem', border: '1px solid #e2e8f0', borderInlineStart: '4px solid #f43f5e', borderRadius: '12px', boxShadow: '0 4px 12px rgba(0,0,0,0.02)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <button onClick={() => navigate('/workspace')} style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#475569', fontWeight: '800', fontSize: '0.75rem', background: '#f1f5f9', border: 'none', padding: '0.45rem 0.85rem', borderRadius: '8px', cursor: 'pointer', transition: 'all 0.2s' }} className="btn-back-compact">
                        <ChevronLeft size={14} /> Back
                    </button>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div style={{ background: '#ffe4e6', color: '#f43f5e', padding: '0.35rem', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <Camera size={16} />
                        </div>
                        <h1 style={{ fontSize: '1.05rem', fontWeight: '900', color: '#1e293b', margin: 0 }}>Document Scanner Studio</h1>
                    </div>
                </div>
                {scannedPages.length > 0 && <button onClick={resetScanSession} style={{ color: '#ef4444', fontSize: '0.75rem', fontWeight: '800', background: 'none', border: 'none', cursor: 'pointer' }}>Clear Deck</button>}
            </div>

            <div className="merge-layout-grid has-files">
                <div className="merge-main">
                    {!isCameraActive && !rawImage && (
                        <div className="scanner-dropzone-options">
                            <div 
                                onClick={startCamera}
                                className="dropzone-box camera-box"
                            >
                                <div className="icon-badge camera"><Camera size={26} /></div>
                                <h3>Scan via Camera</h3>
                                <p>Snaps notebook sheets instantly using your lens</p>
                            </div>

                            <div 
                                onClick={() => fileInputRef.current.click()}
                                className="dropzone-box upload-box"
                            >
                                <input type="file" ref={fileInputRef} onChange={handleFileUpload} accept="image/*" style={{ display: 'none' }} />
                                <div className="icon-badge upload"><Upload size={26} /></div>
                                <h3>Upload Page Image</h3>
                                <p>Select standard note photos (PNG, JPG, WEBP)</p>
                            </div>
                        </div>
                    )}

                    {/* Camera stream */}
                    {isCameraActive && (
                        <div className="camera-viewport-card">
                            <div className="camera-overlay-details">
                                <p>Align your document page within the viewfinder</p>
                            </div>
                            <video ref={videoRef} autoPlay playsInline className="video-viewport" />
                            <div className="camera-controls-bar">
                                <button onClick={capturePhoto} className="btn-camera-snap">
                                    <Camera size={16} /> Capture Page
                                </button>
                                <button onClick={stopCamera} className="btn-camera-cancel">
                                    Cancel
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Snapped raw filters editor */}
                    {rawImage && (
                        <div className="snap-filter-editor-container">
                            <div className="split-grid-toolbar scan-toolbar">
                                <div className="toolbar-details">
                                    <h3>Configure Page Filters</h3>
                                    <p>Enhance readability before committing to your scanner deck.</p>
                                </div>
                                <div className="toolbar-actions" style={{ display: 'flex', gap: '0.5rem' }}>
                                    <button onClick={handleSavePage} className="btn-save-scanned-page"><Check size={14} /> Commit to Deck</button>
                                    <button onClick={() => setRawImage(null)} className="btn-toolbar-sec btn-clear">Discard</button>
                                </div>
                            </div>

                            <div className="filter-preview-workspace">
                                <div className="image-preview-box">
                                    <div className="preview-container-wrapper" style={{ position: 'relative', display: 'inline-block', overflow: 'hidden', maxWidth: '100%', maxHeight: '420px', borderRadius: '12px' }}>
                                        <img 
                                            src={rawImage} 
                                            alt="Raw Capture" 
                                            style={{ 
                                                maxHeight: '420px',
                                                maxWidth: '100%',
                                                display: 'block',
                                                transform: `rotate(${rotation}deg) scaleX(${flipH ? -1 : 1}) scaleY(${flipV ? -1 : 1})`,
                                                filter: `brightness(${brightness}%) contrast(${contrast}%) ${
                                                    activeFilter === 'grayscale' ? 'grayscale(1)' : 
                                                    activeFilter === 'monochrome' ? 'contrast(2) grayscale(1)' :
                                                    activeFilter === 'magic' ? 'saturate(1.2) contrast(1.1)' : 
                                                    activeFilter === 'invert' ? 'invert(1)' : 'none'
                                                }`,
                                                transition: 'transform 0.2s cubic-bezier(0.4, 0, 0.2, 1)'
                                            }}
                                            className="processed-preview-img" 
                                        />
                                        {/* Crop Highlight Overlay */}
                                        <div style={{
                                            position: 'absolute',
                                            top: `${cropTop}%`,
                                            bottom: `${cropBottom}%`,
                                            left: `${cropLeft}%`,
                                            right: `${cropRight}%`,
                                            border: '2.5px dashed #10b981',
                                            boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.65)',
                                            pointerEvents: 'none',
                                            transition: 'all 0.15s ease-out',
                                            borderRadius: '4px'
                                        }} />
                                    </div>
                                </div>

                                <div className="filter-settings-sidebar">
                                    {/* 1. Accordion Section: Visual Filters */}
                                    <div className="accordion-section" style={{ borderBottom: '1px solid #e2e8f0', marginBottom: '0.5rem' }}>
                                        <div 
                                            className="accordion-header" 
                                            onClick={() => setFiltersExpanded(!filtersExpanded)}
                                            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.85rem 0.5rem', cursor: 'pointer', userSelect: 'none' }}
                                        >
                                            <span style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.72rem', fontWeight: '850', color: '#1e293b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                                                <Sparkles size={13} style={{ color: '#10b981' }} /> Visual Filters
                                            </span>
                                            {filtersExpanded ? <ChevronUp size={14} color="#64748b" /> : <ChevronDown size={14} color="#64748b" />}
                                        </div>
                                        <AnimatePresence initial={false}>
                                            {filtersExpanded && (
                                                <motion.div
                                                    initial={{ height: 0, opacity: 0 }}
                                                    animate={{ height: 'auto', opacity: 1 }}
                                                    exit={{ height: 0, opacity: 0 }}
                                                    transition={{ duration: 0.2 }}
                                                    style={{ overflow: 'hidden' }}
                                                >
                                                    <div className="accordion-content" style={{ padding: '0.5rem 0.5rem 1rem 0.5rem' }}>
                                                        <div className="control-group" style={{ marginBottom: 0 }}>
                                                            <div className="sidebar-select-wrapper">
                                                                <select
                                                                    className="sidebar-select-control"
                                                                    value={activeFilter}
                                                                    onChange={(e) => setActiveFilter(e.target.value)}
                                                                >
                                                                    <option value="original">Original Scan</option>
                                                                    <option value="magic">Magic Enhance</option>
                                                                    <option value="grayscale">Clean Grayscale</option>
                                                                    <option value="monochrome">Monochrome Xerox</option>
                                                                    <option value="invert">Negative (Dark)</option>
                                                                </select>
                                                                <span className="sidebar-select-arrow">▾</span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </motion.div>
                                            )}
                                        </AnimatePresence>
                                    </div>

                                    {/* 2. Accordion Section: Crop & Transform */}
                                    <div className="accordion-section" style={{ borderBottom: '1px solid #e2e8f0', marginBottom: '0.5rem' }}>
                                        <div 
                                            className="accordion-header" 
                                            onClick={() => setTransformExpanded(!transformExpanded)}
                                            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.85rem 0.5rem', cursor: 'pointer', userSelect: 'none' }}
                                        >
                                            <span style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.72rem', fontWeight: '850', color: '#1e293b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                                                <Crop size={13} style={{ color: '#10b981' }} /> Crop & Transform
                                            </span>
                                            {transformExpanded ? <ChevronUp size={14} color="#64748b" /> : <ChevronDown size={14} color="#64748b" />}
                                        </div>
                                        <AnimatePresence initial={false}>
                                            {transformExpanded && (
                                                <motion.div
                                                    initial={{ height: 0, opacity: 0 }}
                                                    animate={{ height: 'auto', opacity: 1 }}
                                                    exit={{ height: 0, opacity: 0 }}
                                                    transition={{ duration: 0.2 }}
                                                    style={{ overflow: 'hidden' }}
                                                >
                                                    <div className="accordion-content" style={{ padding: '0.5rem 0.5rem 1rem 0.5rem' }}>
                                                        <div className="transform-buttons-row" style={{ display: 'flex', gap: '0.4rem', marginBottom: '1rem' }}>
                                                            <button 
                                                                type="button" 
                                                                onClick={() => setRotation(prev => (prev + 90) % 360)}
                                                                className="action-btn-pill"
                                                                style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px', padding: '0.45rem 0.25rem', fontSize: '0.7rem', fontWeight: '800', border: '1px solid #cbd5e1', background: '#f8fafc', color: '#475569', cursor: 'pointer', borderRadius: '8px', transition: 'all 0.2s' }}
                                                            >
                                                                 <RotateCw size={11} /> Rotate
                                                            </button>
                                                            <button 
                                                                type="button" 
                                                                onClick={() => setFlipH(prev => !prev)}
                                                                className={`action-btn-pill ${flipH ? 'active' : ''}`}
                                                                style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px', padding: '0.45rem 0.25rem', fontSize: '0.7rem', fontWeight: '800', border: flipH ? '1px solid #10b981' : '1px solid #cbd5e1', background: flipH ? '#e6fdf5' : '#f8fafc', color: flipH ? '#10b981' : '#475569', cursor: 'pointer', borderRadius: '8px', transition: 'all 0.2s' }}
                                                            >
                                                                <FlipHorizontal size={11} /> Flip H
                                                            </button>
                                                            <button 
                                                                type="button" 
                                                                onClick={() => setFlipV(prev => !prev)}
                                                                className={`action-btn-pill ${flipV ? 'active' : ''}`}
                                                                style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px', padding: '0.45rem 0.25rem', fontSize: '0.7rem', fontWeight: '800', border: flipV ? '1px solid #10b981' : '1px solid #cbd5e1', background: flipV ? '#e6fdf5' : '#f8fafc', color: flipV ? '#10b981' : '#475569', cursor: 'pointer', borderRadius: '8px', transition: 'all 0.2s' }}
                                                            >
                                                                <FlipVertical size={11} /> Flip V
                                                            </button>
                                                        </div>

                                                        <div className="crop-sliders-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                                                            <div className="slider-item">
                                                                <div className="slider-label" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', fontWeight: '750', color: '#475569', marginBottom: '2px' }}>
                                                                    <span>Crop Top</span>
                                                                    <span>{cropTop}%</span>
                                                                </div>
                                                                <input 
                                                                    type="range" 
                                                                    min="0" 
                                                                    max="45" 
                                                                    value={cropTop} 
                                                                    onChange={(e) => setCropTop(parseInt(e.target.value))}
                                                                    className="range-slider-sub"
                                                                />
                                                            </div>
                                                            <div className="slider-item">
                                                                <div className="slider-label" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', fontWeight: '750', color: '#475569', marginBottom: '2px' }}>
                                                                    <span>Crop Bottom</span>
                                                                    <span>{cropBottom}%</span>
                                                                </div>
                                                                <input 
                                                                    type="range" 
                                                                    min="0" 
                                                                    max="45" 
                                                                    value={cropBottom} 
                                                                    onChange={(e) => setCropBottom(parseInt(e.target.value))}
                                                                    className="range-slider-sub"
                                                                />
                                                            </div>
                                                            <div className="slider-item">
                                                                <div className="slider-label" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', fontWeight: '750', color: '#475569', marginBottom: '2px' }}>
                                                                    <span>Crop Left</span>
                                                                    <span>{cropLeft}%</span>
                                                                </div>
                                                                <input 
                                                                    type="range" 
                                                                    min="0" 
                                                                    max="45" 
                                                                    value={cropLeft} 
                                                                    onChange={(e) => setCropLeft(parseInt(e.target.value))}
                                                                    className="range-slider-sub"
                                                                />
                                                            </div>
                                                            <div className="slider-item">
                                                                <div className="slider-label" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', fontWeight: '750', color: '#475569', marginBottom: '2px' }}>
                                                                    <span>Crop Right</span>
                                                                    <span>{cropRight}%</span>
                                                                </div>
                                                                <input 
                                                                    type="range" 
                                                                    min="0" 
                                                                    max="45" 
                                                                    value={cropRight} 
                                                                    onChange={(e) => setCropRight(parseInt(e.target.value))}
                                                                    className="range-slider-sub"
                                                                />
                                                            </div>
                                                        </div>
                                                    </div>
                                                </motion.div>
                                            )}
                                        </AnimatePresence>
                                    </div>

                                    {/* 3. Accordion Section: Manual Tuning */}
                                    <div className="accordion-section" style={{ borderBottom: '1px solid #e2e8f0', marginBottom: '0.5rem' }}>
                                        <div 
                                            className="accordion-header" 
                                            onClick={() => setTuningExpanded(!tuningExpanded)}
                                            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.85rem 0.5rem', cursor: 'pointer', userSelect: 'none' }}
                                        >
                                            <span style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.72rem', fontWeight: '850', color: '#1e293b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                                                <SlidersHorizontal size={13} style={{ color: '#10b981' }} /> Manual Tuning
                                            </span>
                                            {tuningExpanded ? <ChevronUp size={14} color="#64748b" /> : <ChevronDown size={14} color="#64748b" />}
                                        </div>
                                        <AnimatePresence initial={false}>
                                            {tuningExpanded && (
                                                <motion.div
                                                    initial={{ height: 0, opacity: 0 }}
                                                    animate={{ height: 'auto', opacity: 1 }}
                                                    exit={{ height: 0, opacity: 0 }}
                                                    transition={{ duration: 0.2 }}
                                                    style={{ overflow: 'hidden' }}
                                                >
                                                    <div className="accordion-content" style={{ padding: '0.5rem 0.5rem 1rem 0.5rem' }}>
                                                        <div className="tuning-sliders-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                                                            <div className="slider-item">
                                                                <div className="slider-label" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', fontWeight: '750', color: '#475569', marginBottom: '2px' }}>
                                                                    <span>Brightness</span>
                                                                    <span>{brightness}%</span>
                                                                </div>
                                                                <input 
                                                                    type="range" 
                                                                    min="60" 
                                                                    max="140" 
                                                                    value={brightness} 
                                                                    onChange={(e) => setBrightness(parseInt(e.target.value))}
                                                                    className="range-slider-sub"
                                                                />
                                                            </div>

                                                            <div className="slider-item">
                                                                <div className="slider-label" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', fontWeight: '750', color: '#475569', marginBottom: '2px' }}>
                                                                    <span>Contrast</span>
                                                                    <span>{contrast}%</span>
                                                                </div>
                                                                <input 
                                                                    type="range" 
                                                                    min="60" 
                                                                    max="140" 
                                                                    value={contrast} 
                                                                    onChange={(e) => setContrast(parseInt(e.target.value))}
                                                                    className="range-slider-sub"
                                                                />
                                                            </div>
                                                        </div>
                                                    </div>
                                                </motion.div>
                                            )}
                                        </AnimatePresence>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Scanned Deck Gallery */}
                    {scannedPages.length > 0 && !rawImage && !isCameraActive && (
                        <div style={{ marginTop: '1.5rem' }}>
                            <div className="split-grid-toolbar">
                                <div className="toolbar-details">
                                    <h3>Scanned Page Deck</h3>
                                    <p>{scannedPages.length} active sheets in current session deck.</p>
                                </div>
                                <button onClick={startCamera} className="btn-toolbar-primary" style={{ background: '#f43f5e', color: 'white', border: 'none', padding: '0.45rem 0.85rem', fontWeight: '800', fontSize: '0.72rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}><Plus size={14} /> Scan Next</button>
                            </div>

                            <div className="split-workspace">
                                <div className="split-grid">
                                    {scannedPages.map((page, index) => (
                                        <div key={page.id} className="pdf-page-card scan-deck-card">
                                            <div className="card-header">
                                                <div className="page-badge">{String(index + 1).padStart(2, '0')}</div>
                                                <button 
                                                    onClick={() => handleRemovePage(page.id)}
                                                    className="btn-card-remove"
                                                    title="Remove page"
                                                >
                                                    <Trash2 size={12} />
                                                </button>
                                            </div>

                                            <div className="thumbnail-container" onClick={() => setFullscreenPage(page)} style={{ cursor: 'pointer' }} title="Click to view fullscreen">
                                                <img 
                                                    src={page.preview} 
                                                    alt={`Page ${index + 1}`} 
                                                    className="page-thumbnail-img" 
                                                />
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                {/* Compile Sidebar Column */}
                {scannedPages.length > 0 && !rawImage && !isCameraActive && (
                    <aside className="merge-sidebar">
                        <div className="status-card">
                            <h4>Export Options</h4>
                            <p style={{ fontSize: '0.75rem', color: '#64748b', marginBottom: '1.25rem', lineHeight: '1.4' }}>
                                Combine all notebook sheets scanned into a single document download.
                            </p>

                            <div className="control-group" style={{ marginBottom: '1.25rem' }}>
                                <label className="control-label-header">Output Filename</label>
                                <div style={{ display: 'flex', alignItems: 'center' }}>
                                    <input 
                                        type="text" 
                                        className="soft-input-studio"
                                        value={outputName}
                                        onChange={(e) => setOutputName(e.target.value)}
                                        placeholder="Enter name..."
                                        style={{ borderRadius: '8px', padding: '0.55rem 0.75rem', fontWeight: 'bold' }}
                                    />
                                    <span style={{ marginLeft: '0.5rem', fontSize: '0.75rem', fontWeight: 'bold', color: '#64748b' }}>.pdf/.zip</span>
                                </div>
                            </div>

                            <div className="split-actions-container">
                                <button 
                                    className="btn-split-primary"
                                    onClick={handleCompilePdf}
                                    disabled={processing}
                                    style={{ background: '#f43f5e', border: 'none', color: 'white', borderRadius: '8px' }}
                                >
                                    {processing ? (
                                        <RefreshCw className="spin" size={16} />
                                    ) : (
                                        <><Download size={16} /> Compile Scans to PDF</>
                                    )}
                                </button>

                                <button 
                                    className="btn-split-secondary"
                                    onClick={handleCompileZip}
                                    disabled={processing}
                                    style={{ borderRadius: '8px' }}
                                >
                                    {processing ? (
                                        <RefreshCw className="spin" size={16} />
                                    ) : (
                                        <><FileText size={16} /> Export Pages (ZIP)</>
                                    )}
                                </button>
                            </div>
                        </div>
                    </aside>
                )}
            </div>

            {cameraError && (
                <div className="alert-box error" style={{ maxWidth: '600px', margin: '2rem auto 0 auto', borderRadius: 0 }}>
                    <AlertCircle size={18} />
                    <span>{cameraError}</span>
                </div>
            )}

            {error && createPortal(
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="error-toast">
                    <AlertCircle color="#ef4444" size={20} />
                    <span>{error}</span>
                    <button onClick={() => setError(null)} className="toast-close-btn"><X size={18} /></button>
                </motion.div>,
                document.body
            )}

            {success && createPortal(
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="success-toast">
                    <Check color="white" size={20} />
                    <span>{success}</span>
                </motion.div>,
                document.body
            )}

            {createPortal(
                <AnimatePresence>
                    {fullscreenPage && (
                        <div
                            className="fullscreen-preview-overlay"
                            onClick={() => setFullscreenPage(null)}
                        >
                            {scannedPages.findIndex(p => p.id === fullscreenPage.id) > 0 && (
                                <button 
                                    className="fullscreen-nav-btn prev"
                                    onClick={(e) => { e.stopPropagation(); showPrevFullscreenPage(); }}
                                    title="Previous Page"
                                >
                                    <ChevronLeft size={28} />
                                </button>
                            )}

                            {scannedPages.findIndex(p => p.id === fullscreenPage.id) < scannedPages.length - 1 && (
                                <button 
                                    className="fullscreen-nav-btn next"
                                    onClick={(e) => { e.stopPropagation(); showNextFullscreenPage(); }}
                                    title="Next Page"
                                >
                                    <ChevronLeft size={28} style={{ transform: 'rotate(180deg)' }} />
                                </button>
                            )}

                            <div 
                                className="fullscreen-content" 
                                onClick={(e) => e.stopPropagation()}
                            >
                                <div className="fullscreen-header">
                                    <h3>Page {scannedPages.findIndex(p => p.id === fullscreenPage.id) + 1} Preview</h3>
                                    <div className="fullscreen-actions">
                                        <button 
                                            className="btn-fullscreen-download"
                                            onClick={() => {
                                                const link = document.createElement('a');
                                                link.href = fullscreenPage.preview;
                                                link.download = `scanned_page_${scannedPages.findIndex(p => p.id === fullscreenPage.id) + 1}.jpg`;
                                                document.body.appendChild(link);
                                                link.click();
                                                document.body.removeChild(link);
                                            }}
                                        >
                                            <Download size={14} /> Save Page
                                        </button>
                                        <button 
                                            className="btn-fullscreen-close"
                                            onClick={() => setFullscreenPage(null)}
                                            title="Close Preview"
                                        >
                                            <X size={18} />
                                        </button>
                                    </div>
                                </div>

                                <div className="fullscreen-image-wrapper">
                                    <img 
                                        src={fullscreenPage.preview} 
                                        alt="Preview" 
                                    />
                                </div>
                            </div>
                        </div>
                    )}
                </AnimatePresence>,
                document.body
            )}

            <style>{`
                /* Fullscreen Preview Overlay */
                .fullscreen-preview-overlay {
                    position: fixed;
                    top: 0;
                    left: 0;
                    right: 0;
                    bottom: 0;
                    background: rgba(9, 13, 22, 0.95);
                    z-index: 9999;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    backdrop-filter: blur(12px);
                }

                .fullscreen-nav-btn {
                    position: absolute;
                    top: 50%;
                    transform: translateY(-50%);
                    background: rgba(255, 255, 255, 0.08);
                    border: 1px solid rgba(255, 255, 255, 0.1);
                    color: white;
                    width: 56px;
                    height: 56px;
                    border-radius: 50%;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    transition: all 0.2s;
                    z-index: 10010;
                }
                .fullscreen-nav-btn:hover {
                    background: #10b981;
                    border-color: #10b981;
                    transform: translateY(-50%) scale(1.05);
                }
                .fullscreen-nav-btn.prev {
                    left: 2rem;
                }
                .fullscreen-nav-btn.next {
                    right: 2rem;
                }

                .fullscreen-content {
                    width: 90%;
                    max-width: 800px;
                    background: #1e293b;
                    border: 1px solid rgba(255, 255, 255, 0.1);
                    border-radius: 16px;
                    overflow: hidden;
                    box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5);
                    z-index: 10005;
                }

                .fullscreen-header {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    padding: 1rem 1.5rem;
                    background: #0f172a;
                    border-bottom: 1px solid rgba(255, 255, 255, 0.05);
                }
                .fullscreen-header h3 {
                    margin: 0;
                    font-size: 0.95rem;
                    font-weight: 800;
                    color: white;
                }

                .fullscreen-actions {
                    display: flex;
                    align-items: center;
                    gap: 0.75rem;
                }

                .btn-fullscreen-download {
                    background: #10b981;
                    border: none;
                    color: white;
                    font-size: 0.75rem;
                    font-weight: 800;
                    padding: 0.45rem 0.85rem;
                    border-radius: 8px;
                    cursor: pointer;
                    display: flex;
                    align-items: center;
                    gap: 6px;
                    transition: all 0.2s;
                }
                .btn-fullscreen-download:hover {
                    background: #059669;
                }

                .btn-fullscreen-close {
                    background: rgba(255, 255, 255, 0.08);
                    border: 1px solid rgba(255, 255, 255, 0.1);
                    color: #94a3b8;
                    width: 28px;
                    height: 28px;
                    border-radius: 8px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    transition: all 0.2s;
                }
                .btn-fullscreen-close:hover {
                    background: #ef4444;
                    border-color: #ef4444;
                    color: white;
                }

                .fullscreen-image-wrapper {
                    padding: 1.5rem;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    background: #0f172a;
                    max-height: 70vh;
                    overflow: hidden;
                }
                .fullscreen-image-wrapper img {
                    max-width: 100%;
                    max-height: 65vh;
                    object-fit: contain;
                    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.5);
                }

                /* Compact select controls */
                .sidebar-select-wrapper {
                    position: relative;
                    width: 100%;
                    display: inline-block;
                }
                .sidebar-select-control {
                    width: 100%;
                    appearance: none;
                    background: #f8fafc;
                    border: 1px solid #cbd5e1;
                    padding: 0.45rem 1.75rem 0.45rem 0.65rem;
                    font-size: 0.78rem;
                    font-weight: 700;
                    color: #334155;
                    outline: none;
                    cursor: pointer;
                    transition: all 0.15s ease;
                    border-radius: 8px;
                }
                .sidebar-select-control:focus {
                    border-color: #10b981;
                    background: #e6fdf5;
                    box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.15);
                }
                .sidebar-select-arrow {
                    position: absolute;
                    top: 50%;
                    right: 0.65rem;
                    transform: translateY(-50%);
                    font-size: 0.65rem;
                    color: #64748b;
                    pointer-events: none;
                }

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
                    border-radius: 8px;
                    outline: none;
                    color: #1e293b;
                    background: #f8fafc;
                }

                .split-workspace {
                    background: #0f172a;
                    background-image: radial-gradient(#1e293b 2px, transparent 2px);
                    background-size: 24px 24px;
                    padding: 1.5rem;
                    height: 500px;
                    overflow-y: auto;
                    border: 1px solid rgba(255, 255, 255, 0.05);
                    border-radius: 12px;
                    box-sizing: border-box;
                }

                /* Custom Scrollbar Styles for Dark Containers */
                .split-workspace::-webkit-scrollbar {
                    width: 8px;
                }
                .split-workspace::-webkit-scrollbar-track {
                    background: #090d16;
                    border-radius: 12px;
                }
                .split-workspace::-webkit-scrollbar-thumb {
                    background: #334155;
                    border-radius: 12px;
                    border: 2px solid #090d16;
                }
                .split-workspace::-webkit-scrollbar-thumb:hover {
                    background: #f43f5e;
                }

                .split-grid-toolbar {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    background: white;
                    border: 1px solid rgba(0,0,0,0.06);
                    border-radius: 12px;
                    padding: 0.8rem 1.25rem;
                    margin-bottom: 1rem;
                    box-shadow: 0 4px 12px rgba(0,0,0,0.02);
                }
                .toolbar-details h3 { font-size: 0.85rem; font-weight: 900; margin: 0 0 0.15rem 0; color: #1e293b; }
                .toolbar-details p { font-size: 0.72rem; color: #64748b; margin: 0; }

                .split-grid {
                    display: grid;
                    grid-template-columns: repeat(auto-fill, minmax(130px, 1fr));
                    gap: 1.25rem;
                }

                .pdf-page-card {
                    background: white;
                    border: 1px solid rgba(0, 0, 0, 0.08);
                    border-radius: 12px;
                    display: flex;
                    flex-direction: column;
                    position: relative;
                    transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
                    box-shadow: 0 4px 12px rgba(0,0,0,0.03);
                    overflow: hidden;
                }
                .pdf-page-card:hover {
                    transform: translateY(-4px);
                    box-shadow: 0 12px 30px rgba(0, 0, 0, 0.2);
                    border-color: #cbd5e1;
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
                    font-size: 0.65rem;
                    font-weight: 700;
                    padding: 2px 6px;
                    border-radius: 4px;
                }
                
                .btn-card-remove {
                    background: rgba(15, 23, 42, 0.65);
                    backdrop-filter: blur(4px);
                    border: 1.5px solid white;
                    width: 20px;
                    height: 20px;
                    border-radius: 4px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    color: white;
                    cursor: pointer;
                    transition: all 0.2s;
                }
                .btn-card-remove:hover {
                    background: #ef4444;
                    border-color: #ef4444;
                }

                .thumbnail-container {
                    flex: 1;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    background: #f1f5f9;
                    padding: 0.5rem;
                    aspect-ratio: 1 / 1.4;
                }
                .page-thumbnail-img {
                    max-width: 100%;
                    max-height: 110px;
                    box-shadow: 0 4px 10px rgba(0,0,0,0.06);
                    display: block;
                    object-fit: contain;
                }

                /* Layout Grid */
                .merge-layout-grid {
                    display: grid;
                    grid-template-columns: 1fr;
                    gap: 2rem;
                }

                /* Scanner Launch Buttons options */
                .scanner-dropzone-options {
                    display: grid;
                    grid-template-columns: repeat(2, 1fr);
                    gap: 2rem;
                }
                .dropzone-box {
                    background: white;
                    border: 2px dashed #cbd5e1;
                    border-radius: 16px;
                    padding: 1.5rem 1.5rem;
                    text-align: center;
                    cursor: pointer;
                    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                }
                .dropzone-box:hover {
                    transform: scale(0.995);
                    box-shadow: 0 10px 20px rgba(0,0,0,0.03);
                }
                .dropzone-box.camera-box:hover { border-color: #f43f5e; }
                .dropzone-box.upload-box:hover { border-color: #10b981; }

                .icon-badge {
                    width: 50px;
                    height: 50px;
                    border-radius: 12px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    margin-bottom: 0.75rem;
                }
                .icon-badge.camera { background: #ffe4e6; color: #f43f5e; }
                .icon-badge.upload { background: #ecfdf5; color: #10b981; }

                .dropzone-box h3 { font-size: 0.95rem; font-weight: 850; color: #1e293b; margin-bottom: 0.35rem; }
                .dropzone-box p { font-size: 0.75rem; color: #64748b; margin: 0; }

                /* Video Camera Viewport styling */
                .camera-viewport-card {
                    background: #0f172a;
                    border-radius: 16px;
                    overflow: hidden;
                    position: relative;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    border: 1px solid rgba(255,255,255,0.05);
                }
                .camera-overlay-details {
                    position: absolute;
                    top: 1rem;
                    background: rgba(15,23,42,0.75);
                    backdrop-filter: blur(4px);
                    color: white;
                    padding: 0.4rem 1rem;
                    border-radius: 8px;
                    font-size: 0.72rem;
                    font-weight: 700;
                    border: 1px solid rgba(255,255,255,0.1);
                    z-index: 10;
                }
                .video-viewport {
                    width: 100%;
                    max-height: 420px;
                    background: black;
                    object-fit: cover;
                    display: block;
                }
                .camera-controls-bar {
                    width: 100%;
                    background: rgba(15, 23, 42, 0.95);
                    padding: 1.25rem;
                    display: flex;
                    justify-content: center;
                    gap: 1rem;
                    border-top: 1px solid rgba(255,255,255,0.1);
                }
                .btn-camera-snap {
                    border: none;
                    background: #f43f5e;
                    color: white;
                    padding: 0.65rem 1.5rem;
                    font-weight: 800;
                    font-size: 0.8rem;
                    border-radius: 8px;
                    cursor: pointer;
                    display: flex;
                    align-items: center;
                    gap: 6px;
                    transition: all 0.2s;
                }
                .btn-camera-snap:hover {
                    background: #e11d48;
                    box-shadow: 0 4px 12px rgba(244, 63, 94, 0.25);
                }
                .btn-camera-cancel {
                    background: none;
                    border: 1.5px solid rgba(255,255,255,0.3);
                    color: white;
                    padding: 0.65rem 1.5rem;
                    font-weight: 700;
                    font-size: 0.8rem;
                    border-radius: 8px;
                    cursor: pointer;
                    transition: all 0.2s;
                }
                .btn-camera-cancel:hover { background: rgba(255,255,255,0.05); }

                /* Filter snap Workspace Editor */
                .snap-filter-editor-container {
                    background: white;
                    border: 1px solid #e2e8f0;
                    box-shadow: 0 4px 12px rgba(0,0,0,0.02);
                }
                .split-grid-toolbar.scan-toolbar {
                    border-bottom: 1px solid #f1f5f9;
                    border-top: none;
                    border-left: none;
                    border-right: none;
                    margin-bottom: 0;
                }
                 .btn-save-scanned-page {
                    background: #10b981;
                    color: white;
                    border: none;
                    padding: 0.45rem 1rem;
                    font-size: 0.75rem;
                    font-weight: 800;
                    cursor: pointer;
                    border-radius: 8px;
                    display: flex;
                    align-items: center;
                    gap: 4px;
                    transition: all 0.2s;
                }
                .btn-save-scanned-page:hover {
                    background: #059669;
                    box-shadow: 0 4px 12px rgba(16, 185, 129, 0.2);
                }

                .filter-preview-workspace {
                    display: grid;
                    grid-template-columns: 1fr 280px;
                    background: #f8fafc;
                    border-bottom-left-radius: 12px;
                    border-bottom-right-radius: 12px;
                    overflow: hidden;
                }
                .image-preview-box {
                    padding: 2.5rem;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    background: #0f172a;
                    background-image: radial-gradient(#1e293b 2px, transparent 2px);
                    background-size: 24px 24px;
                }
                .processed-preview-img {
                    max-width: 100%;
                    max-height: 400px;
                    box-shadow: 0 20px 40px rgba(0,0,0,0.4);
                    border: 1px solid rgba(255,255,255,0.1);
                }

                .filter-settings-sidebar {
                    padding: 1.5rem;
                    background: white;
                    border-left: 1px solid #e2e8f0;
                }
                .filter-pickers-list {
                    display: flex;
                    flex-direction: column;
                    gap: 0.45rem;
                }
                .filter-btn-opt {
                    width: 100%;
                    text-align: left;
                    background: #f8fafc;
                    border: 1px solid #cbd5e1;
                    padding: 0.5rem 0.75rem;
                    font-size: 0.75rem;
                    font-weight: 700;
                    color: #475569;
                    cursor: pointer;
                    border-radius: 8px;
                    transition: all 0.2s;
                }
                .filter-btn-opt:hover {
                    border-color: #10b981;
                    color: #10b981;
                }
                .filter-btn-opt.active {
                    background: #e6fdf5;
                    border-color: #10b981;
                    color: #10b981;
                    box-shadow: 0 2px 4px rgba(16, 185, 129, 0.05);
                }

                .slider-item { display: flex; flex-direction: column; gap: 0.25rem; }
                .slider-label { display: flex; justify-content: space-between; font-size: 0.7rem; font-weight: 750; color: #475569; }
                .range-slider-sub {
                    width: 100%;
                    height: 5px;
                    background: #e2e8f0;
                    border-radius: 4px;
                    outline: none;
                    cursor: pointer;
                    accent-color: #10b981;
                }

                /* Sidebar Settings */
                .status-card {
                    background: white;
                    border-radius: 16px;
                    padding: 1.25rem 1.5rem;
                    box-shadow: 0 4px 12px rgba(0,0,0,0.03);
                    border: 1px solid #e2e8f0;
                    border-left: 4px solid #f43f5e;
                    position: sticky;
                    top: 1rem;
                }
                .status-card h4 { font-size: 0.95rem; font-weight: 900; margin: 0 0 1.25rem 0; color: #1e293b; }

                .btn-split-primary, .btn-split-secondary {
                    width: 100%;
                    border: none;
                    padding: 0.7rem;
                    font-weight: 800;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 8px;
                    cursor: pointer;
                    transition: all 0.2s ease;
                    font-size: 0.8rem;
                    border-radius: 8px;
                }
                .btn-split-primary {
                    background: #1c1c1eff;
                    color: white;
                }
                .btn-split-primary:hover:not(:disabled) {
                    background: #f43f5e;
                    box-shadow: 0 4px 12px rgba(244, 63, 94, 0.25);
                }
                .btn-split-secondary {
                    background: #ffe4e6;
                    border: 1px solid #ffe4e6;
                    color: #e11d48;
                }
                .btn-split-secondary:hover:not(:disabled) {
                    background: #ffe4e6;
                    border-color: #f43f5e;
                }

                .btn-split-primary:disabled, .btn-split-secondary:disabled {
                    opacity: 0.4;
                    cursor: not-allowed;
                    background: #cbd5e1 !important;
                    border-color: #cbd5e1 !important;
                    color: #64748b !important;
                }

                .accordion-header {
                    transition: all 0.2s ease;
                }
                .accordion-header:hover {
                    background: #f8fafc;
                    border-radius: 6px;
                }

                .spin { animation: spin 1s linear infinite; }
                @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
                
                .alert-box { display: flex; align-items: center; gap: 8px; font-size: 0.8rem; font-weight: 700; padding: 0.75rem 1rem; border-radius: 12px; }
                .alert-box.error { background: #fee2e2; color: #ef4444; border: 1px solid #fca5a5; border-left: 4px solid #ef4444; }

                @media (min-width: 769px) {
                    .merge-layout-grid.has-files {
                        grid-template-columns: 1fr 310px;
                    }
                }

                @media (max-width: 768px) {
                    .compact-header-row {
                        padding: 0.6rem 1rem !important;
                    }
                    .scanner-dropzone-options {
                        grid-template-columns: 1fr;
                        gap: 1rem;
                    }
                    .filter-preview-workspace {
                        grid-template-columns: 1fr;
                    }
                    .filter-settings-sidebar {
                        border-left: none;
                        border-top: 1px solid #e2e8f0;
                    }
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
                    .split-workspace {
                        padding: 1rem;
                    }
                    .split-grid {
                        grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
                        gap: 0.75rem;
                    }
                }
            `}</style>
        </main>
    );
};

export default Scanner;
