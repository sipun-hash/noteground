import SEO from '../../components/SEO';
import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
    ChevronLeft, Upload, FileImage, Download,
    RefreshCw, AlertCircle, Plus, Check, X,
    SlidersHorizontal, Trash2, ArrowRight, Sparkles, Scale, Info
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const dataURLtoBlob = (dataUrl) => {
    try {
        const arr = dataUrl.split(',');
        const mime = arr[0].match(/:(.*?);/)[1];
        const bstr = atob(arr[1]);
        let n = bstr.length;
        const u8arr = new Uint8Array(n);
        while (n--) {
            u8arr[n] = bstr.charCodeAt(n);
        }
        return new Blob([u8arr], { type: mime });
    } catch (e) {
        console.error("dataURLtoBlob conversion failed:", e);
        throw e;
    }
};

const CustomSelect = ({ value, onChange, options, style, className }) => {
    const [isOpen, setIsOpen] = useState(false);
    const wrapperRef = useRef(null);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const selectedOption = options.find(opt => opt.value === value) || options[0];

    return (
        <div className={`custom-select-wrapper ${className || ''}`} ref={wrapperRef} style={style}>
            <div 
                className={`custom-select-trigger ${isOpen ? 'open' : ''}`} 
                onClick={() => setIsOpen(!isOpen)}
            >
                {selectedOption ? selectedOption.label : ''}
            </div>
            <span className="sidebar-select-arrow" style={{ pointerEvents: 'none' }}>▾</span>
            
            <AnimatePresence>
                {isOpen && (
                    <motion.div 
                        initial={{ opacity: 0, y: -5 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -5 }}
                        transition={{ duration: 0.15 }}
                        className="custom-select-dropdown"
                    >
                        {options.map(opt => (
                            <div
                                key={opt.value}
                                className={`custom-select-option ${opt.value === value ? 'selected' : ''}`}
                                onClick={() => {
                                    onChange({ target: { value: opt.value } });
                                    setIsOpen(false);
                                }}
                            >
                                {opt.label}
                            </div>
                        ))}
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

const ImgCompressor = () => {
    const navigate = useNavigate();
    const [file, setFile] = useState(null);
    const [originalUrl, setOriginalUrl] = useState('');
    const [originalSize, setOriginalSize] = useState(0); // in bytes
    const [originalWidth, setOriginalWidth] = useState(0);
    const [originalHeight, setOriginalHeight] = useState(0);

    // Compression controls
    const [targetSize, setTargetSize] = useState(150); // e.g. 150
    const [sizeUnit, setSizeUnit] = useState('KB'); // 'KB' or 'MB'
    const [format, setFormat] = useState('image/jpeg'); // image/jpeg, image/webp, image/png
    const [mode, setMode] = useState('target'); // 'target' (auto size constraint) or 'manual' (quality slider)
    const [manualQuality, setManualQuality] = useState(80); // 10 to 100
    const [manualScale, setManualScale] = useState(100); // 10 to 100

    // Output/Optimized stats
    const [optimizedUrl, setOptimizedUrl] = useState('');
    const [optimizedSize, setOptimizedSize] = useState(0); // in bytes
    const [optimizedWidth, setOptimizedWidth] = useState(0);
    const [optimizedHeight, setOptimizedHeight] = useState(0);
    const [optimizedQuality, setOptimizedQuality] = useState(0.8);
    const [optimizedScale, setOptimizedScale] = useState(1.0);

    const [outputName, setOutputName] = useState('optimized_image');
    const [processing, setProcessing] = useState(false);
    const [success, setSuccess] = useState(null);
    const [error, setError] = useState(null);

    const fileInputRef = useRef(null);

    // Clean up urls on unmount
    const urlRef = useRef({ originalUrl: '', optimizedUrl: '' });
    useEffect(() => {
        urlRef.current = { originalUrl, optimizedUrl };
    }, [originalUrl, optimizedUrl]);

    useEffect(() => {
        return () => {
            if (urlRef.current.originalUrl) URL.revokeObjectURL(urlRef.current.originalUrl);
            if (urlRef.current.optimizedUrl) URL.revokeObjectURL(urlRef.current.optimizedUrl);
        };
    }, []);

    const handleFileSelect = (e) => {
        const selectedFile = e.target.files[0];
        if (!selectedFile || !selectedFile.type.startsWith('image/')) {
            setError("Please upload a valid image file.");
            return;
        }

        setError(null);
        setSuccess(null);

        const url = URL.createObjectURL(selectedFile);
        setOriginalUrl(prev => {
            if (prev) URL.revokeObjectURL(prev);
            return url;
        });
        setOptimizedUrl(prev => {
            if (prev) URL.revokeObjectURL(prev);
            return '';
        });
        setOptimizedSize(0);

        setFile(selectedFile);
        setOriginalSize(selectedFile.size);

        // Strip out the extension to initialize custom output name
        const rawName = (selectedFile.name.substring(0, selectedFile.name.lastIndexOf('.')) || 'optimized_image').replace(/[^a-zA-Z0-9_-]/g, '_');
        setOutputName(`${rawName}_optimized`);

        const img = new Image();
        img.onload = () => {
            setOriginalWidth(img.width);
            setOriginalHeight(img.height);
            // Default target size calculation: 50% of original, or max 300KB
            const sizeInKb = Math.round(selectedFile.size / 1024);
            let newTargetSize;
            if (sizeInKb > 300) {
                newTargetSize = Math.min(300, Math.round(sizeInKb / 2));
            } else {
                newTargetSize = Math.max(50, Math.round(sizeInKb * 0.7));
            }
            setTargetSize(newTargetSize);
            triggerCompression(img, selectedFile.size, img.width, img.height, selectedFile.type, 'target', format, newTargetSize, sizeUnit, url);
        };
        img.src = url;
    };

    // Main intelligent compression algorithm
    const triggerCompression = async (
        imgObj = null,
        origSize = originalSize,
        origW = originalWidth,
        origH = originalHeight,
        fileType = file?.type,
        currentMode = mode,
        currentFormat = format,
        currentTargetSize = targetSize,
        currentSizeUnit = sizeUnit,
        currentOriginalUrl = originalUrl
    ) => {
        if (!currentOriginalUrl) return;

        const imageToProcess = imgObj || await new Promise((resolve, reject) => {
            const tempImg = new Image();
            tempImg.onload = () => resolve(tempImg);
            tempImg.onerror = () => reject(new Error("Failed to load image object."));
            tempImg.src = currentOriginalUrl;
        });

        setProcessing(true);
        setError(null);

        try {
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');

            if (currentMode === 'manual') {
                // Manual Compression Strategy
                const scaleFactor = manualScale / 100;
                const newWidth = Math.max(1, Math.round(origW * scaleFactor));
                const newHeight = Math.max(1, Math.round(origH * scaleFactor));

                canvas.width = newWidth;
                canvas.height = newHeight;
                ctx.drawImage(imageToProcess, 0, 0, newWidth, newHeight);

                const q = currentFormat === 'image/png' ? 1 : manualQuality / 100;
                const compressedDataUrl = canvas.toDataURL(currentFormat, q);
                const blob = dataURLtoBlob(compressedDataUrl);

                setOptimizedUrl(prev => {
                    if (prev) URL.revokeObjectURL(prev);
                    return URL.createObjectURL(blob);
                });
                setOptimizedSize(blob.size);
                setOptimizedWidth(newWidth);
                setOptimizedHeight(newHeight);
                setOptimizedQuality(q);
                setOptimizedScale(scaleFactor);
            } else {
                // Intelligent Target Size Constraint Strategy (Iterative approach)
                let targetBytes = currentTargetSize * (currentSizeUnit === 'KB' ? 1024 : 1024 * 1024);

                // If target is larger than original, simply do a lossless or light optimization export
                if (targetBytes >= origSize && currentFormat === fileType) {
                    canvas.width = origW;
                    canvas.height = origH;
                    ctx.drawImage(imageToProcess, 0, 0, origW, origH);
                    const compressedDataUrl = canvas.toDataURL(currentFormat, 0.95);
                    const blob = dataURLtoBlob(compressedDataUrl);

                    setOptimizedUrl(prev => {
                        if (prev) URL.revokeObjectURL(prev);
                        return URL.createObjectURL(blob);
                    });
                    setOptimizedSize(blob.size);
                    setOptimizedWidth(origW);
                    setOptimizedHeight(origH);
                    setOptimizedQuality(0.95);
                    setOptimizedScale(1.0);
                    setProcessing(false);
                    return;
                }

                let bestBlob = null;
                let bestSize = Infinity;
                let finalW = origW;
                let finalH = origH;
                let finalQ = 0.9;
                let finalScale = 1.0;

                // Let's run a multi-pass optimization search to find optimal balance of dimensions and quality
                // Pass 1: Try reducing quality (without scaling dimensions)
                if (currentFormat !== 'image/png') {
                    const qualitySteps = [0.92, 0.85, 0.78, 0.70, 0.62];
                    for (let q of qualitySteps) {
                        canvas.width = origW;
                        canvas.height = origH;
                        ctx.clearRect(0, 0, origW, origH);
                        ctx.drawImage(imageToProcess, 0, 0, origW, origH);

                        const dataUrl = canvas.toDataURL(currentFormat, q);
                        const b = dataURLtoBlob(dataUrl);
                        if (b.size <= targetBytes) {
                            bestBlob = b;
                            finalQ = q;
                            break;
                        }
                        if (b.size < bestSize) {
                            bestBlob = b;
                            bestSize = b.size;
                            finalQ = q;
                        }
                    }
                }

                // Pass 2: If quality optimization wasn't enough, scale down dimension boundary incrementally
                if (!bestBlob || bestBlob.size > targetBytes) {
                    const dimensionScales = [0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3];
                    for (let s of dimensionScales) {
                        const newW = Math.max(1, Math.round(origW * s));
                        const newH = Math.max(1, Math.round(origH * s));
                        canvas.width = newW;
                        canvas.height = newH;
                        ctx.clearRect(0, 0, newW, newH);
                        ctx.drawImage(imageToProcess, 0, 0, newW, newH);

                        // Try standard visual quality of 0.78
                        const q = currentFormat === 'image/png' ? 1 : 0.78;
                        const dataUrl = canvas.toDataURL(currentFormat, q);
                        const b = dataURLtoBlob(dataUrl);

                        if (b.size <= targetBytes) {
                            bestBlob = b;
                            finalW = newW;
                            finalH = newH;
                            finalQ = q;
                            finalScale = s;
                            break;
                        }

                        // Keep track of smallest
                        if (b.size < bestSize || !bestBlob) {
                            bestBlob = b;
                            bestSize = b.size;
                            finalW = newW;
                            finalH = newH;
                            finalQ = q;
                            finalScale = s;
                        }
                    }
                }

                // If still slightly over, try exporting at quality 0.55 at the final scaled boundary
                if (bestBlob && bestBlob.size > targetBytes && currentFormat !== 'image/png') {
                    canvas.width = finalW;
                    canvas.height = finalH;
                    ctx.clearRect(0, 0, finalW, finalH);
                    ctx.drawImage(imageToProcess, 0, 0, finalW, finalH);

                    const dataUrl = canvas.toDataURL(currentFormat, 0.55);
                    const b = dataURLtoBlob(dataUrl);
                    if (b.size < bestBlob.size) {
                        bestBlob = b;
                        finalQ = 0.55;
                    }
                }

                if (!bestBlob) throw new Error("Could not produce any output blob.");

                setOptimizedUrl(prev => {
                    if (prev) URL.revokeObjectURL(prev);
                    return URL.createObjectURL(bestBlob);
                });
                setOptimizedSize(bestBlob.size);
                setOptimizedWidth(finalW);
                setOptimizedHeight(finalH);
                setOptimizedQuality(finalQ);
                setOptimizedScale(finalScale);
            }
        } catch (err) {
            console.error("Compression processing failed:", err);
            setError(`Failed to compress or resize the image. Details: ${err.message}`);
        } finally {
            setProcessing(false);
        }
    };

    const handleDownload = () => {
        if (!optimizedUrl) return;

        const ext = format === 'image/webp' ? 'webp' : format === 'image/png' ? 'png' : 'jpg';
        const finalName = `${outputName.trim() || 'optimized_image'}.${ext}`;

        const link = document.createElement('a');
        link.href = optimizedUrl;
        link.download = finalName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

        setSuccess("Image optimized and downloaded successfully!");
        setTimeout(() => setSuccess(null), 3000);
    };

    const reset = () => {
        setOriginalUrl(prev => { if (prev) URL.revokeObjectURL(prev); return ''; });
        setOptimizedUrl(prev => { if (prev) URL.revokeObjectURL(prev); return ''; });
        setFile(null);
        setOriginalSize(0);
        setOptimizedSize(0);
        setOriginalWidth(0);
        setOriginalHeight(0);
        setOptimizedWidth(0);
        setOptimizedHeight(0);
        setTargetSize(150);
        setSizeUnit('KB');
        setFormat('image/jpeg');
        setMode('target');
        setManualQuality(80);
        setManualScale(100);
        setOutputName('optimized_image');
        setError(null);
        setSuccess(null);
    };

    const formatBytes = (bytes) => {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const dm = 2;
        const sizes = ['Bytes', 'KB', 'MB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
    };

    const compressionPercent = () => {
        if (!originalSize || !optimizedSize) return "0";
        const diff = originalSize - optimizedSize;
        const percent = (diff / originalSize) * 100;
        return percent > 0 ? percent.toFixed(1) : "0";
    };

    return (
        <main className="container pop-in" style={{ paddingBottom: '4rem', paddingTop: '1rem' }}>
            <SEO title="Image Compressor Online – Optimize JPG/PNG Size" description="Image Compressor Online – Optimize JPG/PNG Size quickly and securely right in your browser. No installation required. Free tools by Noteground." />
            {/* Top Navigation */}
            <div className="compact-header-row" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', background: 'white', padding: '0.75rem 1.25rem', border: '1px solid #e2e8f0', borderInlineStart: '4px solid #f43f5e', borderRadius: '0', boxShadow: '0 4px 12px rgba(0,0,0,0.02)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <button onClick={() => navigate('/workspace')} style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#475569', fontWeight: '800', fontSize: '0.75rem', background: '#f1f5f9', border: 'none', padding: '0.45rem 0.85rem', borderRadius: '0', cursor: 'pointer', transition: 'all 0.2s' }} className="btn-back-compact">
                        <ChevronLeft size={14} /> Back
                    </button>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div style={{ background: '#ffe4e6', color: '#f43f5e', padding: '0.35rem', borderRadius: '0', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <FileImage size={16} />
                        </div>
                        <h1 style={{ fontSize: '1.05rem', fontWeight: '900', color: '#1e293b', margin: 0 }}>Image Size Optimizer</h1>
                    </div>
                </div>
                {file && <button onClick={reset} style={{ color: '#ef4444', fontSize: '0.75rem', fontWeight: '800', background: 'none', border: 'none', cursor: 'pointer' }}>Start Over</button>}
            </div>

            <div className={`merge-layout-grid ${file ? 'has-files' : ''}`}>
                <div className="merge-main">
                    {!file && (
                        <div
                            onClick={() => fileInputRef.current.click()}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={(e) => {
                                e.preventDefault();
                                if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                                    handleFileSelect({ target: { files: e.dataTransfer.files } });
                                }
                            }}
                            className="dropzone"
                            style={{ height: '120px' }}
                        >
                            <input type="file" ref={fileInputRef} onChange={handleFileSelect} accept="image/*" style={{ display: 'none' }} />
                            <div className="upload-icon-box">
                                <Plus size={24} />
                            </div>
                            <h3>Upload Image to Optimize</h3>
                            <p>Click to select or drag & drop (PNG, JPEG, WEBP)</p>
                        </div>
                    )}

                    {file && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                            {/* Comparison Panel */}
                            <div className="optimizer-workspace">
                                <div className="split-workspace-panel original-panel">
                                    <div className="panel-hdr">
                                        <span>ORIGINAL IMAGE</span>
                                        <span className="panel-badge original-badge">{formatBytes(originalSize)}</span>
                                    </div>
                                    <div className="img-holder">
                                        <img src={originalUrl} alt="Original input" />
                                    </div>
                                    <div className="panel-details">
                                        <div className="detail-row"><span>Dimensions</span><span>{originalWidth} x {originalHeight} px</span></div>
                                        <div className="detail-row"><span>Type</span><span>{file.type.split('/')[1].toUpperCase()}</span></div>
                                    </div>
                                </div>

                                <div className="split-workspace-panel optimized-panel">
                                    <div className="panel-hdr">
                                        <span>OPTIMIZED LIVE PREVIEW</span>
                                        <span className="panel-badge optimized-badge" style={{ background: '#ecfdf5', color: '#10b981' }}>{formatBytes(optimizedSize)}</span>
                                    </div>
                                    <div className="img-holder">
                                        {processing ? (
                                            <div className="loader-box">
                                                <RefreshCw className="spin text-rose" size={24} />
                                                <span style={{ fontSize: '0.75rem', fontWeight: 'bold', color: '#64748b' }}>Optimizing...</span>
                                            </div>
                                        ) : (
                                            <img src={optimizedUrl || originalUrl} alt="Optimized preview" />
                                        )}
                                    </div>
                                    <div className="panel-details">
                                        <div className="detail-row"><span>New Dimensions</span><span>{optimizedWidth} x {optimizedHeight} px</span></div>
                                        <div className="detail-row">
                                            <span>Size Saved</span>
                                            <span style={{ color: '#10b981', fontWeight: '900' }}>
                                                {compressionPercent() > 0 ? `-${compressionPercent()}%` : '0%'}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Optimization Mode Indicator banner */}
                            {optimizedSize > 0 && (
                                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', padding: '0.85rem 1.25rem', borderLeft: '4px solid #3b82f6', display: 'flex', alignItems: 'center', gap: '10px' }}>
                                    <Info size={16} color="#3b82f6" />
                                    <span style={{ fontSize: '0.75rem', color: '#475569', fontWeight: 'bold' }}>
                                        {mode === 'target'
                                            ? `Auto-Optimizer dynamically adjusted dimensions (Scale: ${Math.round(optimizedScale * 100)}%) and visual coding parameters to safely fit under ${targetSize} ${sizeUnit}.`
                                            : `Manual Mode active. Output is locked at a scale factor of ${manualScale}% and visual compression quality of ${manualQuality}%.`}
                                    </span>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {file && (
                    <aside className="merge-sidebar">
                        <div className="status-card">
                            <h4>Optimization Console</h4>

                            <div className="control-group" style={{ marginBottom: '1.25rem' }}>
                                <label className="control-label-header">Optimization Mode</label>
                                <CustomSelect
                                    value={mode}
                                    onChange={(e) => {
                                        const newMode = e.target.value;
                                        setMode(newMode);
                                        setTimeout(() => triggerCompression(null, originalSize, originalWidth, originalHeight, file?.type, newMode, format, targetSize, sizeUnit, originalUrl), 50);
                                    }}
                                    options={[
                                        { value: 'target', label: 'Target Size' },
                                        { value: 'manual', label: 'Manual Tuning' }
                                    ]}
                                />
                            </div>

                            {mode === 'target' ? (
                                <div className="control-group" style={{ marginBottom: '1.25rem' }}>
                                    <label className="control-label-header">Specify Target Size</label>
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                                        <input
                                            type="number"
                                            className="soft-input-studio"
                                            value={targetSize}
                                            onChange={(e) => {
                                                const val = Math.max(1, parseInt(e.target.value, 10) || 1);
                                                setTargetSize(val);
                                            }}
                                            style={{ borderRadius: '0', padding: '0.55rem 0.75rem', fontWeight: 'bold' }}
                                        />
                                        <CustomSelect
                                            value={sizeUnit}
                                            onChange={(e) => setSizeUnit(e.target.value)}
                                            options={[
                                                { value: 'KB', label: 'KB' },
                                                { value: 'MB', label: 'MB' }
                                            ]}
                                        />
                                    </div>
                                </div>
                            ) : (
                                <>
                                    {format !== 'image/png' && (
                                        <div className="control-group" style={{ marginBottom: '1.25rem' }}>
                                            <div className="slider-item">
                                                <div className="slider-label"><span>Visual Quality</span><span>{manualQuality}%</span></div>
                                                <input
                                                    type="range"
                                                    min="10"
                                                    max="100"
                                                    value={manualQuality}
                                                    onChange={(e) => setManualQuality(parseInt(e.target.value))}
                                                    onMouseUp={() => triggerCompression()}
                                                    onTouchEnd={() => triggerCompression()}
                                                    className="range-slider-sub"
                                                />
                                            </div>
                                        </div>
                                    )}

                                    <div className="control-group" style={{ marginBottom: '1.25rem' }}>
                                        <div className="slider-item">
                                            <div className="slider-label"><span>Dimension Scale</span><span>{manualScale}%</span></div>
                                            <input
                                                type="range"
                                                min="10"
                                                max="100"
                                                value={manualScale}
                                                onChange={(e) => setManualScale(parseInt(e.target.value))}
                                                onMouseUp={() => triggerCompression()}
                                                onTouchEnd={() => triggerCompression()}
                                                className="range-slider-sub"
                                            />
                                        </div>
                                    </div>
                                </>
                            )}

                            <div className="control-group" style={{ marginBottom: '1.25rem' }}>
                                <label className="control-label-header">Export Format</label>
                                <CustomSelect
                                    value={format}
                                    onChange={(e) => {
                                        const newFormat = e.target.value;
                                        setFormat(newFormat);
                                        setTimeout(() => triggerCompression(null, originalSize, originalWidth, originalHeight, file?.type, mode, newFormat, targetSize, sizeUnit, originalUrl), 50);
                                    }}
                                    options={[
                                        { value: 'image/jpeg', label: 'JPG' },
                                        { value: 'image/webp', label: 'WEBP' },
                                        { value: 'image/png', label: 'PNG (Lossless)' }
                                    ]}
                                />
                            </div>

                            <div className="control-group" style={{ marginBottom: '1.25rem' }}>
                                <label className="control-label-header">Output Filename</label>
                                <div style={{ display: 'flex', alignItems: 'center' }}>
                                    <input
                                        type="text"
                                        className="soft-input-studio"
                                        value={outputName}
                                        onChange={(e) => setOutputName(e.target.value)}
                                        placeholder="Enter name..."
                                        style={{ borderRadius: '0', padding: '0.55rem 0.75rem', fontWeight: 'bold' }}
                                    />
                                    <span style={{ marginLeft: '0.5rem', fontSize: '0.75rem', fontWeight: 'bold', color: '#64748b' }}>
                                        .{format === 'image/webp' ? 'webp' : format === 'image/png' ? 'png' : 'jpg'}
                                    </span>
                                </div>
                            </div>

                            {mode === 'target' && (
                                <button
                                    className="btn-split-primary"
                                    onClick={() => triggerCompression()}
                                    disabled={processing}
                                    style={{ background: '#1e293b', border: 'none', color: 'white', borderRadius: '0', marginBottom: '0.65rem' }}
                                >
                                    <RefreshCw className={processing ? "spin" : ""} size={14} /> Calculate & Fit Size
                                </button>
                            )}

                            <div className="split-actions-container" style={{ marginTop: '0.5rem' }}>
                                <button
                                    className="btn-split-primary"
                                    onClick={handleDownload}
                                    disabled={processing || !optimizedUrl}
                                    style={{ background: '#f43f5e', border: 'none', color: 'white', borderRadius: '0' }}
                                >
                                    <Download size={16} /> Download Optimized
                                </button>
                            </div>
                        </div>
                    </aside>
                )}
            </div>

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

            <style>{`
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
                    border-radius: 0;
                    outline: none;
                    color: #1e293b;
                    background: #f8fafc;
                }

                .dropzone {
                    border: 2px dashed #f88181ff;
                    border-radius: 0;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    background: white;
                    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
                }
                .dropzone:hover {
                    border-color: #f43f5e;
                    background: rgba(244, 63, 94, 0.02);
                }
                .upload-icon-box {
                    width: 40px;
                    height: 40px;
                    background: #fee2e2;
                    color: #f43f5e;
                    border-radius: 0;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    margin-bottom: 0.5rem;
                }
                .dropzone h3 { font-size: 0.95rem; font-weight: 800; margin: 0 0 0.15rem 0; color: #1e293b; }
                .dropzone p { font-size: 0.75rem; color: #64748b; margin: 0; }

                /* Optimizer dual panel workspace */
                .optimizer-workspace {
                    display: grid;
                    grid-template-columns: repeat(2, 1fr);
                    gap: 1.25rem;
                }
                .split-workspace-panel {
                    background: white;
                    border: 1px solid #e2e8f0;
                    display: flex;
                    flex-direction: column;
                    border-radius: 0;
                    overflow: hidden;
                    box-shadow: 0 4px 12px rgba(0,0,0,0.02);
                }
                .panel-hdr {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    background: #f8fafc;
                    padding: 0.65rem 1rem;
                    border-bottom: 1px solid #e2e8f0;
                    font-size: 0.72rem;
                    font-weight: 800;
                    color: #475569;
                }
                .panel-badge {
                    font-family: monospace;
                    font-size: 0.7rem;
                    font-weight: bold;
                    background: #e2e8f0;
                    color: #475569;
                    padding: 2px 8px;
                    border-radius: 0;
                }
                .img-holder {
                    background: #0f172a;
                    background-image: radial-gradient(#1e293b 1.5px, transparent 1.5px);
                    background-size: 16px 16px;
                    height: 280px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    overflow: hidden;
                    padding: 1.5rem;
                }
                .img-holder img {
                    max-width: 100%;
                    max-height: 100%;
                    object-fit: contain;
                    box-shadow: 0 10px 30px rgba(0,0,0,0.3);
                }

                .loader-box {
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    gap: 8px;
                }

                .panel-details {
                    padding: 0.85rem 1rem;
                    background: white;
                    border-top: 1px solid #e2e8f0;
                    display: flex;
                    flex-direction: column;
                    gap: 0.45rem;
                }
                .detail-row {
                    display: flex;
                    justify-content: space-between;
                    font-size: 0.75rem;
                    color: #475569;
                    font-weight: 700;
                }

                /* Sidebar Settings */
                .status-card {
                    background: white;
                    border-radius: 0;
                    padding: 1.25rem 1.5rem;
                    box-shadow: 0 4px 12px rgba(0,0,0,0.03);
                    border: 1px solid #e2e8f0;
                    border-left: 4px solid #f43f5e;
                    position: sticky;
                    top: 1rem;
                }
                .status-card h4 { font-size: 0.95rem; font-weight: 900; margin: 0 0 1.25rem 0; color: #1e293b; }

                .btn-toggle-option {
                    background: #f8fafc;
                    border: 1px solid #cbd5e1;
                    padding: 0.45rem 0;
                    font-size: 0.75rem;
                    font-weight: 800;
                    color: #475569;
                    cursor: pointer;
                    border-radius: 0;
                    transition: all 0.2s;
                    text-align: center;
                }
                .btn-toggle-option.active {
                    background: #f43f5e;
                    color: white;
                    border-color: #f43f5e;
                    box-shadow: 0 4px 12px rgba(244, 63, 94, 0.2);
                }

                .slider-item { display: flex; flex-direction: column; gap: 0.25rem; }
                .slider-label { display: flex; justify-content: space-between; font-size: 0.7rem; font-weight: 750; color: #475569; }
                .range-slider-sub {
                    width: 100%;
                    height: 5px;
                    background: #e2e8f0;
                    border-radius: 0;
                    outline: none;
                    cursor: pointer;
                    accent-color: #f43f5e;
                }

                .split-actions-container {
                    display: flex;
                    flex-direction: column;
                    gap: 0.65rem;
                }

                .btn-split-primary {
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
                    border-radius: 0;
                }

                .btn-split-primary:hover:not(:disabled) {
                    background: #e11d48 !important;
                    box-shadow: 0 4px 12px rgba(244, 63, 94, 0.25);
                }

                .btn-split-primary:disabled {
                    opacity: 0.4;
                    cursor: not-allowed;
                    background: #cbd5e1 !important;
                    border-color: #cbd5e1 !important;
                    color: #64748b !important;
                    box-shadow: none !important;
                }

                /* Compact select controls */
                .custom-select-wrapper {
                    position: relative;
                    width: 100%;
                    display: inline-block;
                    user-select: none;
                }
                .custom-select-trigger {
                    width: 100%;
                    background: #f8fafc;
                    border: 1px solid #cbd5e1;
                    padding: 0.45rem 1.75rem 0.45rem 0.65rem;
                    font-size: 0.78rem;
                    font-weight: 700;
                    color: #334155;
                    outline: none;
                    cursor: pointer;
                    transition: all 0.15s ease;
                    border-radius: 0;
                    display: flex;
                    align-items: center;
                    min-height: 34px;
                }
                .custom-select-trigger:hover {
                    border-color: #94a3b8;
                }
                .custom-select-trigger.open {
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
                    transition: transform 0.2s ease;
                }
                .custom-select-trigger.open + .sidebar-select-arrow {
                    transform: translateY(-50%) rotate(180deg);
                }
                .custom-select-dropdown {
                    position: absolute;
                    top: calc(100% + 4px);
                    left: 0;
                    width: 100%;
                    background: white;
                    border: 1px solid #cbd5e1;
                    box-shadow: 0 10px 25px rgba(0,0,0,0.1);
                    z-index: 50;
                    max-height: 200px;
                    overflow-y: auto;
                    border-radius: 0;
                }
                .custom-select-option {
                    padding: 0.55rem 0.75rem;
                    font-size: 0.78rem;
                    font-weight: 700;
                    color: #334155;
                    cursor: pointer;
                    transition: all 0.15s ease;
                    border-bottom: 1px solid #f1f5f9;
                }
                .custom-select-option:last-child {
                    border-bottom: none;
                }
                .custom-select-option:hover {
                    background: #f1f5f9;
                    color: #1e293b;
                }
                .custom-select-option.selected {
                    background: #e6fdf5;
                    color: #10b981;
                }

                .spin { animation: spin 1s linear infinite; }
                @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }

                .merge-layout-grid {
                    display: grid;
                    grid-template-columns: 1fr;
                    gap: 1.5rem;
                    align-items: start;
                }
                .merge-main {
                    min-width: 0;
                    overflow: hidden;
                }
                
                @media (min-width: 769px) {
                    .merge-layout-grid.has-files {
                        grid-template-columns: 1fr 310px;
                    }
                }

                @media (max-width: 768px) {
                    .compact-header-row {
                        padding: 0.6rem 1rem !important;
                    }
                    .optimizer-workspace {
                        grid-template-columns: 1fr;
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
                }
            `}</style>
        </main>
    );
};

export default ImgCompressor;
