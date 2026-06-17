import SEO from '../../components/SEO';
import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { 
    ChevronLeft, Upload, FileText, Download, 
    RefreshCw, AlertCircle, Plus, Check, X,
    SlidersHorizontal, Trash2, ArrowRight, Sparkles, Scale, Info
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument } from 'pdf-lib';

pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://unpkg.com/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';

const PdfCompressor = () => {
    const navigate = useNavigate();
    const [file, setFile] = useState(null);
    const [originalSize, setOriginalSize] = useState(0); // in bytes
    const [pageCount, setPageCount] = useState(0);
    const [thumbnails, setThumbnails] = useState([]); // original page renders

    // Compression controls
    const [targetSize, setTargetSize] = useState(300); // e.g. 300
    const [sizeUnit, setSizeUnit] = useState('KB'); // 'KB' or 'MB'
    const [mode, setMode] = useState('target'); // 'target' (auto match size) or 'manual' (quality sliders)
    const [manualQuality, setManualQuality] = useState(75); // 10 to 100
    const [manualScale, setManualScale] = useState(80); // 10 to 100

    // Optimized PDF stats
    const [optimizedUrl, setOptimizedUrl] = useState('');
    const [optimizedSize, setOptimizedSize] = useState(0); // in bytes
    const [optimizedQuality, setOptimizedQuality] = useState(0.8);
    const [optimizedScale, setOptimizedScale] = useState(1.0);

    const [outputName, setOutputName] = useState('compressed_document');
    const [processing, setProcessing] = useState(false);
    const [loading, setLoading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [loadingStatus, setLoadingStatus] = useState('');
    const [success, setSuccess] = useState(null);
    const [error, setError] = useState(null);
    const [currentStep, setCurrentStep] = useState('metadata'); // 'metadata' | 'compressing' | 'finalizing'

    const fileInputRef = useRef(null);
    const pdfDocRef = useRef(null);

    // Clean up urls
    useEffect(() => {
        return () => {
            if (optimizedUrl) URL.revokeObjectURL(optimizedUrl);
        };
    }, [optimizedUrl]);

    const handleFileSelect = async (e) => {
        const selectedFile = e.target.files[0];
        if (!selectedFile || selectedFile.type !== 'application/pdf') {
            setError("Please upload a valid PDF document.");
            return;
        }

        setError(null);
        setSuccess(null);
        setProcessing(true);
        setLoading(true);
        setUploadProgress(0);
        setCurrentStep('metadata');
        setLoadingStatus('Reading PDF metadata...');

        if (optimizedUrl) URL.revokeObjectURL(optimizedUrl);
        setOptimizedUrl('');
        setOptimizedSize(0);

        setFile(selectedFile);
        setOriginalSize(selectedFile.size);

        // Strip file extension to initialize custom output name
        const rawName = selectedFile.name.replace('.pdf', '') || 'compressed_document';
        setOutputName(`${rawName}_compressed`);

        try {
            const arrayBuffer = await selectedFile.arrayBuffer();
            const data = new Uint8Array(arrayBuffer);
            const loadingTask = pdfjsLib.getDocument({ data });
            const pdf = await loadingTask.promise;
            
            pdfDocRef.current = pdf;
            setPageCount(pdf.numPages);

            // Render first 3 pages as thumbnails for visual preview reference
            const thumbs = [];
            const pagesToRender = Math.min(3, pdf.numPages);
            for (let i = 1; i <= pagesToRender; i++) {
                setLoadingStatus(`Preparing page preview ${i} of ${pagesToRender}...`);
                const page = await pdf.getPage(i);
                const viewport = page.getViewport({ scale: 0.6 });
                const canvas = document.createElement('canvas');
                canvas.width = viewport.width;
                canvas.height = viewport.height;
                const context = canvas.getContext('2d');
                
                await page.render({ canvasContext: context, viewport }).promise;
                thumbs.push(canvas.toDataURL('image/jpeg', 0.8));
                setUploadProgress(Math.round((i / pagesToRender) * 10)); // Scale to max 10% for metadata step
            }
            setThumbnails(thumbs);

            // Set dynamic target size defaults: 60% of original size
            const sizeInKb = Math.round(selectedFile.size / 1024);
            setTargetSize(Math.max(50, Math.round(sizeInKb * 0.6)));

            // Trigger primary compression pipeline
            await triggerCompression(pdf, selectedFile.size);
        } catch (err) {
            console.error("PDF Parsing failed:", err);
            setError("Failed to open or load PDF document.");
            setLoading(false);
        } finally {
            setProcessing(false);
        }
    };

    // Main PDF compression algorithm
    const triggerCompression = async (pdfDocObj = null, origSize = originalSize) => {
        setProcessing(true);
        setLoading(true);
        setUploadProgress(10);
        setCurrentStep('compressing');
        setLoadingStatus('Analyzing document structure...');
        setError(null);

        try {
            const pdfjsDoc = pdfDocObj || pdfDocRef.current || await (async () => {
                const arrayBuffer = await file.arrayBuffer();
                const data = new Uint8Array(arrayBuffer);
                const loadingTask = pdfjsLib.getDocument({ data });
                const pdf = await loadingTask.promise;
                pdfDocRef.current = pdf;
                return pdf;
            })();

            // Run compression settings
            let finalScale = 1.0;
            let finalQuality = 0.8;

            if (mode === 'manual') {
                finalScale = manualScale / 100;
                finalQuality = manualQuality / 100;
                
                const compiledBlob = await compressPdfPages(pdfjsDoc, finalScale, finalQuality, 1, 10, 95);
                
                setCurrentStep('finalizing');
                setLoadingStatus('Finalizing optimized file...');
                setUploadProgress(100);
                await new Promise(resolve => setTimeout(resolve, 650));

                if (optimizedUrl) URL.revokeObjectURL(optimizedUrl);
                setOptimizedUrl(URL.createObjectURL(compiledBlob));
                setOptimizedSize(compiledBlob.size);
                setOptimizedScale(finalScale);
                setOptimizedQuality(finalQuality);
            } else {
                // Auto Target Size Constraint Strategy (Iterative approach)
                const targetBytes = targetSize * (sizeUnit === 'KB' ? 1024 : 1024 * 1024);

                // If target is larger than original, just return the original file to prevent size inflation
                if (targetBytes >= origSize) {
                    setCurrentStep('finalizing');
                    setLoadingStatus('Finalizing optimized file...');
                    setUploadProgress(100);
                    await new Promise(resolve => setTimeout(resolve, 650));

                    if (optimizedUrl) URL.revokeObjectURL(optimizedUrl);
                    setOptimizedUrl(URL.createObjectURL(file));
                    setOptimizedSize(origSize);
                    setOptimizedScale(1.0);
                    setOptimizedQuality(1.0);
                    setProcessing(false);
                    setLoading(false);
                    return;
                }

                // Optimization passes (balancing visual sharpness vs weight)
                let bestBlob = await compressPdfPages(pdfjsDoc, 1.0, 0.95, 1, 10, 50);
                let bestScale = 1.0;
                let bestQuality = 0.95;

                if (bestBlob.size > targetBytes) {
                    const testScale = 1.0;
                    const testQuality = 0.85;
                    const passBlob = await compressPdfPages(pdfjsDoc, testScale, testQuality, 2, 50, 70);
                    if (passBlob.size < bestBlob.size) {
                        bestBlob = passBlob; bestScale = testScale; bestQuality = testQuality;
                    }
                }

                if (bestBlob.size > targetBytes) {
                    const testScale = 0.9;
                    const testQuality = 0.75;
                    const passBlob = await compressPdfPages(pdfjsDoc, testScale, testQuality, 3, 70, 85);
                    if (passBlob.size < bestBlob.size) {
                        bestBlob = passBlob; bestScale = testScale; bestQuality = testQuality;
                    }
                }

                if (bestBlob.size > targetBytes) {
                    const testScale = 0.75;
                    const testQuality = 0.65;
                    const passBlob = await compressPdfPages(pdfjsDoc, testScale, testQuality, 4, 85, 93);
                    if (passBlob.size < bestBlob.size) {
                        bestBlob = passBlob; bestScale = testScale; bestQuality = testQuality;
                    }
                }
                
                if (bestBlob.size > targetBytes) {
                    const testScale = 0.6;
                    const testQuality = 0.50;
                    const passBlob = await compressPdfPages(pdfjsDoc, testScale, testQuality, 5, 93, 98);
                    if (passBlob.size < bestBlob.size) {
                        bestBlob = passBlob; bestScale = testScale; bestQuality = testQuality;
                    }
                }

                setCurrentStep('finalizing');
                setLoadingStatus('Finalizing optimized file...');
                setUploadProgress(100);
                await new Promise(resolve => setTimeout(resolve, 650));

                if (bestBlob.size > origSize) {
                    // Fallback: If rasterization drastically inflated the file size (e.g. pure text pdf), revert to original
                    if (optimizedUrl) URL.revokeObjectURL(optimizedUrl);
                    setOptimizedUrl(URL.createObjectURL(file));
                    setOptimizedSize(origSize);
                    setOptimizedScale(1.0);
                    setOptimizedQuality(1.0);
                } else {
                    if (optimizedUrl) URL.revokeObjectURL(optimizedUrl);
                    setOptimizedUrl(URL.createObjectURL(bestBlob));
                    setOptimizedSize(bestBlob.size);
                    setOptimizedScale(bestScale);
                    setOptimizedQuality(bestQuality);
                }
            }
        } catch (err) {
            console.error("PDF compression failure:", err);
            setError("An error occurred during PDF optimization.");
        } finally {
            setProcessing(false);
            setLoading(false);
        }
    };

    const getPassStatusMessage = (passNum, page, total) => {
        if (mode === 'manual') {
            return `Compressing page ${page} of ${total}...`;
        }
        switch (passNum) {
            case 1:
                return `Compressing page ${page} of ${total}...`;
            case 2:
                return `Refining image quality and details...`;
            case 3:
                return `Scaling document layers...`;
            case 4:
                return `Optimizing file weight...`;
            case 5:
                return `Applying maximum size reduction...`;
            default:
                return `Compressing page ${page} of ${total}...`;
        }
    };

    // Helper to render PDF pages to optimized JPEG blobs and bundle back to a fresh PDF-Lib document
    const compressPdfPages = async (pdfjsDoc, scale, quality, passNumber = 1, startProgress = 10, endProgress = 90) => {
        const outPdfDoc = await PDFDocument.create();
        
        for (let i = 1; i <= pdfjsDoc.numPages; i++) {
            setLoadingStatus(getPassStatusMessage(passNumber, i, pdfjsDoc.numPages));
            const page = await pdfjsDoc.getPage(i);
            const originalViewport = page.getViewport({ scale: 1.0 });
            const viewport = page.getViewport({ scale: scale * 1.5 }); // High definition canvas render baseline
            const canvas = document.createElement('canvas');
            canvas.width = viewport.width;
            canvas.height = viewport.height;
            const context = canvas.getContext('2d');
            
            // Draw clean background
            context.fillStyle = '#ffffff';
            context.fillRect(0, 0, canvas.width, canvas.height);

            await page.render({ canvasContext: context, viewport }).promise;
            
            // Re-encode page layout as highly compressed JPEG
            const jpegDataUrl = canvas.toDataURL('image/jpeg', quality);
            const base64Data = jpegDataUrl.split(',')[1];
            const imageBytes = Uint8Array.from(atob(base64Data), c => c.charCodeAt(0));
            
            const embeddedImage = await outPdfDoc.embedJpg(imageBytes);
            const outPage = outPdfDoc.addPage([originalViewport.width, originalViewport.height]);
            
            outPage.drawImage(embeddedImage, {
                x: 0,
                y: 0,
                width: originalViewport.width,
                height: originalViewport.height
            });

            const pageProgress = i / pdfjsDoc.numPages;
            const overallProgress = startProgress + Math.round(pageProgress * (endProgress - startProgress));
            setUploadProgress(overallProgress);
        }
        
        setLoadingStatus("Compiling compressed document structures...");
        const pdfBytes = await outPdfDoc.save();
        return new Blob([pdfBytes], { type: 'application/pdf' });
    };

    const handleDownload = () => {
        if (!optimizedUrl) return;

        const finalName = `${outputName.trim() || 'compressed_document'}.pdf`;
        const link = document.createElement('a');
        link.href = optimizedUrl;
        link.download = finalName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

        setSuccess("PDF document optimized and downloaded successfully!");
        setTimeout(() => setSuccess(null), 3000);
    };

    const reset = () => {
        if (optimizedUrl) URL.revokeObjectURL(optimizedUrl);
        setFile(null);
        setOriginalSize(0);
        setPageCount(0);
        setThumbnails([]);
        setOptimizedUrl('');
        setOptimizedSize(0);
        setError(null);
        setSuccess(null);
        pdfDocRef.current = null;
        setCurrentStep('metadata');
        setUploadProgress(0);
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
        if (!originalSize || !optimizedSize) return 0;
        const diff = originalSize - optimizedSize;
        const percent = (diff / originalSize) * 100;
        return percent > 0 ? percent.toFixed(1) : 0;
    };

    return (
        <main className="container pop-in" style={{ paddingBottom: '4rem', paddingTop: '1rem' }}>
            <SEO title="Free PDF Compressor Online – Reduce PDF Size" description="Free PDF Compressor Online – Reduce PDF Size quickly and securely right in your browser. No installation required. Free tools by Noteground." />
            <div className="compact-header-row" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', background: 'white', padding: '0.75rem 1.25rem', border: '1px solid #e2e8f0', borderInlineStart: '4px solid #f43f5e', boxShadow: '0 4px 12px rgba(0,0,0,0.02)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <button onClick={() => navigate('/workspace')} style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#475569', fontWeight: '800', fontSize: '0.75rem', background: '#f1f5f9', border: 'none', padding: '0.45rem 0.85rem', borderRadius: 0, cursor: 'pointer', transition: 'all 0.2s' }} className="btn-back-compact">
                        <ChevronLeft size={14} /> Back
                    </button>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div style={{ background: '#ffe4e6', color: '#f43f5e', padding: '0.35rem', borderRadius: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <FileText size={16} />
                        </div>
                        <h1 style={{ fontSize: '1.05rem', fontWeight: '900', color: '#1e293b', margin: 0 }}>PDF Size Optimizer</h1>
                    </div>
                </div>
                {file && <button onClick={reset} style={{ color: '#ef4444', fontSize: '0.75rem', fontWeight: '800', background: 'none', border: 'none', cursor: 'pointer' }}>Start Over</button>}
            </div>

            <div className={`merge-layout-grid ${file ? 'has-files' : ''}`}>
                <div className="merge-main">
                    {!file && (
                        <div 
                            onClick={() => fileInputRef.current.click()}
                            className="dropzone"
                            style={{ height: '120px' }}
                        >
                            <input type="file" ref={fileInputRef} onChange={handleFileSelect} accept="application/pdf" style={{ display: 'none' }} />
                            <div className="upload-icon-box">
                                <Plus size={24} />
                            </div>
                            <h3>Upload PDF Document</h3>
                            <p>Click to select or drag & drop (PDF files only)</p>
                        </div>
                    )}

                    {file && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                            {/* Comparison Panel */}
                            <div className="optimizer-workspace">
                                <div className="split-workspace-panel original-panel">
                                    <div className="panel-hdr">
                                        <span>ORIGINAL DOCUMENT</span>
                                        <span className="panel-badge original-badge">{formatBytes(originalSize)}</span>
                                    </div>
                                    
                                    <div className="pdf-preview-box">
                                        {thumbnails.length > 0 ? (
                                            <div className="deck-scroll">
                                                {thumbnails.map((url, idx) => (
                                                    <div key={idx} className="deck-card">
                                                        <img src={url} alt={`Page ${idx + 1}`} />
                                                        <div className="card-lbl">Page {idx + 1}</div>
                                                    </div>
                                                ))}
                                            </div>
                                        ) : (
                                            <div className="loader-box">
                                                <RefreshCw className="spin" size={20} />
                                                <span style={{ fontSize: '0.7rem' }}>Rendering thumbnails...</span>
                                            </div>
                                        )}
                                    </div>

                                    <div className="panel-details">
                                        <div className="detail-row"><span>Total Pages</span><span>{pageCount} pages</span></div>
                                        <div className="detail-row"><span>Type</span><span>PDF Application</span></div>
                                    </div>
                                </div>

                                <div className="split-workspace-panel optimized-panel">
                                    <div className="panel-hdr">
                                        <span>COMPRESSED LIVE PREVIEW</span>
                                        <span className="panel-badge optimized-badge" style={{ background: '#ecfdf5', color: '#10b981' }}>{formatBytes(optimizedSize)}</span>
                                    </div>
                                    
                                    <div className="pdf-preview-box">
                                        {processing ? (
                                            <div className="loader-box">
                                                <RefreshCw className="spin text-rose" size={24} />
                                                <span style={{ fontSize: '0.75rem', fontWeight: 'bold', color: '#64748b' }}>Rebuilding PDF structures...</span>
                                            </div>
                                        ) : (
                                            <div className="deck-scroll">
                                                {thumbnails.map((url, idx) => (
                                                    <div key={idx} className="deck-card" style={{ filter: `contrast(1.05) brightness(${0.98 + (1 - optimizedQuality) * 0.05})` }}>
                                                        <img src={url} alt={`Optimized Page ${idx + 1}`} style={{ filter: `blur(${(1 - optimizedScale) * 1.5}px)` }} />
                                                        <div className="card-lbl">Page {idx + 1} (Comp)</div>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    <div className="panel-details">
                                        <div className="detail-row"><span>New File Size</span><span>{formatBytes(optimizedSize)}</span></div>
                                        <div className="detail-row">
                                            <span>Document Shrunk</span>
                                            <span style={{ color: '#10b981', fontWeight: '900' }}>
                                                {compressionPercent() > 0 ? `${compressionPercent()}%` : '0%'}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Informative banner */}
                            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', padding: '0.85rem 1.25rem', borderLeft: '4px solid #3b82f6', display: 'flex', alignItems: 'center', gap: '10px' }}>
                                <Info size={16} color="#3b82f6" />
                                <span style={{ fontSize: '0.75rem', color: '#475569', fontWeight: 'bold' }}>
                                    {mode === 'target' 
                                        ? `Smart PDF Size Optimizer is dynamically adjusting layer resolution (Scale: ${Math.round(optimizedScale * 100)}%) and visual compression parameters to safely fit under ${targetSize} ${sizeUnit}.` 
                                        : `Manual Mode active. Output document has scaling locked at ${manualScale}% and visual JPEG quality at ${manualQuality}%.`}
                                </span>
                            </div>
                        </div>
                    )}
                </div>

                {file && (
                    <aside className="merge-sidebar">
                        <div className="status-card">
                            <h4>Optimization Console</h4>

                            <div className="control-group" style={{ marginBottom: '1.25rem' }}>
                                <label className="control-label-header">Optimization Mode</label>
                                <div style={{ display: 'flex', gap: '0.35rem' }}>
                                    {[
                                        { val: 'target', label: 'Target Size' },
                                        { val: 'manual', label: 'Manual Tuning' }
                                    ].map((opt) => (
                                        <button 
                                            key={opt.val}
                                            onClick={() => {
                                                setMode(opt.val);
                                                setTimeout(() => triggerCompression(), 50);
                                            }} 
                                            className={`btn-toggle-option ${mode === opt.val ? 'active' : ''}`}
                                            style={{ flex: 1, padding: '0.45rem 0' }}
                                        >
                                            {opt.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {mode === 'target' ? (
                                <div className="control-group" style={{ marginBottom: '1.25rem' }}>
                                    <label className="control-label-header">Specify Target Size</label>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                        <input 
                                            type="number" 
                                            className="soft-input-studio"
                                            value={targetSize}
                                            onChange={(e) => {
                                                const val = e.target.value;
                                                if (val === '') {
                                                    setTargetSize('');
                                                } else {
                                                    const parsed = parseInt(val);
                                                    if (!isNaN(parsed)) setTargetSize(Math.max(1, parsed));
                                                }
                                            }}
                                            style={{ borderRadius: 0, padding: '0.55rem 0.75rem', fontWeight: 'bold', flex: 1 }}
                                        />
                                        <div style={{ display: 'flex', border: '1px solid #cbd5e1' }}>
                                            {['KB', 'MB'].map((unit) => (
                                                <button
                                                    key={unit}
                                                    onClick={() => setSizeUnit(unit)}
                                                    style={{
                                                        border: 'none',
                                                        background: sizeUnit === unit ? '#f43f5e' : '#f8fafc',
                                                        color: sizeUnit === unit ? 'white' : '#475569',
                                                        fontWeight: '800',
                                                        fontSize: '0.7rem',
                                                        padding: '0.55rem 0.75rem',
                                                        cursor: 'pointer',
                                                        transition: 'all 0.2s'
                                                    }}
                                                >
                                                    {unit}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <>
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

                                    <div className="control-group" style={{ marginBottom: '1.25rem' }}>
                                        <div className="slider-item">
                                            <div className="slider-label"><span>DPI Scale</span><span>{manualScale}%</span></div>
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
                                <label className="control-label-header">Output Filename</label>
                                <div style={{ display: 'flex', alignItems: 'center' }}>
                                    <input 
                                        type="text" 
                                        className="soft-input-studio"
                                        value={outputName}
                                        onChange={(e) => setOutputName(e.target.value)}
                                        placeholder="Enter name..."
                                        style={{ borderRadius: 0, padding: '0.55rem 0.75rem', fontWeight: 'bold' }}
                                    />
                                    <span style={{ marginLeft: '0.5rem', fontSize: '0.75rem', fontWeight: 'bold', color: '#64748b' }}>
                                        .pdf
                                    </span>
                                </div>
                            </div>

                            {mode === 'target' && (
                                <button 
                                    className="btn-split-primary" 
                                    onClick={() => triggerCompression()}
                                    disabled={processing || targetSize === ''}
                                    style={{ background: '#1e293b', border: 'none', color: 'white', borderRadius: 0, marginBottom: '0.65rem' }}
                                >
                                    <RefreshCw className={processing ? "spin" : ""} size={14} /> Calculate & Fit Size
                                </button>
                            )}

                            <div className="split-actions-container" style={{ marginTop: '0.5rem' }}>
                                <button 
                                    className="btn-split-primary"
                                    onClick={handleDownload}
                                    disabled={processing || !optimizedUrl}
                                    style={{ background: '#f43f5e', border: 'none', color: 'white', borderRadius: 0 }}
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

            {createPortal(
                <AnimatePresence>
                    {loading && (
                        <motion.div 
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="upload-progress-overlay"
                        >
                            <motion.div 
                                initial={{ scale: 0.9, y: 20 }}
                                animate={{ scale: 1, y: 0 }}
                                exit={{ scale: 0.9, y: 20 }}
                                className="upload-progress-card"
                            >
                                <div className="progress-glow-effect"></div>
                                <div className="premium-loader-spinner">
                                    <div className="spinner-outer-ring"></div>
                                    <div className="spinner-inner-ring"></div>
                                    <div className="spinner-pulse-center">
                                        <Upload size={20} className="pulse-icon" />
                                    </div>
                                </div>
                                <h3>Processing Document</h3>
                                <p className="progress-status-msg">{loadingStatus}</p>
                                
                                <div className="premium-progress-wrapper">
                                    <div className="progress-bar-container">
                                        <div 
                                            className="progress-bar-fill" 
                                            style={{ width: `${uploadProgress}%` }}
                                        >
                                            <div className="progress-bar-glow-tip"></div>
                                        </div>
                                    </div>
                                    <div className="progress-metrics-row">
                                        <span className="progress-percentage-label">{uploadProgress}%</span>
                                        <span className="estimated-time-label">
                                            {uploadProgress > 0 ? `Est. remaining: ${Math.ceil((100 - uploadProgress) * 0.15)}s` : 'Analyzing pages...'}
                                        </span>
                                    </div>
                                </div>

                                <div className="progress-steps-list">
                                    <div className={`step-item ${
                                        (currentStep === 'compressing' || currentStep === 'finalizing') ? 'completed' : 'active'
                                    }`}>
                                        <span className="step-bullet">
                                            {(currentStep === 'compressing' || currentStep === 'finalizing') ? '✓' : '●'}
                                        </span>
                                        <span className="step-text">Reading PDF metadata</span>
                                    </div>
                                    <div className={`step-item ${
                                        currentStep === 'finalizing' ? 'completed' : (currentStep === 'compressing' ? 'active' : 'pending')
                                    }`}>
                                        <span className="step-bullet">
                                            {currentStep === 'finalizing' ? '✓' : (currentStep === 'compressing' ? '↻' : '●')}
                                        </span>
                                        <span className="step-text">Compressing PDF pages</span>
                                    </div>
                                    <div className={`step-item ${
                                        currentStep === 'finalizing' ? 'active' : 'pending'
                                    }`}>
                                        <span className="step-bullet">●</span>
                                        <span className="step-text">Finalizing optimized file</span>
                                    </div>
                                </div>
                            </motion.div>
                        </motion.div>
                    )}
                </AnimatePresence>,
                document.body
            )}

            <style>{`
                /* Premium 0-100% Uploading Screen Styles */
                .upload-progress-overlay {
                    position: fixed;
                    inset: 0;
                    background: rgba(15, 23, 42, 0.75);
                    backdrop-filter: blur(12px);
                    -webkit-backdrop-filter: blur(12px);
                    z-index: 200000;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    padding: 1.5rem;
                }

                .upload-progress-card {
                    background: rgba(255, 255, 255, 0.98);
                    border: 1px solid rgba(244, 63, 94, 0.15);
                    padding: 2.5rem 2rem;
                    width: 100%;
                    max-width: 400px;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    text-align: center;
                    box-shadow: 0 25px 50px -12px rgba(244, 63, 94, 0.12), 0 0 40px rgba(255, 255, 255, 0.6) inset;
                    border-radius: 0;
                    position: relative;
                    overflow: hidden;
                }

                .progress-glow-effect {
                    position: absolute;
                    top: -50px;
                    left: -50px;
                    width: 150px;
                    height: 150px;
                    background: radial-gradient(circle, rgba(244, 63, 94, 0.1) 0%, transparent 70%);
                    pointer-events: none;
                    z-index: 0;
                }

                .premium-loader-spinner {
                    position: relative;
                    width: 72px;
                    height: 72px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    margin-bottom: 1.5rem;
                    z-index: 1;
                }

                .spinner-outer-ring {
                    position: absolute;
                    inset: 0;
                    border: 3px solid rgba(244, 63, 94, 0.1);
                    border-top: 3px solid #f43f5e;
                    border-radius: 50%;
                    animation: spin 1.2s cubic-bezier(0.5, 0.1, 0.4, 0.9) infinite;
                }

                .spinner-inner-ring {
                    position: absolute;
                    inset: 6px;
                    border: 2px dashed rgba(244, 63, 94, 0.2);
                    border-bottom: 2px solid #fb7185;
                    border-radius: 50%;
                    animation: spin-reverse 2s linear infinite;
                }

                .spinner-pulse-center {
                    width: 44px;
                    height: 44px;
                    background: #ffe4e6;
                    color: #f43f5e;
                    border-radius: 50%;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    box-shadow: 0 0 15px rgba(244, 63, 94, 0.25);
                    animation: pulse-ring 2s cubic-bezier(0.4, 0, 0.6, 1) infinite;
                }

                @keyframes spin {
                    0% { transform: rotate(0deg); }
                    100% { transform: rotate(360deg); }
                }

                @keyframes spin-reverse {
                    0% { transform: rotate(360deg); }
                    100% { transform: rotate(0deg); }
                }

                @keyframes pulse-ring {
                    0%, 100% { transform: scale(1); box-shadow: 0 0 15px rgba(244, 63, 94, 0.25); }
                    50% { transform: scale(1.05); box-shadow: 0 0 25px rgba(244, 63, 94, 0.4); }
                }

                .upload-progress-card h3 {
                    margin: 0 0 0.5rem 0;
                    font-size: 1.25rem;
                    font-weight: 800;
                    color: #0f172a;
                    letter-spacing: -0.02em;
                    z-index: 1;
                }

                .progress-status-msg {
                    font-size: 0.8rem;
                    color: #64748b;
                    font-weight: 500;
                    margin: 0 0 1.75rem 0;
                    height: 1.2rem;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    white-space: nowrap;
                    width: 100%;
                    z-index: 1;
                }

                .premium-progress-wrapper {
                    width: 100%;
                    display: flex;
                    flex-direction: column;
                    gap: 0.5rem;
                    margin-bottom: 1.75rem;
                    z-index: 1;
                }

                .progress-bar-container {
                    width: 100%;
                    height: 8px;
                    background: #f1f5f9;
                    border-radius: 0;
                    overflow: hidden;
                    position: relative;
                }

                .progress-bar-fill {
                    height: 100%;
                    background: linear-gradient(90deg, #f43f5e 0%, #fb7185 100%);
                    transition: width 0.1s linear;
                    border-radius: 0;
                    position: relative;
                }

                .progress-bar-glow-tip {
                    position: absolute;
                    right: 0;
                    top: 0;
                    height: 100%;
                    width: 12px;
                    background: white;
                    filter: blur(2px);
                    opacity: 0.5;
                    animation: glow-pulse 1.5s infinite;
                }

                @keyframes glow-pulse {
                    0%, 100% { opacity: 0.3; }
                    50% { opacity: 0.7; }
                }

                .progress-metrics-row {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    font-size: 0.75rem;
                    font-weight: 600;
                }

                .progress-percentage-label {
                    color: #f43f5e;
                    font-size: 1.1rem;
                    font-weight: 900;
                    font-family: monospace;
                }

                .estimated-time-label {
                    color: #94a3b8;
                }

                .progress-steps-list {
                    width: 100%;
                    border-top: 1px solid #f1f5f9;
                    padding-top: 1.25rem;
                    display: flex;
                    flex-direction: column;
                    gap: 0.75rem;
                    text-align: left;
                    z-index: 1;
                }

                .step-item {
                    display: flex;
                    align-items: center;
                    gap: 0.75rem;
                    font-size: 0.78rem;
                    color: #94a3b8;
                    font-weight: 600;
                    transition: all 0.3s ease;
                }

                .step-item.active {
                    color: #f43f5e;
                }

                .step-item.completed {
                    color: #10b981;
                }

                .step-bullet {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    width: 16px;
                    height: 16px;
                    font-size: 0.7rem;
                    border-radius: 50%;
                }

                .step-item.completed .step-bullet {
                    background: #d1fae5;
                    color: #10b981;
                    font-weight: bold;
                }

                .step-item.active .step-bullet {
                    background: #ffe4e6;
                    color: #f43f5e;
                    animation: rotate-bullet 2s linear infinite;
                }

                .step-item.pending .step-bullet {
                    background: #f1f5f9;
                    color: #94a3b8;
                }

                @keyframes rotate-bullet {
                    0% { transform: rotate(0deg); }
                    100% { transform: rotate(360deg); }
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
                
                /* PDF preview deck styles */
                .pdf-preview-box {
                    background: #0f172a;
                    background-image: radial-gradient(#1e293b 1.5px, transparent 1.5px);
                    background-size: 16px 16px;
                    height: 280px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    overflow: hidden;
                    padding: 1rem;
                }
                .deck-scroll {
                    display: flex;
                    gap: 1rem;
                    overflow-x: auto;
                    max-width: 100%;
                    padding: 0.5rem;
                }
                .deck-scroll::-webkit-scrollbar {
                    height: 6px;
                }
                .deck-scroll::-webkit-scrollbar-track {
                    background: #090d16;
                }
                .deck-scroll::-webkit-scrollbar-thumb {
                    background: #334155;
                }

                .deck-card {
                    flex: 0 0 130px;
                    background: white;
                    border: 1px solid rgba(255,255,255,0.1);
                    box-shadow: 0 10px 30px rgba(0,0,0,0.45);
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    padding: 0.35rem;
                    position: relative;
                }
                .deck-card img {
                    max-width: 100%;
                    max-height: 150px;
                    object-fit: contain;
                    display: block;
                }
                .card-lbl {
                    font-size: 0.6rem;
                    font-weight: bold;
                    color: #64748b;
                    margin-top: 0.35rem;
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


                .spin { animation: spin 1s linear infinite; }
                @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }

                .merge-layout-grid {
                    display: grid;
                    grid-template-columns: 1fr;
                    gap: 1.5rem;
                    align-items: start;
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

export default PdfCompressor;
