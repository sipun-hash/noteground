import SEO from '../../components/SEO';
import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { 
    ChevronLeft, X, Upload, Lock, ShieldCheck, Eye, EyeOff, FileText, Check, AlertCircle, RotateCw, Key
} from 'lucide-react';
import JSZip from 'jszip';
import { encryptPDF } from '@pdfsmaller/pdf-encrypt';

const PdfProtect = () => {
    const navigate = useNavigate();
    const fileInputRef = useRef(null);
    const [files, setFiles] = useState([]);
    const [loading, setLoading] = useState(false);
    const [processing, setProcessing] = useState(false);
    const [processProgress, setProcessProgress] = useState(0);
    const [processStatus, setProcessStatus] = useState('');
    const [error, setError] = useState(null);
    const [success, setSuccess] = useState(null);

    // Form settings
    const [userPassword, setUserPassword] = useState('');
    const [ownerPassword, setOwnerPassword] = useState('');
    const [allowPrinting, setAllowPrinting] = useState(true);
    const [algorithm, setAlgorithm] = useState('AES-256');
    const [outputName, setOutputName] = useState('protected_documents');

    // Show/hide passwords
    const [showUserPass, setShowUserPass] = useState(false);
    const [showOwnerPass, setShowOwnerPass] = useState(false);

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
                
                newFiles.push({
                    id: Math.random().toString(36).substr(2, 9),
                    name: file.name,
                    size: file.size,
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

    const removeFile = (id) => {
        setFiles(prev => prev.filter(f => f.id !== id));
    };

    const handleClearAll = () => {
        setFiles([]);
        setUserPassword('');
        setOwnerPassword('');
    };

    const handleProcessProtect = async () => {
        if (files.length === 0) return;
        if (!userPassword.trim()) {
            setError("Document Open Password is required.");
            setTimeout(() => setError(null), 3000);
            return;
        }

        setProcessing(true);
        setProcessProgress(0);
        
        try {
            const protectedFilesData = [];
            let completed = 0;
            const total = files.length;

            for (const fileObj of files) {
                setProcessStatus(`Encrypting ${fileObj.name}...`);
                
                const encryptedBytes = await encryptPDF(fileObj.bytes, userPassword, {
                    ownerPassword: ownerPassword.trim() ? ownerPassword : undefined,
                    algorithm: algorithm,
                    allowPrinting: allowPrinting
                });

                protectedFilesData.push({
                    name: fileObj.name.replace(/\.[^/.]+$/, "") + "_protected.pdf",
                    bytes: encryptedBytes
                });

                completed++;
                setProcessProgress(Math.round((completed / total) * 100));
            }

            if (protectedFilesData.length === 1) {
                setProcessStatus('Downloading protected PDF...');
                const single = protectedFilesData[0];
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
                setProcessStatus('Zipping protected PDFs...');
                const zip = new JSZip();
                protectedFilesData.forEach(item => {
                    zip.file(item.name, item.bytes);
                });

                const zipBlob = await zip.generateAsync({ type: 'blob' });
                const url = URL.createObjectURL(zipBlob);
                const link = document.createElement('a');
                link.href = url;
                const finalZipName = outputName.trim()
                    ? outputName.trim().replace(/\.[^/.]+$/, "") + ".zip"
                    : 'protected_pdfs.zip';
                link.download = finalZipName;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
            }

            setSuccess("PDF encryption successfully applied!");
            setTimeout(() => setSuccess(null), 3000);
        } catch (err) {
            console.error("Encryption protection failed:", err);
            setError(`Encryption failure: ${err.message || 'System mismatch'}`);
        } finally {
            setProcessing(false);
        }
    };

    return (
        <main className="container pop-in pdf-protect-container" style={{ paddingBottom: '8rem' }}>
            <SEO title="Password Protect PDF – Secure PDF Files" description="Password Protect PDF – Secure PDF Files quickly and securely right in your browser. No installation required. Free tools by Noteground." />
            {/* Header */}
            <div className="compact-header-row" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'white', border: '1px solid #e2e8f0', borderInlineStart: '4px solid #6366f1', boxShadow: '0 4px 12px rgba(0,0,0,0.02)', borderRadius: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <button onClick={() => navigate('/workspace')} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#475569', background: '#f1f5f9', border: 'none', borderRadius: '50%', cursor: 'pointer', transition: 'all 0.2s' }} className="btn-back-compact" title="Back">
                        <ChevronLeft size={16} />
                    </button>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div style={{ background: '#e0e7ff', color: '#6366f1', borderRadius: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', width: '28px', height: '28px' }}>
                            <Lock size={16} />
                        </div>
                        <h1 className="studio-title">Protect PDF Studio</h1>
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
                        <div className="upload-icon-box" style={{ background: files.length > 0 ? '#6366f1' : '#e0e7ff', color: files.length > 0 ? 'white' : '#6366f1' }}>
                            <Upload size={files.length > 0 ? 16 : 24} />
                        </div>
                        <h3>{files.length > 0 ? 'Add More PDFs to Encrypt' : 'Select PDFs to Lock'}</h3>
                        <p>Upload files to add passwords and permission controls instantly client-side.</p>
                    </div>

                    {files.length === 0 && (
                        <div className="studio-info-section">
                            <div className="studio-info-header">
                                <h3>Secure & Restrict Access Privately</h3>
                                <p>Encrypt your sensitive PDF files locally inside your browser sandbox. Passwords are never sent to external networks.</p>
                            </div>
                            <div className="studio-features-grid">
                                <div className="studio-feature-card">
                                    <div className="feature-icon-wrapper" style={{ background: '#e0e7ff', color: '#6366f1' }}>
                                        <Key size={18} />
                                    </div>
                                    <h4>Access Passwords</h4>
                                    <p>Require a password to view or open documents, securing them from unauthorized access.</p>
                                </div>
                                <div className="studio-feature-card">
                                    <div className="feature-icon-wrapper" style={{ background: '#eff6ff', color: '#3b82f6' }}>
                                        <Lock size={18} />
                                    </div>
                                    <h4>Rights Protection</h4>
                                    <p>Selectively disable printing and lock modifications using administrative owner credentials.</p>
                                </div>
                                <div className="studio-feature-card">
                                    <div className="feature-icon-wrapper" style={{ background: '#ecfdf5', color: '#10b981' }}>
                                        <ShieldCheck size={18} strokeWidth={2.5} />
                                    </div>
                                    <h4>Modern Encryption</h4>
                                    <p>Encrypt document binaries using the advanced ISO standard AES-256 algorithm.</p>
                                </div>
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
                                    <div key={file.id} className="file-item-card ready" style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', alignItems: 'stretch', borderLeftColor: '#6366f1' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', width: '100%' }}>
                                            <div className="file-icon" style={{ background: '#e0e7ff', color: '#6366f1' }}>
                                                <FileText size={18} />
                                            </div>
                                            
                                            <div className="file-info" style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flex: 1, overflow: 'hidden' }}>
                                                <div className="file-details" style={{ minWidth: 0, flex: 1 }}>
                                                    <p className="file-name" style={{ fontSize: '0.8rem', fontWeight: 700, color: '#1e293b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', margin: '0 0 0.1rem 0' }}>{file.name}</p>
                                                    <p className="file-meta" style={{ fontSize: '0.68rem', color: '#64748b', margin: 0 }}>{(file.size / 1024 / 1024).toFixed(2)} MB • PDF</p>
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
                        <div className="status-card" style={{ borderLeftColor: '#6366f1' }}>
                            <h4>Protection Summary</h4>
                            
                            <div className="summary-row">
                                <span>Uploaded Files:</span>
                                <strong>{files.length}</strong>
                            </div>
                            <div className="summary-row" style={{ borderTop: '1px solid #f1f5f9', paddingTop: '0.5rem', marginTop: '0.5rem' }}>
                                <span>Total Payload Size:</span>
                                <strong>{(files.reduce((acc, f) => acc + f.size, 0) / 1024 / 1024).toFixed(2)} MB</strong>
                            </div>

                            {/* Settings fields container */}
                            <div className="sidebar-settings-grid" style={{ marginTop: '1.25rem' }}>
                                {/* Passwords Settings */}
                                <div className="control-group">
                                    <label className="control-label-header" style={{ marginBottom: '0.4rem', display: 'block', fontSize: '0.7rem', color: '#64748b', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.03em' }}>User Password (To Open)</label>
                                    <div style={{ display: 'flex', alignItems: 'center', position: 'relative' }}>
                                        <input 
                                            type={showUserPass ? "text" : "password"} 
                                            value={userPassword} 
                                            onChange={(e) => setUserPassword(e.target.value)} 
                                            placeholder="Enter password..." 
                                            className="soft-input-studio"
                                            style={{ paddingRight: '2.5rem' }}
                                        />
                                        <button 
                                            type="button"
                                            onClick={() => setShowUserPass(!showUserPass)}
                                            style={{ position: 'absolute', right: '0.75rem', background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                                        >
                                            {showUserPass ? <EyeOff size={16} /> : <Eye size={16} />}
                                        </button>
                                    </div>
                                </div>

                                <div className="control-group">
                                    <label className="control-label-header" style={{ marginBottom: '0.4rem', display: 'block', fontSize: '0.7rem', color: '#64748b', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.03em' }}>Owner Password (To Restrict)</label>
                                    <div style={{ display: 'flex', alignItems: 'center', position: 'relative' }}>
                                        <input 
                                            type={showOwnerPass ? "text" : "password"} 
                                            value={ownerPassword} 
                                            onChange={(e) => setOwnerPassword(e.target.value)} 
                                            placeholder="Optional master password..." 
                                            className="soft-input-studio"
                                            style={{ paddingRight: '2.5rem' }}
                                        />
                                        <button 
                                            type="button"
                                            onClick={() => setShowOwnerPass(!showOwnerPass)}
                                            style={{ position: 'absolute', right: '0.75rem', background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                                        >
                                            {showOwnerPass ? <EyeOff size={16} /> : <Eye size={16} />}
                                        </button>
                                    </div>
                                </div>

                                {/* Permissions configuration */}
                                <div className="control-group">
                                    <label className="control-label-header" style={{ marginBottom: '0.4rem', display: 'block', fontSize: '0.7rem', color: '#64748b', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.03em' }}>Document Restrictions</label>
                                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.78rem', color: '#1e293b', fontWeight: 'bold', cursor: 'pointer', margin: '0.5rem 0' }}>
                                        <input 
                                            type="checkbox" 
                                            checked={allowPrinting} 
                                            onChange={(e) => setAllowPrinting(e.target.checked)} 
                                            style={{ width: '15px', height: '15px', accentColor: '#6366f1' }}
                                        />
                                        Allow High-Quality Printing
                                    </label>
                                </div>

                                <div className="control-group">
                                    <label className="control-label-header" style={{ marginBottom: '0.4rem', display: 'block', fontSize: '0.7rem', color: '#64748b', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.03em' }}>Encryption Algorithm</label>
                                    <select 
                                        value={algorithm} 
                                        onChange={(e) => setAlgorithm(e.target.value)} 
                                        className="soft-input-studio"
                                        style={{ padding: '0.55rem', cursor: 'pointer' }}
                                    >
                                        <option value="AES-256">AES 256-bit (Recommended)</option>
                                        <option value="RC4">RC4 128-bit (Legacy compatibility)</option>
                                    </select>
                                </div>
                            </div>

                            <div className="control-group" style={{ marginTop: '1rem' }}>
                                <label className="control-label-header" style={{ marginBottom: '0.4rem', display: 'block', fontSize: '0.7rem', color: '#64748b', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.03em' }}>Output Filename</label>
                                <div style={{ display: 'flex', alignItems: 'center' }}>
                                    <input 
                                        type="text" 
                                        value={outputName} 
                                        onChange={(e) => setOutputName(e.target.value)} 
                                        placeholder="Enter filename..." 
                                        className="soft-input-studio"
                                    />
                                    <span style={{ marginLeft: '0.5rem', fontSize: '0.8rem', color: '#64748b', fontWeight: 'bold' }}>
                                        {files.length > 1 ? '.zip' : '.pdf'}
                                    </span>
                                </div>
                            </div>

                            <button 
                                className="btn-split-primary"
                                onClick={handleProcessProtect}
                                disabled={processing || files.length === 0 || !userPassword.trim()}
                                style={{ marginTop: '1.25rem' }}
                            >
                                {processing ? (
                                    <RotateCw className="spin" size={16} />
                                ) : (
                                    <><Lock size={16} /> Protect & Download</>
                                )}
                            </button>
                            {!userPassword.trim() && (
                                <p className="helper-text" style={{ color: '#ef4444', fontSize: '0.68rem', textAlign: 'center', marginTop: '0.5rem', fontWeight: 700 }}>
                                    Provide User Password to lock documents
                                </p>
                            )}
                        </div>
                    </aside>
                )}
            </div>

            {loading && createPortal(
                <div style={{ position: 'fixed', inset: 0, background: 'rgba(255,255,255,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100000 }}>
                    <RotateCw className="spin" size={24} style={{ color: '#6366f1' }} />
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
                    <div className="upload-progress-card" style={{ borderColor: 'rgba(99, 102, 241, 0.15)' }}>
                        <div className="premium-loader-spinner">
                            <div className="spinner-outer-ring" style={{ borderTopColor: '#6366f1' }}></div>
                            <div className="spinner-inner-ring" style={{ borderBottomColor: '#818cf8' }}></div>
                            <div className="spinner-pulse-center" style={{ background: '#e0e7ff', color: '#6366f1' }}>
                                <Lock size={22} />
                            </div>
                        </div>

                        <h3>Applying Protection</h3>
                        <p className="progress-status-msg">{processStatus}</p>

                        <div className="premium-progress-wrapper">
                            <div className="progress-bar-container">
                                <div className="progress-bar-fill" style={{ width: `${processProgress}%`, background: 'linear-gradient(90deg, #6366f1 0%, #818cf8 100%)' }}>
                                    <div className="progress-bar-glow-tip"></div>
                                </div>
                            </div>
                            <div className="progress-metrics-row" style={{ marginTop: '0.5rem' }}>
                                <span className="progress-percentage-label" style={{ color: '#6366f1' }}>{processProgress}%</span>
                                <span className="estimated-time-label">Client-Side Process</span>
                            </div>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            <style>{`
                .pdf-protect-container {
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
                        grid-template-columns: 1fr 280px;
                    }
                }
                .merge-main {
                    display: flex;
                    flex-direction: column;
                    gap: 1.25rem;
                }
                .dropzone {
                    border: 2px dashed #cbd5e1;
                    padding: 1.75rem 2rem;
                    text-align: center;
                    background: white;
                    cursor: pointer;
                    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    border-radius: 0;
                    box-shadow: 0 4px 20px rgba(99, 102, 241, 0.02);
                }
                .dropzone:hover {
                    border-color: #6366f1;
                    background: #f5f3ff;
                    box-shadow: 0 10px 25px rgba(99, 102, 241, 0.05);
                }
                .dropzone.compact {
                    padding: 0.85rem;
                    flex-direction: row;
                    align-items: center;
                    justify-content: center;
                    gap: 0.85rem;
                    border: 2px dashed #818cf8;
                    background: #f5f3ff;
                    box-shadow: 0 4px 12px rgba(99, 102, 241, 0.03);
                }
                .dropzone.compact:hover {
                    background: #e0e7ff;
                    border-color: #6366f1;
                    box-shadow: 0 6px 18px rgba(99, 102, 241, 0.08);
                }
                .dropzone.compact .upload-icon-box {
                    width: 24px;
                    height: 24px;
                    margin-bottom: 0;
                }
                .dropzone.compact h3 {
                    font-size: 0.85rem;
                    font-weight: 800;
                    color: #4f46e5;
                    margin: 0;
                }
                .dropzone.compact p {
                    display: none;
                }
                .upload-icon-box {
                    width: 40px;
                    height: 40px;
                    border-radius: 0;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    margin-bottom: 0.5rem;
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
                    border-left: 4px solid #6366f1;
                    border-radius: 0;
                    padding: 0.75rem 0.85rem;
                    box-shadow: 0 4px 12px rgba(0,0,0,0.02);
                    box-sizing: border-box;
                }
                .file-icon { 
                    padding: 6px; 
                    border-radius: 0; 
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
                    border-radius: 0;
                    box-sizing: border-box;
                }
                .soft-input-studio:focus {
                    border-color: #6366f1;
                    background: white;
                    box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.1);
                }

                .btn-split-primary {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 0.65rem;
                    height: 48px;
                    padding: 0 1.5rem;
                    background: linear-gradient(135deg, #6366f1 0%, #4f46e5 100%);
                    color: white;
                    border: none;
                    font-size: 0.85rem;
                    font-weight: 800;
                    letter-spacing: 0.03em;
                    text-transform: uppercase;
                    cursor: pointer;
                    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
                    width: 100%;
                    box-shadow: 0 4px 15px rgba(99, 102, 241, 0.35);
                    position: relative;
                    overflow: hidden;
                    border-radius: 0;
                }
                .btn-split-primary:hover:not(:disabled) {
                    background: linear-gradient(135deg, #4f46e5 0%, #3730a3 100%);
                    box-shadow: 0 6px 20px rgba(99, 102, 241, 0.5);
                    transform: translateY(-1px);
                }
                .btn-split-primary:active:not(:disabled) {
                    transform: translateY(1px);
                    box-shadow: 0 2px 10px rgba(99, 102, 241, 0.25);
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
                    border-radius: 0;
                    padding: 1.25rem 1.5rem;
                    box-shadow: 0 4px 12px rgba(0,0,0,0.03);
                    border: 1px solid #e2e8f0;
                    border-left: 4px solid #6366f1;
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
                    border: 1px solid rgba(99, 102, 241, 0.15);
                    padding: 2.5rem 2rem;
                    width: 100%;
                    max-width: 400px;
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    text-align: center;
                    box-shadow: 0 25px 50px -12px rgba(99, 102, 241, 0.12), 0 0 40px rgba(255, 255, 255, 0.6) inset;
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
                    border: 3px solid rgba(99, 102, 241, 0.1);
                    border-top: 3px solid #6366f1;
                    border-radius: 50%;
                    animation: spin 1.2s cubic-bezier(0.5, 0.1, 0.4, 0.9) infinite;
                }
                .spinner-inner-ring {
                    position: absolute;
                    inset: 6px;
                    border: 2px dashed rgba(99, 102, 241, 0.2);
                    border-bottom: 2px solid #818cf8;
                    border-radius: 50%;
                    animation: spin-reverse 2s linear infinite;
                }
                .spinner-pulse-center {
                    width: 44px;
                    height: 44px;
                    background: #e0e7ff;
                    color: #6366f1;
                    border-radius: 50%;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    box-shadow: 0 0 15px rgba(99, 102, 241, 0.25);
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
                    0%, 100% { transform: scale(1); box-shadow: 0 0 15px rgba(99, 102, 241, 0.25); }
                    50% { transform: scale(1.05); box-shadow: 0 0 25px rgba(99, 102, 241, 0.4); }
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
                @media (min-width: 768px) and (max-width: 1023px) {
                    .sidebar-settings-grid {
                        display: grid;
                        grid-template-columns: repeat(2, 1fr);
                        align-items: start;
                        gap: 1rem;
                    }
                }

                @media (max-width: 768px) {
                    .pdf-protect-container {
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
                    .section-subtitle-bar {
                        margin-bottom: 0.35rem !important;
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
                        border-top: 3px solid #6366f1 !important;
                    }
                    .status-card h4 {
                        font-size: 0.85rem;
                        margin-bottom: 0.85rem !important;
                    }
                    .sidebar-settings-grid {
                        display: grid !important;
                        grid-template-columns: repeat(2, 1fr) !important;
                        gap: 0.6rem 0.5rem;
                        align-items: start;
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

export default PdfProtect;
