import SEO from '../../components/SEO';
import React, { useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { 
    Upload, FileText, Download, 
    X, RotateCw, ChevronLeft, 
    AlertCircle, Plus, Image as ImageIcon,
    Check, Split, Sparkles, LayoutGrid
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import * as pdfjsLib from 'pdfjs-dist';
import JSZip from 'jszip';

// Set up PDF.js worker
pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://unpkg.com/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';

const PageImageCard = ({ page, isSelected, onToggle, onDownloadSingle, format }) => {
    const formattedIndex = String(page.pageNumber).padStart(2, '0');

    return (
        <div 
            className={`pdf-page-card ${isSelected ? 'selected' : ''}`}
            onClick={() => onToggle(page.pageNumber)}
        >
            <div className="card-header">
                <div className={`page-checkbox ${isSelected ? 'checked' : ''}`}>
                    {isSelected && <Check size={10} strokeWidth={4} />}
                </div>
            </div>

            <div className="thumbnail-container">
                <img 
                    src={page.thumbnail} 
                    alt={`Page ${page.pageNumber}`} 
                    className="page-thumbnail-img" 
                    loading="lazy"
                />
            </div>

            <div className="card-footer-action">
                <p className="page-label">Page {formattedIndex}</p>
                <button 
                    onClick={(e) => {
                        e.stopPropagation();
                        onDownloadSingle(page.pageNumber);
                    }}
                    className="btn-quick-download"
                    title="Download this page image"
                >
                    <Download size={12} /> Save .{format}
                </button>
            </div>
        </div>
    );
};

const PdfToImg = () => {
    const navigate = useNavigate();
    const [file, setFile] = useState(null);
    const [pages, setPages] = useState([]);
    const [selectedPages, setSelectedPages] = useState(new Set());
    const [format, setFormat] = useState('png'); // png or jpeg
    const [quality, setQuality] = useState('2'); // 1 = 1x, 2 = 2x, 3 = 3x quality
    const [outputName, setOutputName] = useState('');
    const [loading, setLoading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [loadingStatus, setLoadingStatus] = useState('');
    const [totalPages, setTotalPages] = useState(0);
    const [processing, setProcessing] = useState(false);
    const [error, setError] = useState(null);
    const [success, setSuccess] = useState(null);
    const fileInputRef = useRef(null);

    const handleFileChange = async (e) => {
        const selectedFile = e.target.files[0];
        if (!selectedFile || selectedFile.type !== 'application/pdf') {
            setError("Please select a valid PDF file.");
            return;
        }
        await loadPdf(selectedFile);
    };

    const loadPdf = async (selectedFile) => {
        setLoading(true);
        setUploadProgress(5);
        setLoadingStatus('Reading PDF metadata...');
        setError(null);
        setSuccess(null);
        setFile(selectedFile);
        setPages([]);
        setSelectedPages(new Set());
        setOutputName(selectedFile.name.replace('.pdf', '') + '_images');

        try {
            const arrayBuffer = await selectedFile.arrayBuffer();
            const data = new Uint8Array(arrayBuffer);
            const loadingTask = pdfjsLib.getDocument({ data });
            const pdf = await loadingTask.promise;

            setTotalPages(pdf.numPages);
            setUploadProgress(10);
            setLoadingStatus(`Preparing to extract ${pdf.numPages} pages...`);

            const sessionPrefix = Math.random().toString(36).substring(2, 9);

            for (let i = 1; i <= pdf.numPages; i++) {
                const page = await pdf.getPage(i);
                const viewport = page.getViewport({ scale: 2.5 });
                const canvas = document.createElement('canvas');
                const context = canvas.getContext('2d');
                canvas.height = viewport.height;
                canvas.width = viewport.width;

                context.fillStyle = '#ffffff';
                context.fillRect(0, 0, canvas.width, canvas.height);

                await page.render({ canvasContext: context, viewport }).promise;
                
                const pageObj = {
                    id: `page-${sessionPrefix}-${i}`,
                    pageNumber: i,
                    thumbnail: canvas.toDataURL('image/webp', 0.8),
                    width: viewport.width,
                    height: viewport.height
                };

                setPages(prev => [...prev, pageObj]);
                setUploadProgress(Math.round(10 + (i / pdf.numPages) * 90));
                setLoadingStatus(`Rendering page ${i} of ${pdf.numPages}...`);
            }
            setSelectedPages(new Set(Array.from({ length: pdf.numPages }, (_, i) => i + 1)));
            setUploadProgress(100);
            setLoadingStatus('Finalizing workspace...');
            await new Promise(resolve => setTimeout(resolve, 400));
        } catch (err) {
            console.error("PDF.js Load Error:", err);
            setError(`Failed to load PDF: ${err.message || "Unknown error"}`);
            setFile(null);
            setPages([]);
        } finally {
            setLoading(false);
        }
    };

    const togglePageSelection = (pageNum) => {
        setSelectedPages(prev => {
            const next = new Set(prev);
            if (next.has(pageNum)) {
                next.delete(pageNum);
            } else {
                next.add(pageNum);
            }
            return next;
        });
    };

    const selectAll = () => {
        setSelectedPages(new Set(Array.from({ length: pages.length }, (_, i) => i + 1)));
    };

    const deselectAll = () => {
        setSelectedPages(new Set());
    };

    const invertSelection = () => {
        const next = new Set();
        for (let i = 1; i <= pages.length; i++) {
            if (!selectedPages.has(i)) {
                next.add(i);
            }
        }
        setSelectedPages(next);
    };

    const renderPageToImageBlob = async (pageNum, renderScale) => {
        const arrayBuffer = await file.arrayBuffer();
        const data = new Uint8Array(arrayBuffer);
        const pdf = await pdfjsLib.getDocument({ data }).promise;
        const page = await pdf.getPage(pageNum);
        
        const viewport = page.getViewport({ scale: parseFloat(renderScale) });
        const canvas = document.createElement('canvas');
        canvas.height = viewport.height;
        canvas.width = viewport.width;
        
        const context = canvas.getContext('2d');
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, canvas.width, canvas.height);
        
        await page.render({ canvasContext: context, viewport }).promise;
        
        return new Promise((resolve) => {
            canvas.toBlob((blob) => {
                resolve(blob);
            }, format === 'png' ? 'image/png' : 'image/jpeg', 0.95);
        });
    };

    const handleDownloadSingle = async (pageNum) => {
        setProcessing(true);
        setError(null);
        setSuccess(null);

        try {
            const blob = await renderPageToImageBlob(pageNum, quality);
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            const fileBaseName = outputName.trim() || 'image';
            link.download = `${fileBaseName}_page_${pageNum}.${format}`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
            
            setSuccess(`Downloaded Page ${pageNum} successfully!`);
            setTimeout(() => setSuccess(null), 3000);
        } catch (err) {
            console.error("Single Download Error:", err);
            setError("Failed to convert page to image.");
        } finally {
            setProcessing(false);
        }
    };

    const handleConvertAndZip = async (onlySelected = true) => {
        const targets = onlySelected 
            ? Array.from(selectedPages).sort((a, b) => a - b)
            : Array.from({ length: pages.length }, (_, i) => i + 1);

        if (targets.length === 0) {
            setError("Please select at least one page to convert.");
            return;
        }

        setProcessing(true);
        setError(null);
        setSuccess(null);

        try {
            const zip = new JSZip();
            const fileBaseName = outputName.trim() || 'extracted_images';
            
            for (const pageNum of targets) {
                const imgBlob = await renderPageToImageBlob(pageNum, quality);
                const fileExt = format === 'png' ? 'png' : 'jpg';
                zip.file(`${fileBaseName}_page_${String(pageNum).padStart(3, '0')}.${fileExt}`, imgBlob);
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

            setSuccess(`Successfully converted ${targets.length} pages into a ZIP!`);
            setTimeout(() => setSuccess(null), 3000);
        } catch (err) {
            console.error("ZIP Conversion Error:", err);
            setError("Failed to export pages. Make sure the file is not protected.");
        } finally {
            setProcessing(false);
        }
    };

    const reset = () => {
        setFile(null);
        setPages([]);
        setSelectedPages(new Set());
        setOutputName('');
        setError(null);
        setSuccess(null);
    };

    return (
        <main className="container pop-in" style={{ paddingBottom: '4rem', paddingTop: '1rem' }}>
            <SEO title="Convert PDF to JPG/PNG Images Online" description="Convert PDF to JPG/PNG Images Online quickly and securely right in your browser. No installation required. Free tools by Noteground." />
            <div className="compact-header-row" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', background: 'white', padding: '0.75rem 1.25rem', border: '1px solid #e2e8f0', borderInlineStart: '4px solid #f43f5e', boxShadow: '0 4px 12px rgba(0,0,0,0.02)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <button onClick={() => navigate('/workspace')} style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#475569', fontWeight: '800', fontSize: '0.75rem', background: '#f1f5f9', border: 'none', padding: '0.45rem 0.85rem', borderRadius: 0, cursor: 'pointer', transition: 'all 0.2s' }} className="btn-back-compact">
                        <ChevronLeft size={14} /> Back
                    </button>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div style={{ background: '#ffe4e6', color: '#f43f5e', padding: '0.35rem', borderRadius: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <ImageIcon size={16} />
                        </div>
                        <h2 style={{ fontSize: '1.05rem', fontWeight: '900', color: '#1e293b', margin: 0 }}>PDF to Image Studio</h2>
                    </div>
                </div>
                {file && <button onClick={reset} style={{ color: '#ef4444', fontSize: '0.75rem', fontWeight: '800', background: 'none', border: 'none', cursor: 'pointer' }}>Start Over</button>}
            </div>

            <div className={`merge-layout-grid ${file ? 'has-files' : ''}`}>
                <div className="merge-main">
                    {!file ? (
                        <div 
                            onClick={() => fileInputRef.current.click()}
                            className="dropzone"
                        >
                            <input type="file" ref={fileInputRef} onChange={handleFileChange} accept="application/pdf" style={{ display: 'none' }} />
                            <div className="upload-icon-box">
                                <Plus size={24} />
                            </div>
                            <h3>Add PDF File</h3>
                            <p>Click to browse or drag and drop your PDF</p>
                        </div>
                    ) : (
                        <div className="split-workspace-container">
                            <div className="split-grid-toolbar">
                                <div className="toolbar-details">
                                    <h3>Select Pages</h3>
                                    <p>Selected {selectedPages.size} of {pages.length} pages</p>
                                </div>
                                <div className="toolbar-actions">
                                    <button onClick={selectAll} className="btn-toolbar-sec">Select All</button>
                                    <button onClick={deselectAll} className="btn-toolbar-sec">Deselect All</button>
                                    <button onClick={invertSelection} className="btn-toolbar-sec">Invert</button>
                                </div>
                            </div>

                            <div className="split-workspace">
                                {loading ? (
                                    <div className="loader-container">
                                        <RotateCw className="spin" size={32} />
                                        <p>Preparing document pages...</p>
                                    </div>
                                ) : (
                                    <div className="split-grid">
                                        {pages.map((page) => (
                                            <PageImageCard 
                                                key={page.id} 
                                                page={page} 
                                                isSelected={selectedPages.has(page.pageNumber)}
                                                onToggle={togglePageSelection}
                                                onDownloadSingle={handleDownloadSingle}
                                                format={format}
                                            />
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>

                {file && pages.length > 0 && (
                    <aside className="merge-sidebar">
                        <div className="status-card">
                            <h4>Conversion Settings</h4>
                            
                            <div className="control-group" style={{ marginBottom: '1.25rem' }}>
                                <label className="control-label-header">Image Format</label>
                                <div style={{ display: 'flex', gap: '0.4rem' }}>
                                    <button 
                                        onClick={() => setFormat('png')} 
                                        className={`btn-toggle-option ${format === 'png' ? 'active' : ''}`}
                                    >
                                        PNG (Lossless)
                                    </button>
                                    <button 
                                        onClick={() => setFormat('jpeg')} 
                                        className={`btn-toggle-option ${format === 'jpeg' ? 'active' : ''}`}
                                    >
                                        JPEG (Compressed)
                                    </button>
                                </div>
                            </div>

                            <div className="control-group" style={{ marginBottom: '1.25rem' }}>
                                <label className="control-label-header">Resolution / Scale</label>
                                <div style={{ display: 'flex', gap: '0.35rem' }}>
                                    {[
                                        { val: '1', label: '1x (Web)' },
                                        { val: '2', label: '2x (HD)' },
                                        { val: '3', label: '3x (UHD)' }
                                    ].map((opt) => (
                                        <button 
                                            key={opt.val}
                                            onClick={() => setQuality(opt.val)} 
                                            className={`btn-toggle-option ${quality === opt.val ? 'active' : ''}`}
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
                                    <span style={{ marginLeft: '0.5rem', fontSize: '0.75rem', fontWeight: 'bold', color: '#64748b' }}>.{format}/.zip</span>
                                </div>
                            </div>

                            <div className="split-actions-container">
                                <button 
                                    className="btn-split-primary"
                                    onClick={() => handleConvertAndZip(true)}
                                    disabled={processing || selectedPages.size === 0}
                                    style={{ background: '#f43f5e', border: 'none', color: 'white', borderRadius: 0 }}
                                >
                                    {processing ? (
                                        <RotateCw className="spin" size={16} />
                                    ) : (
                                        <><Download size={16} /> Download Selected (ZIP)</>
                                    )}
                                </button>

                                <button 
                                    className="btn-split-secondary"
                                    onClick={() => handleConvertAndZip(false)}
                                    disabled={processing}
                                    style={{ borderRadius: 0 }}
                                >
                                    {processing ? (
                                        <RotateCw className="spin" size={16} />
                                    ) : (
                                        <><LayoutGrid size={16} /> Convert All Pages (ZIP)</>
                                    )}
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
                                        <Upload size={20} className="pulse-icon animate-pulse" />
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
                                    <div className={`step-item ${uploadProgress > 10 ? 'completed' : 'active'}`}>
                                        <span className="step-bullet">{uploadProgress > 10 ? '✓' : '↻'}</span>
                                        <span className="step-text">Reading PDF metadata</span>
                                    </div>
                                    <div className={`step-item ${uploadProgress >= 100 ? 'completed' : (uploadProgress > 10 ? 'active' : 'pending')}`}>
                                        <span className="step-bullet">{uploadProgress >= 100 ? '✓' : (uploadProgress > 10 ? '↻' : '●')}</span>
                                        <span className="step-text">Extracting sequential page previews</span>
                                    </div>
                                    <div className={`step-item ${uploadProgress >= 100 ? 'active' : 'pending'}`}>
                                        <span className="step-bullet">●</span>
                                        <span className="step-text">Rendering layout workspace</span>
                                    </div>
                                </div>
                            </motion.div>
                        </motion.div>
                    )}
                </AnimatePresence>,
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

                .split-workspace {
                    background: radial-gradient(circle at 50% 50%, #0f172a 0%, #020617 100%);
                    background-image: 
                        linear-gradient(rgba(244, 63, 94, 0.04) 1.5px, transparent 1.5px),
                        linear-gradient(90deg, rgba(244, 63, 94, 0.04) 1.5px, transparent 1.5px);
                    background-size: 24px 24px;
                    padding: 1.5rem;
                    height: 500px;
                    overflow-y: auto;
                    border: 1px solid rgba(255, 255, 255, 0.05);
                    border-radius: 0;
                    box-sizing: border-box;
                    box-shadow: inset 0 8px 32px rgba(0, 0, 0, 0.4);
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

                .loader-container {
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    color: white;
                    min-height: 30vh;
                    gap: 1rem;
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
                .toolbar-actions { display: flex; gap: 0.5rem; }
                .btn-toolbar-sec {
                    background: #f8fafc;
                    border: 1px solid #cbd5e1;
                    padding: 0.4rem 0.75rem;
                    font-size: 0.7rem;
                    font-weight: 700;
                    color: #475569;
                    cursor: pointer;
                    transition: all 0.2s;
                    border-radius: 0;
                }
                .btn-toolbar-sec:hover {
                    background: #ffe4e6;
                    border-color: #f43f5e;
                    color: #f43f5e;
                }

                .split-grid {
                    display: grid;
                    grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
                    gap: 1.25rem;
                }

                .pdf-page-card {
                    background: white;
                    cursor: pointer;
                    border: 1px solid rgba(0, 0, 0, 0.08);
                    border-radius: 0;
                    display: flex;
                    flex-direction: column;
                    position: relative;
                    transition: transform 0.25s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.25s cubic-bezier(0.16, 1, 0.3, 1), border-color 0.25s;
                    box-shadow: 0 4px 12px rgba(0,0,0,0.03);
                    overflow: hidden;
                }
                .pdf-page-card:hover {
                    transform: translateY(-6px);
                    box-shadow: 0 16px 36px rgba(0, 0, 0, 0.25);
                    border-color: #cbd5e1;
                }
                .pdf-page-card.selected {
                    box-shadow: 0 12px 30px rgba(244, 63, 94, 0.22);
                    border: 2px solid #f43f5e;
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
                
                .page-checkbox {
                    position: absolute;
                    top: 8px;
                    right: 8px;
                    width: 18px;
                    height: 18px;
                    border-radius: 0;
                    border: 1.5px solid #cbd5e1;
                    background: rgba(255, 255, 255, 0.9);
                    backdrop-filter: blur(4px);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    color: white;
                    transition: all 0.2s;
                    z-index: 25;
                    cursor: pointer;
                }
                .page-checkbox.checked {
                    background: #f43f5e;
                    border-color: #f43f5e;
                }

                .thumbnail-container {
                    flex: 1;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    background: #f8fafc;
                    padding: 1rem;
                    aspect-ratio: 1 / 1.25;
                    position: relative;
                    overflow: hidden;
                    cursor: pointer;
                    border-bottom: 1px solid rgba(0, 0, 0, 0.03);
                }
                .page-thumbnail-img {
                    max-width: 90%;
                    max-height: 90%;
                    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.12);
                    border: 1px solid rgba(0, 0, 0, 0.05);
                    display: block;
                    transition: transform 0.3s cubic-bezier(0.16, 1, 0.3, 1);
                }
                .pdf-page-card:hover .page-thumbnail-img {
                    transform: scale(1.03);
                }

                .card-footer-action {
                    background: white;
                    padding: 0.5rem 0.6rem;
                    display: flex;
                    flex-direction: row;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.5rem;
                    border-top: 1px solid rgba(0, 0, 0, 0.04);
                    z-index: 11;
                }
                .page-label {
                    color: #475569;
                    font-weight: 700;
                    font-size: 0.72rem;
                    margin: 0;
                    text-transform: uppercase;
                    letter-spacing: 0.05em;
                }
                .btn-quick-download {
                    border: 1px solid rgba(244, 63, 94, 0.08);
                    border-radius: 0;
                    padding: 0.35rem 0.65rem;
                    font-size: 0.7rem;
                    font-weight: 700;
                    background: rgba(244, 63, 94, 0.04);
                    color: #f43f5e;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 4px;
                    transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
                    cursor: pointer;
                }
                .btn-quick-download:hover {
                    background: #f43f5e;
                    border-color: #f43f5e;
                    color: white;
                    box-shadow: 0 4px 10px rgba(244, 63, 94, 0.15);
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
                    flex: 1;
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
                    box-sizing: border-box;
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
                    .toolbar-actions {
                        width: 100%;
                        justify-content: space-between;
                    }
                    .btn-toolbar-sec {
                        flex: 1;
                        text-align: center;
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

export default PdfToImg;
