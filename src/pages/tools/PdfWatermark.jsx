import SEO from '../../components/SEO';
import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { 
    ChevronLeft, X, Upload, Type, Image as ImageIcon, Eye, FileText, Check, AlertCircle, RotateCw, Hash, Shield, Sparkles, ArrowRight
} from 'lucide-react';
import JSZip from 'jszip';
import { PDFDocument, StandardFonts, rgb, degrees } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';

// Set up PDF.js worker
pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://unpkg.com/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';

const PdfWatermark = () => {
    const navigate = useNavigate();
    const fileInputRef = useRef(null);
    const imageInputRef = useRef(null);
    const [files, setFiles] = useState([]);
    const [loading, setLoading] = useState(false);
    const [processing, setProcessing] = useState(false);
    const [processProgress, setProcessProgress] = useState(0);
    const [processStatus, setProcessStatus] = useState('');
    const [error, setError] = useState(null);
    const [success, setSuccess] = useState(null);

    // Tab control inside sidebar
    const [activeTab, setActiveTab] = useState('watermark'); // 'watermark' | 'numbering'

    // Watermark Configuration
    const [watermarkType, setWatermarkType] = useState('text'); // 'text' | 'image'
    
    // Text watermark settings
    const [watermarkText, setWatermarkText] = useState('CONFIDENTIAL');
    const [watermarkFont, setWatermarkFont] = useState('Helvetica');
    const [watermarkSize, setWatermarkSize] = useState(48);
    const [watermarkColor, setWatermarkColor] = useState('#ef4444');
    const [watermarkRotation, setWatermarkRotation] = useState(45);
    const [watermarkOpacity, setWatermarkOpacity] = useState(0.2);

    // Image watermark settings
    const [imageWatermark, setImageWatermark] = useState(null); // { bytes, type, name }
    const [watermarkImageScale, setWatermarkImageScale] = useState(0.5);
    const [watermarkImageOpacity, setWatermarkImageOpacity] = useState(0.2);
    const [imagePreviewUrl, setImagePreviewUrl] = useState(null);

    // Page Numbering Settings
    const [addPageNumbers, setAddPageNumbers] = useState(false);
    const [pageNumberPosition, setPageNumberPosition] = useState('Bottom Center');
    const [pageNumberFormat, setPageNumberFormat] = useState('Page X of Y');
    const [pageNumberSize, setPageNumberSize] = useState(11);
    const [pageNumberColor, setPageNumberColor] = useState('#64748b');
    const [pageNumberStart, setPageNumberStart] = useState(1);
    const [addNumberBorder, setAddNumberBorder] = useState(false);

    // Page range filter
    const [pageRange, setPageRange] = useState('all'); // 'all' | 'odd' | 'even' | custom range

    // Output settings
    const [outputName, setOutputName] = useState('watermarked_documents');

    // Live Preview State
    const [previewData, setPreviewData] = useState(null);
    const [previewFileId, setPreviewFileId] = useState(null);
    const [previewLoading, setPreviewLoading] = useState(false);

    // Load page preview thumbnail using PDF.js worker
    const loadPreviewThumbnail = async (fileBytes) => {
        try {
            const loadingTask = pdfjsLib.getDocument({ data: fileBytes });
            const pdf = await loadingTask.promise;
            const page = await pdf.getPage(1);
            
            const viewport = page.getViewport({ scale: 1.5 });
            const canvas = document.createElement('canvas');
            canvas.width = viewport.width;
            canvas.height = viewport.height;
            const context = canvas.getContext('2d');
            
            context.fillStyle = '#ffffff';
            context.fillRect(0, 0, canvas.width, canvas.height);
            
            await page.render({ canvasContext: context, viewport }).promise;
            return {
                dataUrl: canvas.toDataURL('image/webp'),
                width: viewport.width,
                height: viewport.height
            };
        } catch (err) {
            console.error("Preview render failed:", err);
            return null;
        }
    };

    // Effect hook to trigger page rendering when active file changes
    useEffect(() => {
        if (files.length > 0) {
            const firstFile = files[0];
            if (firstFile.id !== previewFileId) {
                setPreviewLoading(true);
                setPreviewFileId(firstFile.id);
                // Slice Uint8Array buffer here to prevent PDF.js web worker thread from neutering it
                loadPreviewThumbnail(firstFile.bytes.slice(0)).then(data => {
                    setPreviewData(data);
                    setPreviewLoading(false);
                });
            }
        } else {
            setPreviewData(null);
            setPreviewFileId(null);
        }
    }, [files, previewFileId]);

    const handleFileSelect = async (e) => {
        const selectedFiles = Array.from(e.target.files);
        if (selectedFiles.length === 0) return;

        setLoading(true);
        const newFiles = [];

        for (const file of selectedFiles) {
            if (file.type !== 'application/pdf') {
                setError(`File "${file.name}" is not a PDF.`);
                setTimeout(() => setError(null), 3000);
                continue;
            }

            try {
                const arrayBuffer = await file.arrayBuffer();
                const bytes = new Uint8Array(arrayBuffer);
                
                // Get page count using simple pdf-lib load
                const pdfDoc = await PDFDocument.load(bytes);
                const pageCount = pdfDoc.getPageCount();

                newFiles.push({
                    id: Math.random().toString(36).substr(2, 9),
                    name: file.name,
                    size: file.size,
                    pageCount: pageCount,
                    bytes: bytes
                });
            } catch (err) {
                console.error("Error reading file:", err);
                setError(`Failed to read "${file.name}".`);
                setTimeout(() => setError(null), 3000);
            }
        }

        setFiles(prev => [...prev, ...newFiles]);
        setLoading(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const handleImageSelect = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        if (!file.type.includes('png') && !file.type.includes('jpeg') && !file.type.includes('jpg')) {
            setError("Please upload a PNG or JPEG image.");
            setTimeout(() => setError(null), 3000);
            return;
        }

        try {
            const buffer = await file.arrayBuffer();
            if (imagePreviewUrl) {
                URL.revokeObjectURL(imagePreviewUrl);
            }
            const objectUrl = URL.createObjectURL(file);
            setImagePreviewUrl(objectUrl);

            setImageWatermark({
                bytes: new Uint8Array(buffer),
                type: file.type,
                name: file.name
            });
        } catch (err) {
            console.error("Image loading failed:", err);
            setError("Failed to load image.");
            setTimeout(() => setError(null), 3000);
        }
    };

    const removeFile = (id) => {
        setFiles(prev => prev.filter(f => f.id !== id));
    };

    const handleClearAll = () => {
        setFiles([]);
        setImageWatermark(null);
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
        return rgb(r, g, b);
    };

    const isPageInRange = (pageNum, totalPages, rangeStr) => {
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
        } catch (e) {
            console.error("Range parsing error:", e);
        }
        return false;
    };

    const getPageNumberCoords = (position, width, height, textWidth, margin = 30) => {
        switch (position) {
            case 'Top Left':
                return { x: margin, y: height - margin };
            case 'Top Center':
                return { x: width / 2 - textWidth / 2, y: height - margin };
            case 'Top Right':
                return { x: width - margin - textWidth, y: height - margin };
            case 'Bottom Left':
                return { x: margin, y: margin };
            case 'Bottom Center':
                return { x: width / 2 - textWidth / 2, y: margin };
            case 'Bottom Right':
            default:
                return { x: width - margin - textWidth, y: margin };
        }
    };

    // Formatter to handle custom zero-padding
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

    // Style helper for visual numbering preview overlays
    const getPreviewNumberStyle = (pos) => {
        const base = {
            position: 'absolute',
            padding: addNumberBorder ? '4px 8px' : '0px',
            color: pageNumberColor,
            fontSize: `${Math.max(8, pageNumberSize * 0.7)}px`,
            fontFamily: 'sans-serif',
            fontWeight: 'bold',
            pointerEvents: 'none',
            zIndex: 11,
            borderRadius: '2px',
            lineHeight: 1,
            boxSizing: 'border-box'
        };

        if (addNumberBorder) {
            base.background = 'rgba(255, 255, 255, 0.95)';
            base.border = `1px solid ${pageNumberColor}`;
        } else {
            base.background = 'transparent';
            base.border = 'none';
        }

        const margin = 10;
        switch (pos) {
            case 'Top Left':
                return { ...base, top: margin, left: margin };
            case 'Top Center':
                return { ...base, top: margin, left: '50%', transform: 'translateX(-50%)' };
            case 'Top Right':
                return { ...base, top: margin, right: margin };
            case 'Bottom Left':
                return { ...base, bottom: margin, left: margin };
            case 'Bottom Center':
                return { ...base, bottom: margin, left: '50%', transform: 'translateX(-50%)' };
            case 'Bottom Right':
            default:
                return { ...base, bottom: margin, right: margin };
        }
    };

    const getPreviewNumberText = () => {
        return formatPageNumber(pageNumberStart, files[0]?.pageCount || 1, pageNumberFormat);
    };

    const handleApplyWatermark = async () => {
        if (files.length === 0) return;
        if (watermarkType === 'image' && !imageWatermark) {
            setError("Please upload a watermark image.");
            setTimeout(() => setError(null), 3000);
            return;
        }

        setProcessing(true);
        setProcessProgress(0);

        try {
            const processedFilesData = [];
            let completed = 0;
            const total = files.length;

            for (const fileObj of files) {
                setProcessStatus(`Watermarking ${fileObj.name}...`);

                // Load existing PDF document
                const pdfDoc = await PDFDocument.load(fileObj.bytes);
                
                // Embed fonts
                let fontRef = StandardFonts.Helvetica;
                if (watermarkFont === 'Courier') fontRef = StandardFonts.Courier;
                else if (watermarkFont === 'TimesRoman') fontRef = StandardFonts.TimesRoman;
                const fontEmbedded = await pdfDoc.embedFont(fontRef);
                const numberingFont = await pdfDoc.embedFont(StandardFonts.Helvetica);

                // Embed image if needed
                let imgEmbedded = null;
                if (watermarkType === 'image' && imageWatermark) {
                    if (imageWatermark.type.includes('png')) {
                        imgEmbedded = await pdfDoc.embedPng(imageWatermark.bytes);
                    } else {
                        imgEmbedded = await pdfDoc.embedJpg(imageWatermark.bytes);
                    }
                }

                const pages = pdfDoc.getPages();
                const totalPages = pages.length;

                pages.forEach((page, idx) => {
                    const pageNum = idx + 1;
                    if (!isPageInRange(pageNum, totalPages, pageRange)) return;

                    const { width, height } = page.getSize();

                    // 1. Draw Watermark
                    if (watermarkType === 'text' && watermarkText.trim()) {
                        const rgbColor = hexToRgbColor(watermarkColor);
                        
                        // Approximate text bounds for centering rotation anchor
                        const textWidth = fontEmbedded.widthOfTextAtSize(watermarkText, watermarkSize);
                        
                        page.drawText(watermarkText, {
                            x: width / 2 - (textWidth / 2) * Math.cos(watermarkRotation * Math.PI / 180),
                            y: height / 2 - (watermarkSize / 4) * Math.sin(watermarkRotation * Math.PI / 180),
                            size: watermarkSize,
                            font: fontEmbedded,
                            color: rgbColor,
                            opacity: parseFloat(watermarkOpacity),
                            rotate: degrees(parseFloat(watermarkRotation))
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

                    // 2. Draw Page Numbers
                    if (addPageNumbers) {
                        const displayNum = pageNumberStart + idx;
                        const text = formatPageNumber(displayNum, totalPages, pageNumberFormat);

                        const rgbColor = hexToRgbColor(pageNumberColor);
                        const textWidth = numberingFont.widthOfTextAtSize(text, pageNumberSize);
                        const coords = getPageNumberCoords(pageNumberPosition, width, height, textWidth);

                        // Draw background box and border outline if configured
                        if (addNumberBorder) {
                            const paddingX = 8;
                            const paddingY = 5;
                            const boxWidth = textWidth + paddingX * 2;
                            const boxHeight = pageNumberSize + paddingY * 2;
                            const boxX = coords.x - paddingX;
                            const boxY = coords.y - paddingY;

                            // Solid white container box background
                            page.drawRectangle({
                                x: boxX,
                                y: boxY,
                                width: boxWidth,
                                height: boxHeight,
                                color: rgb(1, 1, 1),
                                opacity: 0.95
                            });

                            // Box border outline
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

                        page.drawText(text, {
                            x: coords.x,
                            y: coords.y,
                            size: pageNumberSize,
                            font: numberingFont,
                            color: rgbColor
                        });
                    }
                });

                const savedBytes = await pdfDoc.save();

                processedFilesData.push({
                    name: fileObj.name.replace(/\.[^/.]+$/, "") + "_watermarked.pdf",
                    bytes: savedBytes
                });

                completed++;
                setProcessProgress(Math.round((completed / total) * 100));
            }

            if (processedFilesData.length === 1) {
                setProcessStatus('Downloading watermarked PDF...');
                const single = processedFilesData[0];
                const blob = new Blob([single.bytes], { type: 'application/pdf' });
                const url = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = url;
                const finalName = outputName.trim()
                    ? outputName.trim().replace(/\.[^/.]+$/, "") + ".pdf"
                    : single.name;
                link.download = finalName;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
            } else {
                setProcessStatus('Zipping watermarked PDFs...');
                const zip = new JSZip();
                processedFilesData.forEach(item => {
                    zip.file(item.name, item.bytes);
                });

                const zipBlob = await zip.generateAsync({ type: 'blob' });
                const url = URL.createObjectURL(zipBlob);
                const link = document.createElement('a');
                link.href = url;
                const finalZipName = outputName.trim()
                    ? outputName.trim().replace(/\.[^/.]+$/, "") + ".zip"
                    : 'watermarked_pdfs.zip';
                link.download = finalZipName;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
            }

            setSuccess("Watermark adjustments successfully applied!");
            setTimeout(() => setSuccess(null), 3000);
        } catch (err) {
            console.error("Watermark generation failed:", err);
            setError(`Watermarking failure: ${err.message || 'Binary parsing error'}`);
        } finally {
            setProcessing(false);
        }
    };

    return (
        <main className="container pop-in pdf-watermark-container" style={{ paddingBottom: '8rem' }}>
            <SEO title="Add Watermark to PDF Online" description="Add Watermark to PDF Online quickly and securely right in your browser. No installation required. Free tools by Noteground." />
            {/* Header */}
            <div className="compact-header-row" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'white', border: '1px solid #e2e8f0', borderInlineStart: '4px solid #8b5cf6', boxShadow: '0 4px 12px rgba(0,0,0,0.02)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <button onClick={() => navigate('/workspace')} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#475569', background: '#f1f5f9', border: 'none', borderRadius: '50%', cursor: 'pointer', transition: 'all 0.2s' }} className="btn-back-compact" title="Back">
                        <ChevronLeft size={16} />
                    </button>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div style={{ background: '#f5f3ff', color: '#8b5cf6', borderRadius: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', width: '28px', height: '28px' }}>
                            <Type size={16} />
                        </div>
                        <h1 className="studio-title">PDF Watermark Studio</h1>
                    </div>
                </div>
                {files.length > 0 && (
                    <button 
                        onClick={handleClearAll} 
                        style={{ 
                            color: '#ef4444', 
                            background: '#fee2e2', 
                            border: 'none', 
                            borderRadius: '50%', 
                            display: 'flex', 
                            alignItems: 'center', 
                            justifyContent: 'center', 
                            cursor: 'pointer',
                            transition: 'all 0.2s'
                        }} 
                        className="btn-clear-compact"
                        title="Clear All"
                    >
                        <X size={16} strokeWidth={2.5} />
                    </button>
                )}
            </div>

            <div className={`merge-layout-grid ${files.length > 0 ? 'has-files' : ''}`}>
                <div className="merge-main">
                    <div 
                        onClick={() => fileInputRef.current.click()}
                        className={`dropzone ${files.length > 0 ? 'compact' : ''}`}
                    >
                        <input type="file" ref={fileInputRef} onChange={handleFileSelect} multiple accept="application/pdf" style={{ display: 'none' }} />
                        {files.length > 0 ? (
                            <>
                                <div className="upload-icon-box" style={{ background: '#8b5cf6', color: 'white' }}>
                                    <Upload size={16} />
                                </div>
                                <h3>Add More PDFs</h3>
                            </>
                        ) : (
                            <>
                                <div className="wm-dropzone-hero">
                                    <div className="wm-dropzone-glow"></div>
                                    <div className="wm-dropzone-icon">
                                        <Upload size={28} strokeWidth={2} />
                                    </div>
                                </div>
                                <h3>Drop PDFs Here or <span style={{ color: '#8b5cf6' }}>Browse</span></h3>
                                <p>Add customizable watermarks, logos & page numbers — fully client-side</p>
                            </>
                        )}
                    </div>

                    {files.length === 0 && (
                        <div className="studio-info-section">
                            <div className="wm-trust-badge">
                                <Shield size={14} />
                                <span>100% Client-Side Processing — Your documents never leave your device</span>
                            </div>
                            <div className="studio-features-grid">
                                <div className="studio-feature-card wm-feature-card">
                                    <div className="wm-feature-icon" style={{ background: 'linear-gradient(135deg, #f5f3ff, #ede9fe)', color: '#8b5cf6' }}>
                                        <Type size={20} strokeWidth={2.2} />
                                    </div>
                                    <div>
                                        <h4>Text Watermarks</h4>
                                        <p>Stamp DRAFT, CONFIDENTIAL or custom text with rotation, fonts, and opacity controls.</p>
                                    </div>
                                </div>
                                <div className="studio-feature-card wm-feature-card">
                                    <div className="wm-feature-icon" style={{ background: 'linear-gradient(135deg, #eff6ff, #dbeafe)', color: '#3b82f6' }}>
                                        <ImageIcon size={20} strokeWidth={2.2} />
                                    </div>
                                    <div>
                                        <h4>Logo Overlays</h4>
                                        <p>Place PNG or JPEG logos as transparent overlays with adjustable scale and opacity.</p>
                                    </div>
                                </div>
                                <div className="studio-feature-card wm-feature-card">
                                    <div className="wm-feature-icon" style={{ background: 'linear-gradient(135deg, #ecfdf5, #d1fae5)', color: '#10b981' }}>
                                        <Hash size={20} strokeWidth={2.2} />
                                    </div>
                                    <div>
                                        <h4>Page Numbering</h4>
                                        <p>Auto-insert page numbers in multiple formats — corner positions, bordered styles.</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Interactive Real-Time Preview Area */}
                    {files.length > 0 && (
                        <div className="preview-section" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                            <div className="section-subtitle-bar" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                                <label className="control-label-header" style={{ marginBottom: 0 }}>Interactive Live Preview (Page 1)</label>
                                <span style={{ fontSize: '0.65rem', color: '#8b5cf6', fontWeight: 'bold' }}>Updates Dynamically</span>
                            </div>
                            <div className="preview-box-container">
                                {previewLoading ? (
                                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem', color: '#a78bfa' }}>
                                        <RotateCw className="spin" size={24} />
                                        <span style={{ fontSize: '0.75rem', fontWeight: 'bold' }}>Rendering PDF page structure...</span>
                                    </div>
                                ) : previewData ? (
                                    <div className="preview-stage-wrapper">
                                        <img 
                                            src={previewData.dataUrl} 
                                            alt="PDF visual page 1 preview" 
                                            className="preview-pdf-base-img"
                                        />
                                        
                                        {/* Watermark Text Layer overlay */}
                                        {watermarkType === 'text' && watermarkText.trim() && (
                                            <div style={{
                                                position: 'absolute',
                                                top: '50%',
                                                left: '50%',
                                                transform: `translate(-50%, -50%) rotate(${watermarkRotation}deg)`,
                                                color: watermarkColor,
                                                opacity: watermarkOpacity,
                                                fontSize: `${watermarkSize * 0.4}px`,
                                                fontFamily: watermarkFont === 'TimesRoman' ? 'Times New Roman, serif' : (watermarkFont === 'Courier' ? 'Courier New, monospace' : 'Arial, Helvetica, sans-serif'),
                                                whiteSpace: 'nowrap',
                                                pointerEvents: 'none',
                                                fontWeight: 'bold',
                                                textAlign: 'center',
                                                zIndex: 10,
                                                lineHeight: 1,
                                                 maxWidth: '90%',
                                                 overflow: 'hidden',
                                                 textOverflow: 'ellipsis'
                                            }}>
                                                {watermarkText}
                                            </div>
                                        )}

                                        {/* Watermark Logo Image overlay */}
                                        {watermarkType === 'image' && imagePreviewUrl && (
                                            <img 
                                                src={imagePreviewUrl} 
                                                alt="Watermark stamp overlay" 
                                                style={{
                                                    position: 'absolute',
                                                    top: '50%',
                                                    left: '50%',
                                                    transform: `translate(-50%, -50%) scale(${watermarkImageScale})`,
                                                    opacity: watermarkImageOpacity,
                                                    pointerEvents: 'none',
                                                    maxWidth: '80%',
                                                    maxHeight: '80%',
                                                    zIndex: 10
                                                }}
                                            />
                                        )}

                                        {/* Page Numbering overlay layer */}
                                        {addPageNumbers && (
                                            <div style={getPreviewNumberStyle(pageNumberPosition)}>
                                                {getPreviewNumberText()}
                                            </div>
                                        )}
                                    </div>
                                ) : (
                                    <div style={{ color: '#94a3b8', fontSize: '0.75rem', fontWeight: 'bold' }}>
                                        Failed to generate preview image
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {files.length > 0 && (
                        <div className="queue-section">
                            <div className="section-subtitle-bar" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem', width: '100%' }}>
                                <label className="control-label-header" style={{ marginBottom: 0 }}>Target Documents List</label>
                                <span style={{ fontSize: '0.65rem', color: '#94a3b8', fontWeight: 'bold' }}>{files.length} Document(s) Loaded</span>
                            </div>
                            <div className="file-list">
                                {files.map((file) => (
                                    <div key={file.id} className="file-item-card ready" style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', alignItems: 'stretch', borderLeftColor: '#8b5cf6' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', width: '100%' }}>
                                            <div className="file-icon" style={{ background: '#f5f3ff', color: '#8b5cf6' }}>
                                                <FileText size={18} />
                                            </div>
                                            
                                            <div className="file-info" style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flex: 1, overflow: 'hidden' }}>
                                                <div className="file-details" style={{ minWidth: 0, flex: 1 }}>
                                                    <p className="file-name" style={{ fontSize: '0.8rem', fontWeight: 700, color: '#1e293b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', margin: '0 0 0.1rem 0' }}>{file.name}</p>
                                                    <p className="file-meta" style={{ fontSize: '0.68rem', color: '#64748b', margin: 0 }}>{file.pageCount} Pages • {(file.size / 1024 / 1024).toFixed(2)} MB • PDF</p>
                                                </div>
                                            </div>

                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                                                <button 
                                                    onClick={() => removeFile(file.id)} 
                                                    className="btn-remove-file"
                                                    style={{ color: '#94a3b8', background: 'none', border: 'none', padding: '6px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                                >
                                                    <X size={16} />
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                {files.length > 0 && (
                    <aside className="merge-sidebar">
                        <div className="status-card" style={{ borderLeftColor: '#8b5cf6', paddingBottom: '2rem' }}>
                            <div style={{ display: 'flex', borderBottom: '1px solid #f1f5f9', marginBottom: '1.25rem' }}>
                                <button 
                                    onClick={() => setActiveTab('watermark')}
                                    style={{ flex: 1, padding: '0.5rem 0', background: 'none', border: 'none', borderBottom: activeTab === 'watermark' ? '2px solid #8b5cf6' : 'none', color: activeTab === 'watermark' ? '#8b5cf6' : '#64748b', fontSize: '0.75rem', fontWeight: '800', textTransform: 'uppercase', cursor: 'pointer' }}
                                >
                                    Watermark
                                </button>
                                <button 
                                    onClick={() => setActiveTab('numbering')}
                                    style={{ flex: 1, padding: '0.5rem 0', background: 'none', border: 'none', borderBottom: activeTab === 'numbering' ? '2px solid #8b5cf6' : 'none', color: activeTab === 'numbering' ? '#8b5cf6' : '#64748b', fontSize: '0.75rem', fontWeight: '800', textTransform: 'uppercase', cursor: 'pointer' }}
                                >
                                    Page Numbers
                                </button>
                            </div>

                             {activeTab === 'watermark' && (
                                <div>
                                    <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
                                        <button 
                                            onClick={() => setWatermarkType('text')}
                                            style={{ flex: 1, padding: '0.4rem', fontSize: '0.7rem', fontWeight: 'bold', background: watermarkType === 'text' ? '#f5f3ff' : 'white', border: `1px solid ${watermarkType === 'text' ? '#8b5cf6' : '#e2e8f0'}`, color: watermarkType === 'text' ? '#8b5cf6' : '#64748b', cursor: 'pointer', borderRadius: 0 }}
                                        >
                                            Text Watermark
                                        </button>
                                        <button 
                                            onClick={() => setWatermarkType('image')}
                                            style={{ flex: 1, padding: '0.4rem', fontSize: '0.7rem', fontWeight: 'bold', background: watermarkType === 'image' ? '#f5f3ff' : 'white', border: `1px solid ${watermarkType === 'image' ? '#8b5cf6' : '#e2e8f0'}`, color: watermarkType === 'image' ? '#8b5cf6' : '#64748b', cursor: 'pointer', borderRadius: 0 }}
                                        >
                                            Image Logo
                                        </button>
                                    </div>

                                    {watermarkType === 'text' ? (
                                        <div className="sidebar-settings-grid">
                                            <div className="control-group">
                                                <label className="control-label-header" style={{ marginBottom: '0.4rem', display: 'block', fontSize: '0.7rem', color: '#64748b', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.03em' }}>Watermark Text</label>
                                                <input 
                                                    type="text" 
                                                    value={watermarkText} 
                                                    onChange={(e) => setWatermarkText(e.target.value)} 
                                                    placeholder="e.g. CONFIDENTIAL" 
                                                    className="soft-input-studio"
                                                />
                                            </div>

                                            <div className="control-group">
                                                <label className="control-label-header" style={{ marginBottom: '0.4rem', display: 'block', fontSize: '0.7rem', color: '#64748b', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.03em' }}>Font Family</label>
                                                <select value={watermarkFont} onChange={(e) => setWatermarkFont(e.target.value)} className="soft-input-studio" style={{ padding: '0.55rem', cursor: 'pointer' }}>
                                                    <option value="Helvetica">Helvetica (Standard)</option>
                                                    <option value="TimesRoman">Times New Roman</option>
                                                    <option value="Courier">Courier Monospace</option>
                                                </select>
                                            </div>

                                            <div className="control-group">
                                                <label className="control-label-header" style={{ marginBottom: '0.4rem', display: 'block', fontSize: '0.7rem', color: '#64748b', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.03em' }}>Font Size</label>
                                                <input 
                                                    type="number" 
                                                    value={watermarkSize} 
                                                    onChange={(e) => setWatermarkSize(Math.max(8, parseInt(e.target.value, 10) || 12))} 
                                                    className="soft-input-studio"
                                                />
                                            </div>

                                            <div className="control-group">
                                                <label className="control-label-header" style={{ marginBottom: '0.4rem', display: 'block', fontSize: '0.7rem', color: '#64748b', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.03em' }}>Font Color</label>
                                                <div style={{ display: 'flex', gap: '0.35rem' }}>
                                                    <input 
                                                        type="color" 
                                                        value={watermarkColor} 
                                                        onChange={(e) => setWatermarkColor(e.target.value)} 
                                                        style={{ border: '1px solid #e2e8f0', width: '32px', height: '32px', padding: '2px', cursor: 'pointer', background: 'white', flexShrink: 0 }}
                                                    />
                                                    <input 
                                                        type="text" 
                                                        value={watermarkColor} 
                                                        onChange={(e) => setWatermarkColor(e.target.value)} 
                                                        className="soft-input-studio"
                                                        style={{ textTransform: 'uppercase' }}
                                                    />
                                                </div>
                                            </div>

                                            <div className="control-group wm-full-width">
                                                <label className="control-label-header" style={{ marginBottom: '0.4rem', display: 'block', fontSize: '0.7rem', color: '#64748b', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.03em' }}>Rotation Angle ({watermarkRotation}°)</label>
                                                <input 
                                                    type="range" 
                                                    min="-180" 
                                                    max="180" 
                                                    value={watermarkRotation} 
                                                    onChange={(e) => setWatermarkRotation(parseInt(e.target.value, 10))}
                                                    style={{ width: '100%', accentColor: '#8b5cf6' }}
                                                />
                                            </div>

                                            <div className="control-group wm-full-width">
                                                <label className="control-label-header" style={{ marginBottom: '0.4rem', display: 'block', fontSize: '0.7rem', color: '#64748b', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.03em' }}>Opacity ({Math.round(watermarkOpacity * 100)}%)</label>
                                                <input 
                                                    type="range" 
                                                    min="0.05" 
                                                    max="1.0" 
                                                    step="0.05"
                                                    value={watermarkOpacity} 
                                                    onChange={(e) => setWatermarkOpacity(parseFloat(e.target.value))}
                                                    style={{ width: '100%', accentColor: '#8b5cf6' }}
                                                />
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="sidebar-settings-grid">
                                            <div className="control-group wm-full-width">
                                                <label className="control-label-header" style={{ marginBottom: '0.4rem', display: 'block', fontSize: '0.7rem', color: '#64748b', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.03em' }}>Upload Logo Image</label>
                                                <div 
                                                    onClick={() => imageInputRef.current.click()}
                                                    style={{ border: '1px dashed #cbd5e1', padding: '1rem', textAlign: 'center', cursor: 'pointer', background: '#f8fafc', transition: 'border-color 0.2s' }}
                                                >
                                                    <input type="file" ref={imageInputRef} onChange={handleImageSelect} accept="image/png, image/jpeg" style={{ display: 'none' }} />
                                                    {imageWatermark ? (
                                                        <span style={{ fontSize: '0.75rem', fontWeight: 'bold', color: '#8b5cf6' }}>{imageWatermark.name}</span>
                                                    ) : (
                                                        <span style={{ fontSize: '0.72rem', color: '#64748b' }}>Select PNG or JPEG image</span>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="control-group wm-full-width">
                                                <label className="control-label-header" style={{ marginBottom: '0.4rem', display: 'block', fontSize: '0.7rem', color: '#64748b', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.03em' }}>Image Scale Factor ({watermarkImageScale}x)</label>
                                                <input 
                                                    type="range" 
                                                    min="0.1" 
                                                    max="2.5" 
                                                    step="0.05"
                                                    value={watermarkImageScale} 
                                                    onChange={(e) => setWatermarkImageScale(parseFloat(e.target.value))}
                                                    style={{ width: '100%', accentColor: '#8b5cf6' }}
                                                />
                                            </div>

                                            <div className="control-group wm-full-width">
                                                <label className="control-label-header" style={{ marginBottom: '0.4rem', display: 'block', fontSize: '0.7rem', color: '#64748b', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.03em' }}>Opacity ({Math.round(watermarkImageOpacity * 100)}%)</label>
                                                <input 
                                                    type="range" 
                                                    min="0.05" 
                                                    max="1.0" 
                                                    step="0.05"
                                                    value={watermarkImageOpacity} 
                                                    onChange={(e) => setWatermarkImageOpacity(parseFloat(e.target.value))}
                                                    style={{ width: '100%', accentColor: '#8b5cf6' }}
                                                />
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}

                            {activeTab === 'numbering' && (
                                <div>
                                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.78rem', color: '#1e293b', fontWeight: 'bold', cursor: 'pointer', marginBottom: '1.25rem' }}>
                                        <input 
                                            type="checkbox" 
                                            checked={addPageNumbers} 
                                            onChange={(e) => setAddPageNumbers(e.target.checked)} 
                                            style={{ width: '15px', height: '15px', accentColor: '#8b5cf6' }}
                                        />
                                        Enable Dynamic Page Numbers
                                    </label>

                                    {addPageNumbers && (
                                        <div className="sidebar-settings-grid">
                                            <div className="control-group">
                                                <label className="control-label-header" style={{ marginBottom: '0.4rem', display: 'block', fontSize: '0.7rem', color: '#64748b', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.03em' }}>Corner Position</label>
                                                <select value={pageNumberPosition} onChange={(e) => setPageNumberPosition(e.target.value)} className="soft-input-studio" style={{ padding: '0.55rem', cursor: 'pointer' }}>
                                                    <option>Bottom Center</option>
                                                    <option>Bottom Right</option>
                                                    <option>Bottom Left</option>
                                                    <option>Top Center</option>
                                                    <option>Top Right</option>
                                                    <option>Top Left</option>
                                                </select>
                                            </div>

                                            <div className="control-group">
                                                <label className="control-label-header" style={{ marginBottom: '0.4rem', display: 'block', fontSize: '0.7rem', color: '#64748b', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.03em' }}>Number Format</label>
                                                <select value={pageNumberFormat} onChange={(e) => setPageNumberFormat(e.target.value)} className="soft-input-studio" style={{ padding: '0.55rem', cursor: 'pointer' }}>
                                                    <option>Page X of Y</option>
                                                    <option>Page 0X of 0Y</option>
                                                    <option>X / Y</option>
                                                    <option>0X / 0Y</option>
                                                    <option>X</option>
                                                    <option>0X</option>
                                                </select>
                                            </div>

                                            <div className="control-group">
                                                <label className="control-label-header" style={{ marginBottom: '0.4rem', display: 'block', fontSize: '0.7rem', color: '#64748b', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.03em' }}>Font Size</label>
                                                <input 
                                                    type="number" 
                                                    value={pageNumberSize} 
                                                    onChange={(e) => setPageNumberSize(Math.max(6, parseInt(e.target.value, 10) || 8))} 
                                                    className="soft-input-studio"
                                                />
                                            </div>

                                            <div className="control-group">
                                                <label className="control-label-header" style={{ marginBottom: '0.4rem', display: 'block', fontSize: '0.7rem', color: '#64748b', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.03em' }}>Starting Page</label>
                                                <input 
                                                    type="number" 
                                                    value={pageNumberStart} 
                                                    onChange={(e) => setPageNumberStart(Math.max(1, parseInt(e.target.value, 10) || 1))} 
                                                    className="soft-input-studio"
                                                />
                                            </div>

                                            <div className="control-group">
                                                <label className="control-label-header" style={{ marginBottom: '0.4rem', display: 'block', fontSize: '0.7rem', color: '#64748b', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.03em' }}>Text Color</label>
                                                <div style={{ display: 'flex', gap: '0.35rem' }}>
                                                    <input 
                                                        type="color" 
                                                        value={pageNumberColor} 
                                                        onChange={(e) => setPageNumberColor(e.target.value)} 
                                                        style={{ border: '1px solid #e2e8f0', width: '32px', height: '32px', padding: '2px', cursor: 'pointer', background: 'white', flexShrink: 0 }}
                                                    />
                                                    <input 
                                                        type="text" 
                                                        value={pageNumberColor} 
                                                        onChange={(e) => setPageNumberColor(e.target.value)} 
                                                        className="soft-input-studio"
                                                        style={{ textTransform: 'uppercase' }}
                                                    />
                                                </div>
                                            </div>

                                            <div className="control-group" style={{ display: 'flex', alignItems: 'center' }}>
                                                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.78rem', color: '#1e293b', fontWeight: 'bold', cursor: 'pointer' }}>
                                                    <input 
                                                        type="checkbox" 
                                                        checked={addNumberBorder} 
                                                        onChange={(e) => setAddNumberBorder(e.target.checked)} 
                                                        style={{ width: '15px', height: '15px', accentColor: '#8b5cf6' }}
                                                    />
                                                    Draw Border Box around Number
                                                </label>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Bottom config row */}
                            <div className="sidebar-settings-grid" style={{ marginTop: '1.25rem', borderTop: '1px solid #f1f5f9', paddingTop: '1rem' }}>
                                <div className="control-group">
                                    <label className="control-label-header" style={{ marginBottom: '0.4rem', display: 'block', fontSize: '0.7rem', color: '#64748b', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.03em' }}>Apply To Pages</label>
                                    <input 
                                        type="text" 
                                        value={pageRange} 
                                        onChange={(e) => setPageRange(e.target.value)} 
                                        placeholder="all, odd, even, or 1-5" 
                                        className="soft-input-studio"
                                    />
                                    <span style={{ fontSize: '0.58rem', color: '#94a3b8', fontWeight: 'bold', display: 'block', marginTop: '0.15rem' }}>e.g. 1-3, 5, 7, odd, even</span>
                                </div>

                                <div className="control-group">
                                    <label className="control-label-header" style={{ marginBottom: '0.4rem', display: 'block', fontSize: '0.7rem', color: '#64748b', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.03em' }}>Output Filename</label>
                                    <div style={{ display: 'flex', alignItems: 'center' }}>
                                        <input 
                                            type="text" 
                                            value={outputName} 
                                            onChange={(e) => setOutputName(e.target.value)} 
                                            placeholder="Enter filename..." 
                                            className="soft-input-studio"
                                        />
                                        <span style={{ marginLeft: '0.35rem', fontSize: '0.75rem', color: '#64748b', fontWeight: 'bold', flexShrink: 0 }}>
                                            {files.length > 1 ? '.zip' : '.pdf'}
                                        </span>
                                    </div>
                                </div>
                            </div>

                            <button 
                                className="btn-split-primary"
                                onClick={handleApplyWatermark}
                                disabled={processing || files.length === 0}
                                style={{ marginTop: '1.25rem' }}
                            >
                                {processing ? (
                                    <RotateCw className="spin" size={16} />
                                ) : (
                                    <><Type size={16} /> Apply & Download</>
                                )}
                            </button>
                        </div>
                    </aside>
                )}
            </div>

            {loading && createPortal(
                <div style={{ position: 'fixed', inset: 0, background: 'rgba(255,255,255,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100000 }}>
                    <RotateCw className="spin" size={24} style={{ color: '#8b5cf6' }} />
                </div>,
                document.body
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

            {/* Processing Modal Overlay */}
            {processing && createPortal(
                <div className="upload-progress-overlay">
                    <div className="upload-progress-card" style={{ borderColor: 'rgba(139, 92, 246, 0.15)' }}>
                        <div className="premium-loader-spinner">
                            <div className="spinner-outer-ring" style={{ borderTopColor: '#8b5cf6' }}></div>
                            <div className="spinner-inner-ring" style={{ borderBottomColor: '#a78bfa' }}></div>
                            <div className="spinner-pulse-center" style={{ background: '#f5f3ff', color: '#8b5cf6' }}>
                                <Type size={22} />
                            </div>
                        </div>

                        <h3>Processing Layout</h3>
                        <p className="progress-status-msg">{processStatus}</p>

                        <div className="premium-progress-wrapper">
                            <div className="progress-bar-container">
                                <div className="progress-bar-fill" style={{ width: `${processProgress}%`, background: 'linear-gradient(90deg, #8b5cf6 0%, #a78bfa 100%)' }}>
                                    <div className="progress-bar-glow-tip"></div>
                                </div>
                            </div>
                            <div className="progress-metrics-row" style={{ marginTop: '0.5rem' }}>
                                <span className="progress-percentage-label" style={{ color: '#8b5cf6' }}>{processProgress}%</span>
                                <span className="estimated-time-label">Client-Side Process</span>
                            </div>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            <style>{`
                .pdf-watermark-container {
                    padding-top: 1.5rem;
                }
                .merge-layout-grid {
                    display: grid;
                    grid-template-columns: 1fr;
                    gap: 1.5rem;
                    margin-top: 1.5rem;
                }
                @media (min-width: 1024px) {
                    .merge-layout-grid.has-files {
                        grid-template-columns: 1fr 310px;
                    }
                }
                .merge-main {
                    display: flex;
                    flex-direction: column;
                    gap: 1.25rem;
                }
                .dropzone {
                    border: 2px dashed #c4b5fd;
                    padding: 1.75rem 2rem;
                    text-align: center;
                    background: linear-gradient(135deg, #faf5ff 0%, #f5f3ff 50%, #ede9fe 100%);
                    cursor: pointer;
                    transition: all 0.35s cubic-bezier(0.4, 0, 0.2, 1);
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    border-radius: 16px;
                    box-shadow: 0 4px 24px rgba(139, 92, 246, 0.06);
                    position: relative;
                    overflow: hidden;
                }
                .dropzone::before {
                    content: '';
                    position: absolute;
                    inset: 0;
                    background: radial-gradient(circle at 30% 40%, rgba(139, 92, 246, 0.06) 0%, transparent 60%),
                                radial-gradient(circle at 70% 60%, rgba(59, 130, 246, 0.04) 0%, transparent 50%);
                    pointer-events: none;
                }
                .dropzone:hover {
                    border-color: #8b5cf6;
                    background: linear-gradient(135deg, #f5f3ff 0%, #ede9fe 50%, #e0e7ff 100%);
                    box-shadow: 0 12px 32px rgba(139, 92, 246, 0.12);
                    transform: translateY(-2px);
                }
                .dropzone h3 {
                    font-size: 1.05rem;
                    font-weight: 850;
                    margin: 0 0 0.3rem 0;
                    color: #1e293b;
                    position: relative;
                    z-index: 1;
                }
                .dropzone p {
                    font-size: 0.78rem;
                    color: #64748b;
                    margin: 0;
                    max-width: 340px;
                    line-height: 1.5;
                    position: relative;
                    z-index: 1;
                }

                /* Hero icon in dropzone */
                .wm-dropzone-hero {
                    position: relative;
                    width: 64px;
                    height: 64px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    margin-bottom: 1rem;
                    z-index: 1;
                }
                .wm-dropzone-glow {
                    position: absolute;
                    inset: -8px;
                    border-radius: 50%;
                    background: radial-gradient(circle, rgba(139, 92, 246, 0.15), transparent 70%);
                    animation: wm-glow-pulse 2.5s ease-in-out infinite;
                }
                .wm-dropzone-icon {
                    width: 56px;
                    height: 56px;
                    border-radius: 50px;
                    background: linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%);
                    color: white;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    box-shadow: 0 8px 24px rgba(139, 92, 246, 0.35);
                    transition: transform 0.3s ease;
                }
                .dropzone:hover .wm-dropzone-icon {
                    transform: scale(1.08);
                }
                @keyframes wm-glow-pulse {
                    0%, 100% { transform: scale(1); opacity: 0.6; }
                    50% { transform: scale(1.2); opacity: 1; }
                }

                /* Trust badge */
                .wm-trust-badge {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 0.5rem;
                    padding: 0.55rem 1rem;
                    background: linear-gradient(135deg, #ecfdf5, #d1fae5);
                    border: 1px solid #a7f3d0;
                    border-radius: 0px;
                    color: #047857;
                    font-size: 0.72rem;
                    font-weight: 700;
                    width: fit-content;
                    margin: 0 auto;
                }

                /* Feature cards upgrade */
                .wm-feature-card {
                    border-radius: 0px !important;
                    border: 1px solid rgba(0,0,0,0.04) !important;
                    padding: 1.15rem !important;
                    background: white !important;
                    box-shadow: 0 2px 12px rgba(0,0,0,0.03) !important;
                    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1) !important;
                    display: flex !important;
                    flex-direction: row !important;
                    align-items: flex-start !important;
                    text-align: left !important;
                    gap: 0.85rem !important;
                }
                .wm-feature-card:hover {
                    transform: translateY(-3px) !important;
                    box-shadow: 0 8px 28px rgba(139, 92, 246, 0.08) !important;
                    border-color: rgba(139, 92, 246, 0.12) !important;
                }
                .wm-feature-icon {
                    width: 42px;
                    height: 42px;
                    min-width: 42px;
                    border-radius: 100px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    flex-shrink: 0;
                }
                .wm-feature-card h4 {
                    font-size: 0.82rem;
                    font-weight: 800;
                    margin: 0 0 0.2rem 0;
                    color: #1e293b;
                }
                .wm-feature-card p {
                    font-size: 0.7rem;
                    color: #64748b;
                    line-height: 1.5;
                    margin: 0;
                }

                .dropzone.compact {
                    padding: 0.85rem;
                    flex-direction: row;
                    align-items: center;
                    justify-content: center;
                    gap: 0.85rem;
                    border: 2px dashed #a78bfa;
                    background: #f5f3ff;
                    box-shadow: 0 4px 12px rgba(139, 92, 246, 0.03);
                    border-radius: 0px;
                }
                .dropzone.compact:hover {
                    background: #e0e7ff;
                    border-color: #8b5cf6;
                    box-shadow: 0 6px 18px rgba(139, 92, 246, 0.08);
                }
                .dropzone.compact .upload-icon-box {
                    width: 24px;
                    height: 24px;
                    margin-bottom: 0;
                }
                .dropzone.compact h3 {
                    font-size: 0.85rem;
                    font-weight: 800;
                    color: #6d28d9;
                    margin: 0;
                }
                .dropzone.compact p {
                    display: none;
                }
                .dropzone.compact::before {
                    display: none;
                }
                .upload-icon-box {
                    width: 40px;
                    height: 40px;
                    border-radius: 0px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    margin-bottom: 0;
                    transition: all 0.3s ease;
                }
                .dropzone h3 { font-size: 0.95rem; font-weight: 800; margin: 0 0 0.15rem 0; color: #1e293b; }
                .dropzone p { font-size: 0.75rem; color: #64748b; margin: 0; }
                .queue-section {
                    margin-top: 0.5rem;
                }
                .file-list { 
                    display: flex; 
                    flex-direction: column; 
                    gap: 0.75rem; 
                    width: 100%;
                }
                .file-item-card {
                    background: white;
                    border: 1px solid #e2e8f0;
                    border-left: 4px solid #8b5cf6;
                    border-radius: 0px;
                    padding: 0.75rem 0.85rem;
                    box-shadow: 0 2px 8px rgba(0,0,0,0.02);
                    box-sizing: border-box;
                    transition: box-shadow 0.2s ease;
                }
                .file-item-card:hover {
                    box-shadow: 0 4px 16px rgba(139, 92, 246, 0.06);
                }
                .file-icon { 
                    padding: 6px; 
                    border-radius: 0px; 
                    display: flex; 
                    align-items: center; 
                    justify-content: center; 
                }
                .btn-remove-file:hover { 
                    color: #ef4444 !important; 
                    background: #fee2e2; 
                }

                .soft-input-studio {
                    border: 1px solid #e2e8f0;
                    background: #f8fafc;
                    padding: 0.55rem 0.75rem;
                    font-size: 0.8rem;
                    font-weight: 700;
                    color: #0f172a;
                    width: 100%;
                    outline: none;
                    transition: all 0.2s ease;
                    border-radius: 0px;
                    box-sizing: border-box;
                }
                .soft-input-studio:focus {
                    border-color: #8b5cf6;
                    background: white;
                    box-shadow: 0 0 0 3px rgba(139, 92, 246, 0.08);
                }

                .btn-split-primary {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 0.65rem;
                    height: 48px;
                    padding: 0 1.5rem;
                    background: linear-gradient(135deg, #8b5cf6 0%, #7c3aed 50%, #6d28d9 100%);
                    color: white;
                    border: none;
                    font-size: 0.85rem;
                    font-weight: 800;
                    letter-spacing: 0.03em;
                    text-transform: uppercase;
                    cursor: pointer;
                    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
                    width: 100%;
                    box-shadow: 0 4px 15px rgba(139, 92, 246, 0.3);
                    position: relative;
                    overflow: hidden;
                    border-radius: 0px;
                }
                .btn-split-primary:hover:not(:disabled) {
                    background: linear-gradient(135deg, #6d28d9 0%, #4c1d95 100%);
                    box-shadow: 0 6px 20px rgba(139, 92, 246, 0.5);
                    transform: translateY(-1px);
                }
                .btn-split-primary:active:not(:disabled) {
                    transform: translateY(1px);
                    box-shadow: 0 2px 10px rgba(139, 92, 246, 0.25);
                }
                .btn-split-primary:disabled {
                    background: #cbd5e1;
                    color: #94a3b8;
                    cursor: not-allowed;
                    box-shadow: none;
                }

                /* Sidebar card */
                .status-card {
                    background: white;
                    border-radius: 0px;
                    padding: 1.25rem 1.5rem;
                    box-shadow: 0 4px 20px rgba(0,0,0,0.04);
                    border: 1px solid rgba(0,0,0,0.05);
                    border-left: 4px solid #8b5cf6;
                    position: sticky;
                    top: 1rem;
                }
                .status-card h4 { font-size: 0.95rem; font-weight: 900; margin: 0 0 1.25rem 0; color: #1e293b; }
                .summary-row {
                    display: flex;
                    justify-content: space-between;
                    font-size: 0.75rem;
                    color: #64748b;
                    margin-bottom: 0.5rem;
                    font-weight: 600;
                }
                .summary-row strong { color: #1e293b; }

                /* Live Preview Area */
                .preview-section {
                    background: white;
                    border: 1px solid rgba(0,0,0,0.05);
                    border-radius: 0px;
                    padding: 1.25rem;
                    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.03);
                }
                .preview-box-container {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    background: #0f172a;
                    background-image: radial-gradient(rgba(139, 92, 246, 0.08) 1px, transparent 1px);
                    background-size: 20px 20px;
                    border: 1px solid rgba(139, 92, 246, 0.1);
                    border-radius: 0px;
                    min-height: 400px;
                    position: relative;
                    padding: 1.5rem;
                    box-sizing: border-box;
                    overflow: hidden;
                }
                .preview-stage-wrapper {
                    position: relative;
                    display: inline-block;
                    max-width: 100%;
                    box-shadow: 0 12px 32px rgba(0,0,0,0.4);
                    border-radius: 0px;
                    overflow: hidden;
                }
                .preview-pdf-base-img {
                    max-width: 100%;
                    max-height: 380px;
                    display: block;
                    border: 1px solid rgba(255,255,255,0.08);
                    user-select: none;
                    pointer-events: none;
                }

                /* Processing Overlay Modal */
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
                    border: 1px solid rgba(139, 92, 246, 0.15);
                    padding: 2.5rem 2rem;
                    width: 100%;
                    max-width: 400px;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    text-align: center;
                    box-shadow: 0 25px 50px -12px rgba(139, 92, 246, 0.12), 0 0 40px rgba(255, 255, 255, 0.6) inset;
                    border-radius: 0;
                    position: relative;
                    overflow: hidden;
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
                    border: 3px solid rgba(139, 92, 246, 0.1);
                    border-top: 3px solid #8b5cf6;
                    border-radius: 50%;
                    animation: spin 1.2s cubic-bezier(0.5, 0.1, 0.4, 0.9) infinite;
                }
                .spinner-inner-ring {
                    position: absolute;
                    inset: 6px;
                    border: 2px dashed rgba(139, 92, 246, 0.2);
                    border-bottom: 2px solid #a78bfa;
                    border-radius: 50%;
                    animation: spin-reverse 2s linear infinite;
                }
                .spinner-pulse-center {
                    width: 44px;
                    height: 44px;
                    background: #f5f3ff;
                    color: #8b5cf6;
                    border-radius: 50%;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    box-shadow: 0 0 15px rgba(139, 92, 246, 0.25);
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
                    0%, 100% { transform: scale(1); box-shadow: 0 0 15px rgba(139, 92, 246, 0.25); }
                    50% { transform: scale(1.05); box-shadow: 0 0 25px rgba(139, 92, 246, 0.4); }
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
                    font-size: 1.1rem;
                    font-weight: 900;
                    font-family: monospace;
                }
                .estimated-time-label {
                    color: #94a3b8;
                }

                .sidebar-settings-grid {
                    display: flex;
                    flex-direction: column;
                    gap: 0.85rem;
                }
                .wm-full-width {
                    grid-column: span 2;
                }
                @media (min-width: 768px) and (max-width: 1023px) {
                    .sidebar-settings-grid {
                        display: grid;
                        grid-template-columns: repeat(2, 1fr);
                        align-items: start;
                        gap: 1rem;
                    }
                }

                @media (max-width: 768px) {
                    .pdf-watermark-container {
                        padding-top: 0 !important;
                        padding-left: 0.5rem !important;
                        padding-right: 0.5rem !important;
                        overflow-x: hidden;
                    }
                    .merge-layout-grid {
                        gap: 0.85rem;
                        margin-top: 0.85rem !important;
                    }
                    .merge-main {
                        gap: 0.75rem !important;
                    }
                    .merge-sidebar {
                        width: 100%;
                        max-width: 100%;
                        overflow-x: hidden;
                    }

                    /* Preview area mobile scaling */
                    .preview-section {
                        padding: 0.75rem !important;
                    }
                    .preview-box-container {
                        padding: 0.5rem !important;
                        min-height: 220px !important;
                    }
                    .preview-pdf-base-img {
                        max-height: 200px !important;
                    }
                    .section-subtitle-bar {
                        margin-bottom: 0.35rem !important;
                    }
                    .section-subtitle-bar .control-label-header {
                        font-size: 0.75rem !important;
                    }

                    /* Header bar mobile */
                    .compact-header-row {
                        padding: 0.55rem 0.75rem !important;
                        margin-bottom: 0.5rem !important;
                        margin-left: -0.5rem;
                        margin-right: -0.5rem;
                        width: auto;
                        border-left: none !important;
                        border-right: none !important;
                        border-top: none !important;
                        border-inline-start: none !important;
                    }
                    .btn-back-compact, .btn-clear-compact {
                        width: 28px !important;
                        height: 28px !important;
                    }
                    .btn-back-compact svg, .btn-clear-compact svg {
                        width: 14px;
                        height: 14px;
                    }
                    .studio-title {
                        font-size: 0.85rem;
                    }

                    /* Dropzone mobile */
                    .dropzone {
                        padding: 1rem 0.75rem;
                    }
                    .dropzone.compact {
                        padding: 0.6rem !important;
                    }
                    .dropzone.compact p {
                        display: none;
                    }

                    /* File list mobile */
                    .queue-section {
                        margin-top: 0.5rem;
                    }
                    .file-list {
                        max-height: 130px;
                        overflow-y: auto;
                        border: 1px solid #f1f5f9;
                        padding: 4px;
                        gap: 4px;
                        background: #fafafb;
                    }
                    .file-item-card {
                        padding: 0.45rem 0.55rem;
                        gap: 0.35rem;
                    }
                    .file-icon {
                        padding: 4px !important;
                    }
                    .file-icon svg {
                        width: 14px;
                        height: 14px;
                    }
                    .btn-remove-file svg {
                        width: 14px;
                        height: 14px;
                    }
                    .file-name {
                        font-size: 0.72rem;
                    }
                    .file-meta {
                        font-size: 0.58rem;
                    }

                    /* Sidebar card mobile */
                    .status-card {
                        position: static;
                        margin-top: 0;
                        padding: 0.85rem 0.75rem !important;
                        border-left: none !important;
                        border-top: 3px solid #8b5cf6 !important;
                    }
                    .sidebar-settings-grid {
                        display: grid !important;
                        grid-template-columns: repeat(2, 1fr) !important;
                        gap: 0.6rem 0.5rem;
                        align-items: start;
                    }
                    .wm-full-width {
                        grid-column: span 2;
                    }
                    .control-label-header {
                        font-size: 0.62rem !important;
                    }
                    .soft-input-studio {
                        font-size: 0.72rem !important;
                        padding: 0.4rem 0.5rem !important;
                    }

                    /* Action button mobile */
                    .btn-split-primary {
                        height: 42px !important;
                        font-size: 0.76rem !important;
                    }
                }
            `}</style>
        </main>
    );
};

export default PdfWatermark;
