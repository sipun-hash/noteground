import SEO from '../../components/SEO';
import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
    Upload, FileText, Download, 
    X, RotateCw, ChevronLeft, 
    AlertCircle, Plus, FileImage,
    ArrowLeft, ArrowRight, Trash2, Combine, LayoutGrid
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PDFDocument } from 'pdf-lib';

const ImageSortCard = ({ imgObj, index, isFirst, isLast, onMove, onRemove }) => {
    const formattedIndex = String(index + 1).padStart(2, '0');

    return (
        <div className="pdf-page-card image-card">
            <div className="card-header">
                <div className="page-badge">{formattedIndex}</div>
                <button 
                    onClick={() => onRemove(index)}
                    className="btn-card-remove"
                    title="Remove image"
                >
                    <Trash2 size={12} />
                </button>
            </div>

            <div className="thumbnail-container">
                <img 
                    src={imgObj.preview} 
                    alt={`Uploaded ${index + 1}`} 
                    className="page-thumbnail-img"
                />
            </div>

            <div className="card-footer-action-reorder">
                <button 
                    disabled={isFirst}
                    onClick={() => onMove(index, 'left')}
                    className="btn-reorder-arrow"
                    title="Move Left"
                >
                    <ArrowLeft size={12} />
                </button>
                <span style={{ fontSize: '0.65rem', fontWeight: '800', color: '#64748b' }}>Sort</span>
                <button 
                    disabled={isLast}
                    onClick={() => onMove(index, 'right')}
                    className="btn-reorder-arrow"
                    title="Move Right"
                >
                    <ArrowRight size={12} />
                </button>
            </div>
        </div>
    );
};

