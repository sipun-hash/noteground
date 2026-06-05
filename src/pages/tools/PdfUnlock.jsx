import SEO from '../../components/SEO';
import React, { useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { 
    Upload, FileText, Download, 
    X, AlertCircle, Check, RotateCw, 
    ChevronLeft, Unlock, Lock, Key, ShieldAlert
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { decryptPDF, isEncrypted } from '@pdfsmaller/pdf-decrypt';
import JSZip from 'jszip';

const PdfUnlock = () => {
    const navigate = useNavigate();
    const fileInputRef = useRef(null);
    const [files, setFiles] = useState([]);
    const [loading, setLoading] = useState(false);
    const [processing, setProcessing] = useState(false);
    const [processProgress, setProcessProgress] = useState(0);
    const [processStatus, setProcessStatus] = useState('');
    const [error, setError] = useState(null);
    const [success, setSuccess] = useState(null);
    const [outputName, setOutputName] = useState('unlocked_documents');

    const handleFileSelect = async (e) => {
        const selectedFiles = Array.from(e.target.files);
        if (selectedFiles.length === 0) return;

        setLoading(true);
        setError(null);
        const newFiles = [];

        for (const f of selectedFiles) {
            try {
                const arrayBuffer = await f.arrayBuffer();
                const uint8Array = new Uint8Array(arrayBuffer);
                
                const info = await isEncrypted(uint8Array);
                const isLocked = info.encrypted;

                newFiles.push({
                    id: `unlock-${Math.random().toString(36).substring(2, 9)}`,
                    name: f.name,
                    size: f.size,
                    file: f,
                    uint8Array: uint8Array,
                    isLocked: isLocked,
                    isUnlocked: !isLocked,
                    password: '',
                    decryptedBytes: !isLocked ? uint8Array : null,
                    error: null
                });
            } catch (err) {
                console.error("Failed to parse file:", err);
                setError(`Failed to read ${f.name}: ${err.message || 'Unknown error'}`);
            }
        }

        setFiles(prev => [...prev, ...newFiles]);
        setLoading(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const handlePasswordChange = (id, val) => {
        setFiles(prev => prev.map(f => f.id === id ? { ...f, password: val, error: null } : f));
    };

    const handleUnlockFile = async (id, password) => {
        setFiles(prev => prev.map(f => {
            if (f.id !== id) return f;
            return { ...f, error: null };
        }));

        const targetFile = files.find(f => f.id === id);
        if (!targetFile) return;

        try {
            // Validate the password by attempting decryption
            const decryptedBytes = await decryptPDF(targetFile.uint8Array, password);
            
            setFiles(prev => prev.map(f => {
                if (f.id === id) {
                    return { ...f, isUnlocked: true, password, decryptedBytes, error: null };
                }
                return f;
            }));

            setSuccess(`Successfully verified key for ${targetFile.name}`);
            setTimeout(() => setSuccess(null), 2500);
        } catch (err) {
            console.error("Decryption failed:", err);
            setFiles(prev => prev.map(f => {
                if (f.id === id) {
                    return { ...f, error: "Incorrect password. Try again." };
                }
                return f;
            }));
        }
    };

    const removeFile = (id) => {
        setFiles(prev => prev.filter(f => f.id !== id));
    };

    const handleClearAll = () => {
        setFiles([]);
    };

    const handleProcessUnlock = async () => {
        setProcessing(true);
        setProcessProgress(0);
        setProcessStatus('Preparing decrypted downloads...');

        try {
            const unlockedFilesData = [];
            let completed = 0;
            const total = files.length;

            for (const fileObj of files) {
                setProcessStatus(`Compiling ${fileObj.name}...`);
                
                unlockedFilesData.push({
                    name: fileObj.name.replace(/\.[^/.]+$/, "") + "_unlocked.pdf",
                    bytes: fileObj.decryptedBytes
                });

                completed++;
                setProcessProgress(Math.round((completed / total) * 100));
            }

            if (unlockedFilesData.length === 1) {
                setProcessStatus('Downloading unlocked PDF...');
                const single = unlockedFilesData[0];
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
                setProcessStatus('Zipping unlocked PDFs...');
                const zip = new JSZip();
                unlockedFilesData.forEach(item => {
                    zip.file(item.name, item.bytes);
                });

                const zipBlob = await zip.generateAsync({ type: 'blob' });
                const url = URL.createObjectURL(zipBlob);
                const link = document.createElement('a');
                link.href = url;
                const finalZipName = outputName.trim()
                    ? outputName.trim().replace(/\.[^/.]+$/, "") + ".zip"
                    : 'unlocked_pdfs.zip';
                link.download = finalZipName;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
            }

            setSuccess("PDF encryption successfully removed!");
            setTimeout(() => setSuccess(null), 3000);
        } catch (err) {
            console.error("Decryption saving failed:", err);
            setError(`Decryption failure: ${err.message || 'Verification token expired'}`);
        } finally {
            setProcessing(false);
        }
    };

    const lockedCount = files.filter(f => f.isLocked && !f.isUnlocked).length;
    const readyCount = files.filter(f => f.isUnlocked).length;

    return (
        <main className="container pop-in pdf-unlock-container" style={{ paddingBottom: '8rem' }}>
            <SEO title="Unlock PDF Online – Remove PDF Password" description="Unlock PDF Online – Remove PDF Password quickly and securely right in your browser. No installation required. Free tools by Noteground." />
            {/* Header */}
            <div className="compact-header-row" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'white', border: '1px solid #e2e8f0', borderInlineStart: '4px solid #f43f5e', boxShadow: '0 4px 12px rgba(0,0,0,0.02)', borderRadius: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <button onClick={() => navigate('/workspace')} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#475569', background: '#f1f5f9', border: 'none', borderRadius: '50%', cursor: 'pointer', transition: 'all 0.2s' }} className="btn-back-compact" title="Back">
                        <ChevronLeft size={16} />
                    </button>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div style={{ background: '#ffe4e6', color: '#f43f5e', borderRadius: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', width: '28px', height: '28px' }}>
                            <Unlock size={16} />
                        </div>
                        <h1 className="studio-title">Unlock PDF Studio</h1>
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
                        <div className="upload-icon-box">
                            <Upload size={files.length > 0 ? 16 : 24} />
                        </div>
                        <h3>{files.length > 0 ? 'Add More Encrypted PDFs' : 'Select Locked PDFs'}</h3>
                        <p>Upload files to remove passwords instantly and securely client-side.</p>
                    </div>

                    {files.length === 0 && (
                        <div className="studio-info-section">
                            <div className="studio-info-header">
                                <h3>Decrypt Instantly & Privately</h3>
                                <p>Unlock your locked PDF files locally inside your web sandbox. Passwords are never sent to external servers.</p>
                            </div>
                            <div className="studio-features-grid">
                                <div className="studio-feature-card">
                                    <div className="feature-icon-wrapper" style={{ background: '#ffe4e6', color: '#f43f5e' }}>
                                        <Key size={18} />
                                    </div>
                                    <h4>Password Removal</h4>
                                    <p>Strip owners and user level restrictions to copy, print, or modify PDFs easily.</p>
                                </div>
                                <div className="studio-feature-card">
                                    <div className="feature-icon-wrapper" style={{ background: '#eff6ff', color: '#3b82f6' }}>
                                        <Unlock size={18} />
                                    </div>
                                    <h4>Completely Local</h4>
                                    <p>Decryption executes safely inside your browser. High speed and total security guaranteed.</p>
                                </div>
                                <div className="studio-feature-card">
                                    <div className="feature-icon-wrapper" style={{ background: '#ecfdf5', color: '#10b981' }}>
                                        <Check size={18} strokeWidth={3} />
                                    </div>
                                    <h4>Batch Operations</h4>
                                    <p>Unlock multiple files simultaneously and download them in a single zip archive.</p>
                                </div>
                            </div>
                        </div>
                    )}

                    {files.length > 0 && (
                        <div className="queue-section">
                            <div className="section-subtitle-bar" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem', width: '100%' }}>
                                <label className="control-label-header" style={{ marginBottom: 0 }}>Protection Status List</label>
                                <span style={{ fontSize: '0.65rem', color: '#94a3b8', fontWeight: 'bold' }}>{files.length} Document(s) Loaded</span>
                            </div>
                            <div className="file-list">
                                {files.map((file) => (
                                    <div key={file.id} className={`file-item-card ${file.isUnlocked ? 'ready' : 'locked'}`} style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', alignItems: 'stretch' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', width: '100%' }}>
                                            <div className="file-icon" style={{ background: file.isUnlocked ? '#d1fae5' : '#fee2e2', color: file.isUnlocked ? '#10b981' : '#f43f5e' }}>
                                                {file.isUnlocked ? <Unlock size={18} /> : <Lock size={18} />}
                                            </div>
                                            
                                            <div className="file-info" style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flex: 1, overflow: 'hidden' }}>
                                                <div className="file-details" style={{ minWidth: 0, flex: 1 }}>
                                                    <p className="file-name" style={{ fontSize: '0.8rem', fontWeight: 700, color: '#1e293b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', margin: '0 0 0.1rem 0' }}>{file.name}</p>
                                                    <p className="file-meta" style={{ fontSize: '0.68rem', color: '#64748b', margin: 0 }}>{(file.size / 1024 / 1024).toFixed(2)} MB • PDF</p>
                                                </div>
                                            </div>

                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                                                <span style={{ 
                                                    fontSize: '0.58rem', 
                                                    fontWeight: '800', 
                                                    padding: '2px 6px', 
                                                    background: file.isUnlocked ? '#d1fae5' : '#ffe4e6', 
                                                    color: file.isUnlocked ? '#065f46' : '#991b1b',
                                                    textTransform: 'uppercase'
                                                }}>
                                                    {file.isUnlocked ? 'Ready' : 'Locked'}
                                                </span>
                                                <button 
                                                    onClick={() => removeFile(file.id)} 
                                                    className="btn-remove-file"
                                                    style={{ color: '#94a3b8', background: 'none', border: 'none', padding: '6px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                                >
                                                    <X size={16} />
                                                </button>
                                            </div>
                                        </div>

                                        {file.isLocked && !file.isUnlocked && (
                                            <div className="password-unlock-row" style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', background: '#f8fafc', padding: '0.65rem', border: '1px solid #e2e8f0' }}>
                                                <div style={{ display: 'flex', gap: '0.45rem' }}>
                                                    <input 
                                                        type="password"
                                                        value={file.password}
                                                        onChange={(e) => handlePasswordChange(file.id, e.target.value)}
                                                        onKeyDown={(e) => {
                                                            if (e.key === 'Enter') {
                                                                handleUnlockFile(file.id, file.password);
                                                            }
                                                        }}
                                                        placeholder="Enter document password..."
                                                        className="soft-input-studio"
                                                        style={{ flex: 1, padding: '0.35rem 0.6rem', fontSize: '0.76rem', borderRadius: 0, border: '1px solid #cbd5e1', outline: 'none' }}
                                                    />
                                                    <button 
                                                        onClick={() => handleUnlockFile(file.id, file.password)}
                                                        className="btn-unlock-file-submit"
                                                        style={{ background: '#f43f5e', color: 'white', border: 'none', padding: '0.35rem 0.85rem', fontSize: '0.72rem', fontWeight: '800', cursor: 'pointer', transition: 'all 0.2s' }}
                                                    >
                                                        Verify
                                                    </button>
                                                </div>
                                                {file.error && (
                                                    <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.65rem', color: '#ef4444', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '3px' }}>
                                                        <ShieldAlert size={10} /> {file.error}
                                                    </p>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                {files.length > 0 && (
                    <aside className="merge-sidebar">
                        <div className="status-card">
                            <h4>Decryption Summary</h4>
                            <div className="summary-row">
                                <span>Uploaded Files:</span>
                                <strong>{files.length}</strong>
                            </div>
                            <div className="summary-row">
                                <span>Unlocked (Ready):</span>
                                <strong style={{ color: readyCount === files.length ? '#10b981' : 'inherit' }}>
                                    {readyCount} / {files.length}
                                </strong>
                            </div>
                            <div className="summary-row" style={{ borderTop: '1px solid #f1f5f9', paddingTop: '0.5rem', marginTop: '0.5rem' }}>
                                <span>Locked:</span>
                                <strong style={{ color: lockedCount > 0 ? '#ef4444' : 'inherit' }}>{lockedCount}</strong>
                            </div>

                            <div className="control-group" style={{ marginTop: '1.25rem' }}>
                                <label className="control-label-header" style={{ marginBottom: '0.4rem', display: 'block', fontSize: '0.7rem', color: '#475569', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.03em' }}>Output Filename</label>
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
                                onClick={handleProcessUnlock}
                                disabled={processing || files.length === 0 || lockedCount > 0}
                                style={{ marginTop: '1.25rem' }}
                            >
                                {processing ? (
                                    <RotateCw className="spin" size={16} />
                                ) : (
                                    <><Unlock size={16} /> Unlock & Download</>
                                )}
                            </button>
                            {lockedCount > 0 && (
                                <p className="helper-text" style={{ color: '#ef4444', fontSize: '0.68rem', textAlign: 'center', marginTop: '0.5rem', fontWeight: 700 }}>
                                    Provide credentials for locked files to continue
                                </p>
                            )}
                        </div>
                    </aside>
                )}
            </div>

            {loading && (
                <div className="loader-container" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', margin: '2rem 0' }}>
                    <RotateCw className="spin" size={24} style={{ color: '#f43f5e' }} />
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

            {/* Processing Modal Overlay */}
            {processing && createPortal(
                <div className="upload-progress-overlay">
                    <div className="upload-progress-card">
                        <div className="premium-loader-spinner">
                            <div className="spinner-outer-ring"></div>
                            <div className="spinner-inner-ring"></div>
                            <div className="spinner-pulse-center">
                                <Unlock size={22} />
                            </div>
                        </div>

                        <h3>Removing Restrictions</h3>
                        <p className="progress-status-msg">{processStatus}</p>

                        <div className="premium-progress-wrapper">
                            <div className="progress-bar-container">
                                <div className="progress-bar-fill" style={{ width: `${processProgress}%` }}>
                                    <div className="progress-bar-glow-tip"></div>
                                </div>
                            </div>
                            <div className="progress-metrics-row" style={{ marginTop: '0.5rem' }}>
                                <span className="progress-percentage-label">{processProgress}%</span>
                                <span className="estimated-time-label">Client-Side Process</span>
                            </div>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            <style>{`
                .pdf-unlock-container {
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
                    box-shadow: 0 4px 20px rgba(244, 63, 94, 0.02);
                }
                .dropzone:hover {
                    border-color: #f43f5e;
                    background: #fff5f5;
                    box-shadow: 0 10px 25px rgba(244, 63, 94, 0.05);
                }
                .dropzone.compact {
                    padding: 0.85rem;
                    flex-direction: row;
                    align-items: center;
                    justify-content: center;
                    gap: 0.85rem;
                    border: 2px dashed #fb7185;
                    background: #fff5f6;
                    box-shadow: 0 4px 12px rgba(244, 63, 94, 0.03);
                }
                .dropzone.compact:hover {
                    background: #ffe4e6;
                    border-color: #f43f5e;
                    box-shadow: 0 6px 18px rgba(244, 63, 94, 0.08);
                }
                .dropzone.compact .upload-icon-box {
                    width: 24px;
                    height: 24px;
                    margin-bottom: 0;
                    background: #f43f5e;
                    color: white;
                }
                .dropzone.compact h3 {
                    font-size: 0.85rem;
                    font-weight: 800;
                    color: #e11d48;
                    margin: 0;
                }
                .dropzone.compact p {
                    display: none;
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
                    border-left: 4px solid #f43f5e;
                    border-radius: 0;
                    padding: 0.75rem 0.85rem;
                    box-shadow: 0 4px 12px rgba(0,0,0,0.02);
                    box-sizing: border-box;
                }
                .file-item-card.ready {
                    border-left-color: #10b981;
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
                .btn-unlock-file-submit:hover {
                    background: #e11d48 !important;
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
                    border-color: #f43f5e;
                    background: white;
                    box-shadow: 0 0 0 3px rgba(244, 63, 94, 0.1);
                }

                .btn-split-primary {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 0.65rem;
                    height: 48px;
                    padding: 0 1.5rem;
                    background: linear-gradient(135deg, #f43f5e 0%, #e11d48 100%);
                    color: white;
                    border: none;
                    font-size: 0.85rem;
                    font-weight: 800;
                    letter-spacing: 0.03em;
                    text-transform: uppercase;
                    cursor: pointer;
                    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
                    width: 100%;
                    box-shadow: 0 4px 15px rgba(244, 63, 94, 0.35);
                    position: relative;
                    overflow: hidden;
                    border-radius: 0;
                }
                .btn-split-primary:hover:not(:disabled) {
                    background: linear-gradient(135deg, #e11d48 0%, #be123c 100%);
                    box-shadow: 0 6px 20px rgba(244, 63, 94, 0.5);
                    transform: translateY(-1px);
                }
                .btn-split-primary:active:not(:disabled) {
                    transform: translateY(1px);
                    box-shadow: 0 2px 10px rgba(244, 63, 94, 0.25);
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
                    border-left: 4px solid #f43f5e;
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

                @media (max-width: 768px) {
                    .pdf-unlock-container {
                        padding-top: 0 !important;
                    }
                    .compact-header-row {
                        padding: 0.55rem 0.75rem !important;
                        margin-bottom: 0.75rem !important;
                        margin-left: -1rem;
                        margin-right: -1rem;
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
                        font-size: 0.88rem;
                    }
                    .dropzone {
                        padding: 1rem 1rem;
                    }
                    .dropzone.compact p {
                        display: none;
                    }
                    .section-subtitle-bar {
                        margin-bottom: 0.35rem !important;
                    }
                    .queue-section {
                        margin-top: 0.85rem;
                    }
                    .file-list {
                        max-height: 150px;
                        overflow-y: auto;
                        border: 1px solid #f1f5f9;
                        padding: 4px;
                        gap: 4px;
                        background: #fafafb;
                    }
                    .file-item-card {
                        padding: 0.5rem 0.65rem;
                        gap: 0.4rem;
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

export default PdfUnlock;