const ImgToPdf = () => {
    const navigate = useNavigate();
    const [images, setImages] = useState([]);
    const [pageSize, setPageSize] = useState('fit'); // fit, a4, letter
    const [orientation, setOrientation] = useState('auto'); // auto, portrait, landscape
    const [margin, setMargin] = useState('none'); // none, small, medium
    const [outputName, setOutputName] = useState('images_converted');
    const [processing, setProcessing] = useState(false);
    const [error, setError] = useState(null);
    const [success, setSuccess] = useState(null);
    const fileInputRef = useRef(null);

    const handleFileSelect = (e) => {
        const selectedFiles = Array.from(e.target.files);
        const imageFiles = selectedFiles.filter(f => f.type.startsWith('image/'));
        
        if (imageFiles.length === 0) {
            setError("Please select valid image files (PNG, JPEG, WEBP, etc.).");
            return;
        }

        const newImages = imageFiles.map(file => ({
            file,
            preview: URL.createObjectURL(file)
        }));

        setImages(prev => [...prev, ...newImages]);
        setError(null);
    };

    const handleMove = (index, direction) => {
        const newImages = [...images];
        const targetIndex = direction === 'left' ? index - 1 : index + 1;
        
        if (targetIndex >= 0 && targetIndex < images.length) {
            const temp = newImages[index];
            newImages[index] = newImages[targetIndex];
            newImages[targetIndex] = temp;
            setImages(newImages);
        }
    };

    const handleRemove = (index) => {
        const target = images[index];
        if (target) {
            URL.revokeObjectURL(target.preview);
        }
        setImages(prev => prev.filter((_, i) => i !== index));
    };

    const handleGeneratePdf = async () => {
        if (images.length === 0) return;
        
        setProcessing(true);
        setError(null);
        setSuccess(null);
        
        try {
            const pdfDoc = await PDFDocument.create();
            
            for (const imgObj of images) {
                const imgElement = new Image();
                imgElement.src = imgObj.preview;
                await new Promise((resolve, reject) => {
                    imgElement.onload = resolve;
                    imgElement.onerror = reject;
                });
                
                const canvas = document.createElement('canvas');
                canvas.width = imgElement.width;
                canvas.height = imgElement.height;
                const ctx = canvas.getContext('2d');
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.drawImage(imgElement, 0, 0);
                
                const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.9);
                const base64Data = jpegDataUrl.split(',')[1];
                const imageBytes = Uint8Array.from(atob(base64Data), c => c.charCodeAt(0));
                
                const embeddedImage = await pdfDoc.embedJpg(imageBytes);
                
                let pageWidth = embeddedImage.width;
                let pageHeight = embeddedImage.height;
                
                if (pageSize === 'a4') {
                    pageWidth = 595.28;
                    pageHeight = 841.89;
                } else if (pageSize === 'letter') {
                    pageWidth = 612;
                    pageHeight = 792;
                }

                if (pageSize !== 'fit') {
                    const isLandscapeImg = embeddedImage.width > embeddedImage.height;
                    const forceLandscape = orientation === 'landscape' || (orientation === 'auto' && isLandscapeImg);
                    const forcePortrait = orientation === 'portrait' || (orientation === 'auto' && !isLandscapeImg);

                    if ((forceLandscape && pageWidth < pageHeight) || (forcePortrait && pageWidth > pageHeight)) {
                        const temp = pageWidth;
                        pageWidth = pageHeight;
                        pageHeight = temp;
                    }
                }
                
                const page = pdfDoc.addPage([pageWidth, pageHeight]);
                
                const m = margin === 'small' ? 12 : margin === 'medium' ? 24 : 0;
                const availableWidth = pageWidth - 2 * m;
                const availableHeight = pageHeight - 2 * m;
                
                const scale = Math.min(availableWidth / embeddedImage.width, availableHeight / embeddedImage.height);
                const drawWidth = embeddedImage.width * scale;
                const drawHeight = embeddedImage.height * scale;
                
                const x = m + (availableWidth - drawWidth) / 2;
                const y = m + (availableHeight - drawHeight) / 2;
                
                page.drawImage(embeddedImage, {
                    x,
                    y,
                    width: drawWidth,
                    height: drawHeight
                });
            }
            
            const pdfBytes = await pdfDoc.save();
            const blob = new Blob([pdfBytes], { type: 'application/pdf' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            const finalName = `${outputName.trim() || 'images_converted'}.pdf`;
            link.download = finalName;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
            
            setSuccess("Successfully compiled images into a PDF!");
            setTimeout(() => setSuccess(null), 3000);
        } catch (err) {
            console.error("PDF Compiling Error:", err);
            setError("Failed to generate PDF. Make sure your images are valid.");
        } finally {
            setProcessing(false);
        }
    };

    const reset = () => {
        images.forEach(img => URL.revokeObjectURL(img.preview));
        setImages([]);
        setError(null);
        setSuccess(null);
    };

    return (
        <main className="container pop-in" style={{ paddingBottom: '4rem', paddingTop: '1rem' }}>
            <SEO title="Convert Images (JPG/PNG) to PDF Online" description="Convert Images (JPG/PNG) to PDF Online quickly and securely right in your browser. No installation required. Free tools by Noteground." />
            <div className="compact-header-row" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', background: 'white', padding: '0.75rem 1.25rem', border: '1px solid #e2e8f0', borderInlineStart: '4px solid #f43f5e', boxShadow: '0 4px 12px rgba(0,0,0,0.02)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <button onClick={() => navigate('/workspace')} style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#475569', fontWeight: '800', fontSize: '0.75rem', background: '#f1f5f9', border: 'none', padding: '0.45rem 0.85rem', borderRadius: 0, cursor: 'pointer', transition: 'all 0.2s' }} className="btn-back-compact">
                        <ChevronLeft size={14} /> Back
                    </button>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div style={{ background: '#ffe4e6', color: '#f43f5e', padding: '0.35rem', borderRadius: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <FileImage size={16} />
                        </div>
                        <h2 style={{ fontSize: '1.05rem', fontWeight: '900', color: '#1e293b', margin: 0 }}>Image to PDF Studio</h2>
                    </div>
                </div>
                {images.length > 0 && <button onClick={reset} style={{ color: '#ef4444', fontSize: '0.75rem', fontWeight: '800', background: 'none', border: 'none', cursor: 'pointer' }}>Clear All</button>}
            </div>

            <div className={`merge-layout-grid ${images.length > 0 ? 'has-files' : ''}`}>
                <div className="merge-main">
                    <div 
                        onClick={() => fileInputRef.current.click()}
                        className="dropzone"
                        style={{ height: images.length > 0 ? '110px' : '160px' }}
                    >
                        <input type="file" ref={fileInputRef} onChange={handleFileSelect} multiple accept="image/*" style={{ display: 'none' }} />
                        <div className="upload-icon-box">
                            <Plus size={24} />
                        </div>
                        <h3>Add Images</h3>
                        <p>Click to upload or drag & drop images (PNG, JPG, WEBP)</p>
                    </div>

                    {images.length > 0 && (
                        <div style={{ marginTop: '1.5rem' }}>
                            <div className="split-grid-toolbar">
                                <div className="toolbar-details">
                                    <h3>Image Sequence</h3>
                                    <p>{images.length} images uploaded. Adjust layout sequence.</p>
                                </div>
                            </div>

                            <div className="split-workspace">
                                <div className="split-grid">
                                    {images.map((imgObj, index) => (
                                        <ImageSortCard 
                                            key={index}
                                            imgObj={imgObj}
                                            index={index}
                                            isFirst={index === 0}
                                            isLast={index === images.length - 1}
                                            onMove={handleMove}
                                            onRemove={handleRemove}
                                        />
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                {images.length > 0 && (
                    <aside className="merge-sidebar">
                        <div className="status-card">
                            <h4>Page Layout</h4>
                            
                            <div className="control-group" style={{ marginBottom: '1.25rem' }}>
                                <label className="control-label-header">Page Size</label>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                                    {[
                                        { val: 'fit', label: 'Fit Image' },
                                        { val: 'a4', label: 'A4 Page' },
                                        { val: 'letter', label: 'Letter' }
                                    ].map((opt) => (
                                        <button 
                                            key={opt.val}
                                            onClick={() => setPageSize(opt.val)} 
                                            className={`btn-toggle-option ${pageSize === opt.val ? 'active' : ''}`}
                                            style={{ flex: '1 1 45%', padding: '0.45rem 0' }}
                                        >
                                            {opt.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {pageSize !== 'fit' && (
                                <div className="control-group" style={{ marginBottom: '1.25rem' }}>
                                    <label className="control-label-header">Orientation</label>
                                    <div style={{ display: 'flex', gap: '0.35rem' }}>
                                        {[
                                            { val: 'auto', label: 'Auto' },
                                            { val: 'portrait', label: 'Portrait' },
                                            { val: 'landscape', label: 'Landscape' }
                                        ].map((opt) => (
                                            <button 
                                                key={opt.val}
                                                onClick={() => setOrientation(opt.val)} 
                                                className={`btn-toggle-option ${orientation === opt.val ? 'active' : ''}`}
                                                style={{ flex: 1, padding: '0.45rem 0' }}
                                            >
                                                {opt.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <div className="control-group" style={{ marginBottom: '1.25rem' }}>
                                <label className="control-label-header">Page Margin</label>
                                <div style={{ display: 'flex', gap: '0.35rem' }}>
                                    {[
                                        { val: 'none', label: 'None' },
                                        { val: 'small', label: 'Small' },
                                        { val: 'medium', label: 'Medium' }
                                    ].map((opt) => (
                                        <button 
                                            key={opt.val}
                                            onClick={() => setMargin(opt.val)} 
                                            className={`btn-toggle-option ${margin === opt.val ? 'active' : ''}`}
                                            style={{ flex: 1, padding: '0.45rem 0' }}
                                        >
                                            {opt.label}
                                        </button>
                                    ))}
                                </div>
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
                                        style={{ borderRadius: 0, padding: '0.55rem 0.75rem', fontWeight: 'bold' }}
                                    />
                                    <span style={{ marginLeft: '0.5rem', fontSize: '0.75rem', fontWeight: 'bold', color: '#64748b' }}>.pdf</span>
                                </div>
                            </div>

                            <div className="split-actions-container">
                                <button 
                                    className="btn-split-primary"
                                    onClick={handleGeneratePdf}
                                    disabled={processing}
                                    style={{ background: '#f43f5e', border: 'none', color: 'white', borderRadius: 0 }}
                                >
                                    {processing ? (
                                        <RotateCw className="spin" size={16} />
                                    ) : (
                                        <><Combine size={16} /> Generate PDF Document</>
                                    )}
                                </button>
                            </div>
                        </div>
                    </aside>
                )}
            </div>

            {error && (
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="error-toast">
                    <AlertCircle color="#ef4444" size={20} />
                    <span>{error}</span>
                    <button onClick={() => setError(null)} className="toast-close-btn"><X size={18} /></button>
                </motion.div>
            )}

            {success && (
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="success-toast">
                    <Check color="white" size={20} />
                    <span>{success}</span>
                </motion.div>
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

                .split-workspace {
                    background: #0f172a;
                    background-image: radial-gradient(#1e293b 2px, transparent 2px);
                    background-size: 24px 24px;
                    padding: 1.5rem;
                    height: 500px;
                    overflow-y: auto;
                    border: 1px solid rgba(255, 255, 255, 0.05);
                    border-radius: 0;
                    box-sizing: border-box;
                }

                /* Custom Scrollbar Styles for Dark Containers */
                .split-workspace::-webkit-scrollbar {
                    width: 8px;
                }
                .split-workspace::-webkit-scrollbar-track {
                    background: #090d16;
                    border-radius: 0;
                }
                .split-workspace::-webkit-scrollbar-thumb {
                    background: #334155;
                    border-radius: 0;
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
                    border-radius: 0;
                    display: flex;
                    flex-direction: column;
                    position: relative;
                    transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
                    box-shadow: 0 4px 12px rgba(0,0,0,0.03);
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
                    border-radius: 0;
                }
                
                .btn-card-remove {
                    background: rgba(15, 23, 42, 0.65);
                    backdrop-filter: blur(4px);
                    border: 1.5px solid white;
                    width: 20px;
                    height: 20px;
                    border-radius: 0;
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
                    padding-bottom: 2.2rem;
                    aspect-ratio: 1 / 1.4;
                }
                .page-thumbnail-img {
                    max-width: 100%;
                    max-height: 110px;
                    box-shadow: 0 4px 10px rgba(0,0,0,0.06);
                    display: block;
                    object-fit: contain;
                }

                .card-footer-action-reorder {
                    position: absolute;
                    bottom: 0.4rem;
                    left: 0.4rem;
                    right: 0.4rem;
                    z-index: 10;
                    background: #f8fafc;
                    border: 1px solid #cbd5e1;
                    border-radius: 0;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    padding: 0.15rem 0.35rem;
                    transition: all 0.2s;
                }
                .btn-reorder-arrow {
                    background: none;
                    border: none;
                    color: #475569;
                    cursor: pointer;
                    padding: 2px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    border-radius: 0;
                    transition: all 0.2s;
                }
                .btn-reorder-arrow:hover:not(:disabled) {
                    background: #ffe4e6;
                    color: #f43f5e;
                }
                .btn-reorder-arrow:disabled {
                    opacity: 0.3;
                    cursor: not-allowed;
                }

                .dropzone {
                    height: 160px;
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

                .split-actions-container {
                    margin-top: 1.5rem;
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

                .btn-split-primary {
                    background: #1c1c1eff;
                    color: white;
                }
                .btn-split-primary:hover:not(:disabled) {
                    background: #f43f5e;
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

                /* Toasts */
                .error-toast { 
                    position: fixed; 
                    bottom: 2rem; 
                    left: 50%; 
                    transform: translateX(-50%); 
                    background: white; 
                    padding: 1rem 2rem; 
                    border-radius: 0; 
                    box-shadow: 0 20px 40px rgba(0,0,0,0.1); 
                    display: flex; 
                    align-items: center; 
                    gap: 12px; 
                    z-index: 10000; 
                    border: 1px solid #fee2e2; 
                    border-left: 4px solid #ef4444; 
                }
                .success-toast {
                    position: fixed;
                    bottom: 2rem;
                    left: 50%;
                    transform: translateX(-50%);
                    color: white;
                    padding: 0.8rem 1.75rem;
                    border-radius: 0;
                    display: flex;
                    align-items: center;
                    gap: 10px;
                    z-index: 10000;
                    font-size: 0.85rem;
                    font-weight: 700;
                    box-shadow: 0 20px 40px rgba(0,0,0,0.15);
                    border-left: 4px solid #10b981;
                    background: #0f172a;
                }
                .toast-close-btn {
                    background: none;
                    border: none;
                    color: #94a3b8;
                    cursor: pointer;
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

export default ImgToPdf;
