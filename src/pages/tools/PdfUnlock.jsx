import SEO from '../../components/SEO';
import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
    Upload, X, AlertCircle, Check, RotateCw,
    ChevronLeft, Unlock, Lock, Key, ShieldAlert, Eye, EyeOff, Plus
} from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import { decryptPDF, isEncrypted } from '@pdfsmaller/pdf-decrypt';
import JSZip from 'jszip';
import { consumeHandoffFiles } from '../../services/toolHandoffStore';
import ToolChainActions from '../../components/ToolChainActions';

const PdfUnlock = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const fileInputRef = useRef(null);

    const [files, setFiles] = useState([]);
    const [uploading, setUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [uploadStatus, setUploadStatus] = useState('');
    const [uploadStep, setUploadStep] = useState('read'); // 'read' | 'check' | 'ready' | 'done'
    const [uploadMeta, setUploadMeta] = useState({ current: 0, total: 0, fileName: '', fileSize: 0 });

    const [processing, setProcessing] = useState(false);
    const [processProgress, setProcessProgress] = useState(0);
    const [processStatus, setProcessStatus] = useState('');
    const [error, setError] = useState(null);
    const [success, setSuccess] = useState(null);
    const [outputName, setOutputName] = useState('unlocked_documents');
    const [isDraggingOver, setIsDraggingOver] = useState(false);
    const [visiblePasswords, setVisiblePasswords] = useState({});

    const formatBytes = (bytes) => {
        if (!bytes) return '0 B';
        if (bytes < 1024) return `${bytes} B`;
        if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
        return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
    };

    const processSelectedFiles = async (selectedFiles) => {
        if (!selectedFiles || selectedFiles.length === 0) return;

        const validCandidates = selectedFiles.filter(f => {
            const isPdf = f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf');
            if (!isPdf) {
                setError(`"${f.name}" is not a PDF.`);
                setTimeout(() => setError(null), 3000);
            }
            return isPdf;
        });

        if (validCandidates.length === 0) {
            if (fileInputRef.current) fileInputRef.current.value = '';
            return;
        }

        setUploading(true);
        setUploadProgress(8);
        setUploadStep('read');
        setUploadMeta({
            current: 1,
            total: validCandidates.length,
            fileName: validCandidates[0].name,
            fileSize: validCandidates[0].size
        });
        setUploadStatus(`Reading ${validCandidates[0].name}...`);
        setError(null);

        const newFiles = [];
        const totalCount = validCandidates.length;

        for (let i = 0; i < totalCount; i++) {
            const f = validCandidates[i];
            const basePct = (i / totalCount) * 85;
            const sliceSpan = 85 / totalCount;

            setUploadMeta({
                current: i + 1,
                total: totalCount,
                fileName: f.name,
                fileSize: f.size
            });

            try {
                setUploadStep('read');
                setUploadStatus(`Reading ${f.name}...`);
                setUploadProgress(Math.max(10, Math.round(basePct + sliceSpan * 0.35)));
                const arrayBuffer = await f.arrayBuffer();
                const uint8Array = new Uint8Array(arrayBuffer);

                setUploadStep('check');
                setUploadStatus(`Checking encryption on ${f.name}...`);
                setUploadProgress(Math.round(basePct + sliceSpan * 0.8));
                const info = await isEncrypted(uint8Array);
                const isLocked = info.encrypted;

                newFiles.push({
                    id: `unlock-${Math.random().toString(36).substring(2, 10)}`,
                    name: f.name,
                    size: f.size,
                    file: f,
                    uint8Array,
                    isLocked,
                    isUnlocked: !isLocked,
                    password: '',
                    decryptedBytes: !isLocked ? uint8Array : null,
                    error: null
                });
            } catch (err) {
                console.error("Failed to parse file:", err);
                setError(`Failed to read ${f.name}: ${err.message || 'Unknown error'}`);
                setTimeout(() => setError(null), 3500);
            }
        }

        if (newFiles.length > 0) {
            setUploadStep('done');
            setUploadStatus('Inspection complete');
            setUploadProgress(100);
            await new Promise(resolve => setTimeout(resolve, 340));
            setFiles(prev => [...prev, ...newFiles]);
        }

        setUploading(false);
        setUploadProgress(0);
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const handoffLoadedRef = useRef(false);
    useEffect(() => {
        if (handoffLoadedRef.current) return;
        const params = new URLSearchParams(location.search);
        if (!params.get('handoff')) return;
        handoffLoadedRef.current = true;
        const handoff = consumeHandoffFiles();
        if (handoff?.files?.length) {
            processSelectedFiles(handoff.files);
        }
        navigate('/workspace/pdf-unlock', { replace: true });
    });

    const handleFileSelect = (e) => {
        processSelectedFiles(Array.from(e.target.files || []));
    };

    const handleDragOver = (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!isDraggingOver) setIsDraggingOver(true);
    };

    const handleDragLeave = (e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDraggingOver(false);
    };

    const handleDrop = (e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDraggingOver(false);
        processSelectedFiles(Array.from(e.dataTransfer?.files || []));
    };

    const handlePasswordChange = (id, val) => {
        setFiles(prev => prev.map(f => (f.id === id ? { ...f, password: val, error: null } : f)));
    };

    const handleUnlockFile = async (id, password) => {
        setFiles(prev => prev.map(f => (f.id === id ? { ...f, error: null } : f)));

        const targetFile = files.find(f => f.id === id);
        if (!targetFile) return;

        try {
            const decryptedBytes = await decryptPDF(targetFile.uint8Array, password);

            setFiles(prev => prev.map(f => (
                f.id === id
                    ? { ...f, isUnlocked: true, password, decryptedBytes, error: null }
                    : f
            )));

            setSuccess(`Unlocked ${targetFile.name}`);
            setTimeout(() => setSuccess(null), 2500);
        } catch (err) {
            console.error("Decryption failed:", err);
            setFiles(prev => prev.map(f => (
                f.id === id ? { ...f, error: "Incorrect password. Try again." } : f
            )));
        }
    };

    const removeFile = (id) => {
        setFiles(prev => prev.filter(f => f.id !== id));
    };

    const handleClearAll = () => {
        setFiles([]);
        setVisiblePasswords({});
    };

    const handleProcessUnlock = async (options = {}) => {
        const skipDownload = Boolean(options && typeof options === 'object' && options.skipDownload === true);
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

            if (skipDownload) {
                return unlockedFilesData.map((item, idx) => {
                    const fileName = unlockedFilesData.length === 1 && outputName.trim()
                        ? outputName.trim().replace(/\.[^/.]+$/, '') + '.pdf'
                        : (item.name || `unlocked_${idx + 1}.pdf`);
                    return new File([item.bytes], fileName, {
                        type: 'application/pdf',
                        lastModified: Date.now()
                    });
                });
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
                setTimeout(() => URL.revokeObjectURL(url), 1000);
            } else {
                setProcessStatus('Creating ZIP archive...');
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
                setTimeout(() => URL.revokeObjectURL(url), 1000);
            }

            setSuccess("Unlocked PDF downloaded.");
            setTimeout(() => setSuccess(null), 3000);
            return [];
        } catch (err) {
            console.error("Decryption saving failed:", err);
            setError(`Decryption failed: ${err.message || 'Verification error'}`);
        } finally {
            setProcessing(false);
        }
    };

    const lockedCount = files.filter(f => f.isLocked && !f.isUnlocked).length;
    const readyCount = files.filter(f => f.isUnlocked).length;

    const ringRadius = 42;
    const ringCircumference = 2 * Math.PI * ringRadius;
    const ringOffset = ringCircumference - (uploadProgress / 100) * ringCircumference;

    const uploadStages = [
        { key: 'read', label: 'Read' },
        { key: 'check', label: 'Inspect' },
        { key: 'ready', label: 'Ready' }
    ];
    const activeStageIndex =
        uploadStep === 'done' ? 3 : uploadStages.findIndex(s => s.key === uploadStep);

    return (
        <main className="pop-in pu-page">
            <SEO
                title="Unlock PDF Tool"
                description="Remove passwords and restrictions from protected PDF files locally in your browser."
            />

            {/* Full-Width Header (No icon containers) */}
            <header className="pu-header">
                <div className="pu-header-left">
                    <button
                        type="button"
                        onClick={() => navigate('/workspace')}
                        className="pu-bare-icon-btn"
                        aria-label="Back to Workspace"
                        title="Back"
                    >
                        <ChevronLeft size={19} strokeWidth={2.2} />
                    </button>
                    <div className="pu-header-brand">
                        <Unlock size={17} strokeWidth={2.2} className="pu-brand-icon" />
                        <h1 className="pu-title">Unlock PDF</h1>
                    </div>
                </div>

                {files.length > 0 && (
                    <button
                        type="button"
                        onClick={handleClearAll}
                        className="pu-clear-btn"
                        title="Clear all files"
                    >
                        <X size={15} />
                        <span>Clear</span>
                    </button>
                )}
            </header>

            <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileSelect}
                multiple
                accept="application/pdf"
                style={{ display: 'none' }}
            />

            {/* Empty State */}
            {files.length === 0 ? (
                <section className="pu-empty-wrap">
                    <div
                        onClick={() => fileInputRef.current?.click()}
                        onDragOver={handleDragOver}
                        onDragLeave={handleDragLeave}
                        onDrop={handleDrop}
                        className={`pu-dropzone ${isDraggingOver ? 'is-dragging' : ''}`}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                fileInputRef.current?.click();
                            }
                        }}
                    >
                        {/* Layered 3D Unlock Emblem */}
                        <div className="pu-hero-emblem" aria-hidden="true">
                            <div className="pu-paper-card pu-paper-back">
                                <span className="pu-mini-line" />
                                <span className="pu-mini-line short" />
                            </div>
                            <div className="pu-paper-card pu-paper-front">
                                <Unlock size={12} className="pu-mini-unlock" />
                            </div>
                            <div className="pu-dropzone-icon">
                                <Upload size={22} strokeWidth={2.1} />
                            </div>
                        </div>

                        <h2 className="pu-dropzone-title">
                            Drop locked PDFs here or <span>browse</span>
                        </h2>
                        <p className="pu-dropzone-sub">
                            Remove PDF passwords &amp; restrictions locally
                        </p>
                    </div>

                    <div className="pu-capabilities">
                        <div className="pu-cap-item">
                            <Key size={18} className="pu-cap-bare-icon is-rose" />
                            <div className="pu-cap-text">
                                <h3>Password Removal</h3>
                                <p>Strip open &amp; edit locks</p>
                            </div>
                        </div>

                        <div className="pu-cap-item">
                            <Unlock size={18} className="pu-cap-bare-icon is-blue" />
                            <div className="pu-cap-text">
                                <h3>Instant Decrypt</h3>
                                <p>100% browser sandbox</p>
                            </div>
                        </div>

                        <div className="pu-cap-item">
                            <Check size={18} strokeWidth={2.5} className="pu-cap-bare-icon is-green" />
                            <div className="pu-cap-text">
                                <h3>Batch Export</h3>
                                <p>Single PDF or ZIP bundle</p>
                            </div>
                        </div>
                    </div>
                </section>
            ) : (
                /* Full-Width Active Workspace */
                <div className="pu-workspace-grid">
                    {/* Left: Documents & Inline Password Unlock */}
                    <section
                        className={`pu-card pu-docs-card ${isDraggingOver ? 'is-dragging' : ''}`}
                        onDragOver={handleDragOver}
                        onDragLeave={handleDragLeave}
                        onDrop={handleDrop}
                    >
                        <div className="pu-card-header">
                            <div className="pu-card-head-left">
                                <span className="pu-card-title">
                                    Documents ({files.length})
                                </span>
                                <span className={`pu-status-pill ${lockedCount > 0 ? 'is-locked' : 'is-ready'}`}>
                                    {lockedCount > 0 ? `${lockedCount} locked` : 'All ready'}
                                </span>
                            </div>
                            <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                className="pu-add-btn"
                            >
                                <Plus size={14} />
                                <span>Add PDFs</span>
                            </button>
                        </div>

                        <div className="pu-file-list">
                            {files.map((file) => {
                                const showPass = !!visiblePasswords[file.id];
                                return (
                                    <div key={file.id} className={`pu-file-row-wrap ${file.isUnlocked ? 'is-ready' : 'is-locked'}`}>
                                        <div className="pu-file-row">
                                            {file.isUnlocked ? (
                                                <Unlock size={16} className="pu-file-bare-icon is-ready" />
                                            ) : (
                                                <Lock size={16} className="pu-file-bare-icon is-locked" />
                                            )}
                                            <div className="pu-file-info">
                                                <p className="pu-file-name">{file.name}</p>
                                                <p className="pu-file-meta">
                                                    {formatBytes(file.size)} · {file.isUnlocked ? 'Unlocked' : 'Password required'}
                                                </p>
                                            </div>
                                            <span className={`pu-badge ${file.isUnlocked ? 'is-ready' : 'is-locked'}`}>
                                                {file.isUnlocked ? 'Ready' : 'Locked'}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => removeFile(file.id)}
                                                className="pu-file-remove"
                                                aria-label={`Remove ${file.name}`}
                                                title="Remove"
                                            >
                                                <X size={14} />
                                            </button>
                                        </div>

                                        {file.isLocked && !file.isUnlocked && (
                                            <div className="pu-unlock-box">
                                                <div className="pu-unlock-input-row">
                                                    <div className="pu-pass-wrap">
                                                        <input
                                                            type={showPass ? 'text' : 'password'}
                                                            value={file.password}
                                                            onChange={(e) => handlePasswordChange(file.id, e.target.value)}
                                                            onKeyDown={(e) => {
                                                                if (e.key === 'Enter') {
                                                                    handleUnlockFile(file.id, file.password);
                                                                }
                                                            }}
                                                            placeholder="Enter PDF password..."
                                                            className="pu-input pu-pass-input"
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                setVisiblePasswords(prev => ({
                                                                    ...prev,
                                                                    [file.id]: !prev[file.id]
                                                                }))
                                                            }
                                                            className="pu-eye-btn"
                                                            aria-label={showPass ? 'Hide password' : 'Show password'}
                                                        >
                                                            {showPass ? <EyeOff size={14} /> : <Eye size={14} />}
                                                        </button>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleUnlockFile(file.id, file.password)}
                                                        className="pu-verify-btn"
                                                    >
                                                        Verify
                                                    </button>
                                                </div>
                                                {file.error && (
                                                    <p className="pu-inline-error">
                                                        <ShieldAlert size={12} />
                                                        <span>{file.error}</span>
                                                    </p>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </section>

                    {/* Right: Decryption Summary & Export */}
                    <aside className="pu-sidebar">
                        <div className="pu-card pu-sidebar-card">
                            <div className="pu-metrics-grid">
                                <div className="pu-metric-tile">
                                    <span className="pu-metric-label">Files</span>
                                    <strong className="pu-metric-val">{files.length}</strong>
                                </div>
                                <div className="pu-metric-tile">
                                    <span className="pu-metric-label">Ready</span>
                                    <strong className="pu-metric-val is-green">{readyCount}</strong>
                                </div>
                                <div className="pu-metric-tile">
                                    <span className="pu-metric-label">Locked</span>
                                    <strong className={`pu-metric-val ${lockedCount > 0 ? 'is-rose' : ''}`}>
                                        {lockedCount}
                                    </strong>
                                </div>
                            </div>

                            <div className="pu-output-section">
                                <div className="pu-field">
                                    <label className="pu-label">Output Filename</label>
                                    <div className="pu-suffix-group">
                                        <input
                                            type="text"
                                            value={outputName}
                                            onChange={(e) => setOutputName(e.target.value)}
                                            placeholder="unlocked_documents"
                                            className="pu-input pu-suffix-input"
                                        />
                                        <span className="pu-suffix-tag">
                                            {files.length > 1 ? '.zip' : '.pdf'}
                                        </span>
                                    </div>
                                </div>

                                <button
                                    type="button"
                                    className="pu-primary-btn"
                                    onClick={handleProcessUnlock}
                                    disabled={processing || files.length === 0 || lockedCount > 0}
                                >
                                    {processing ? (
                                        <RotateCw className="spin" size={15} />
                                    ) : (
                                        <>
                                            <Unlock size={15} />
                                            <span>Unlock &amp; Download</span>
                                        </>
                                    )}
                                </button>

                                {files.length > 0 && (
                                    <ToolChainActions
                                        currentToolId="pdf-unlock"
                                        fileCount={files.length}
                                        disabled={processing || files.length === 0 || lockedCount > 0}
                                        title={lockedCount > 0 ? 'Verify locked files to continue' : 'Send unlocked PDF to'}
                                        onPrepareFiles={() => handleProcessUnlock({ skipDownload: true })}
                                    />
                                )}

                                {lockedCount > 0 && (
                                    <p className="pu-helper-warn">
                                        Verify {lockedCount} locked {lockedCount === 1 ? 'file' : 'files'} to continue
                                    </p>
                                )}
                            </div>
                        </div>
                    </aside>
                </div>
            )}

            {/* Creative Upload Progress Visual Overlay */}
            {uploading && createPortal(
                <div className="pu-modal-overlay">
                    <div className="pu-upload-card">
                        <div className="pu-upload-visual">
                            <svg className="pu-progress-ring" viewBox="0 0 100 100" aria-hidden="true">
                                <defs>
                                    <linearGradient id="puRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                                        <stop offset="0%" stopColor="#f43f5e" />
                                        <stop offset="100%" stopColor="#e11d48" />
                                    </linearGradient>
                                </defs>
                                <circle cx="50" cy="50" r={ringRadius} className="pu-ring-bg" />
                                <circle
                                    cx="50"
                                    cy="50"
                                    r={ringRadius}
                                    className="pu-ring-fill"
                                    stroke="url(#puRingGrad)"
                                    strokeDasharray={ringCircumference}
                                    strokeDashoffset={ringOffset}
                                />
                            </svg>

                            <div className="pu-scan-doc">
                                <div className="pu-scan-lines">
                                    <span />
                                    <span className="short" />
                                    <span />
                                </div>
                                <div className={`pu-scan-seal ${uploadProgress >= 60 ? 'is-stamped' : ''}`}>
                                    {uploadStep === 'done' ? <Check size={12} strokeWidth={3} /> : <Unlock size={11} />}
                                </div>
                                <div className="pu-scan-beam" />
                            </div>
                        </div>

                        <div className="pu-upload-badge-row">
                            <span className="pu-upload-count">
                                File {uploadMeta.current} of {uploadMeta.total}
                            </span>
                            {uploadMeta.fileSize > 0 && (
                                <span className="pu-upload-size">{formatBytes(uploadMeta.fileSize)}</span>
                            )}
                        </div>

                        <h3 className="pu-upload-title">
                            {uploadStep === 'done' ? 'Inspection Complete' : 'Checking Document'}
                        </h3>
                        <p className="pu-upload-status">{uploadStatus}</p>

                        <div className="pu-depth-progress-wrap">
                            <div className="pu-depth-progress-track">
                                <div className="pu-depth-progress-fill" style={{ width: `${uploadProgress}%` }}>
                                    <span className="pu-depth-progress-glow" />
                                </div>
                            </div>
                            <span className="pu-depth-progress-pct">{uploadProgress}%</span>
                        </div>

                        <div className="pu-upload-stages">
                            {uploadStages.map((st, idx) => {
                                const isDone = idx < activeStageIndex;
                                const isCurrent = idx === activeStageIndex;
                                return (
                                    <div
                                        key={st.key}
                                        className={`pu-stage-pill ${isDone ? 'is-done' : ''} ${isCurrent ? 'is-current' : ''}`}
                                    >
                                        <span className="pu-stage-dot">
                                            {isDone ? <Check size={10} strokeWidth={3} /> : idx + 1}
                                        </span>
                                        <span>{st.label}</span>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {error && createPortal(
                <div className="error-toast pop-in">
                    <AlertCircle color="#ef4444" size={20} />
                    <span>{error}</span>
                    <button onClick={() => setError(null)} className="toast-close-btn"><X size={18} /></button>
                </div>,
                document.body
            )}

            {success && createPortal(
                <div className="success-toast pop-in">
                    <Check color="#10b981" size={20} />
                    <span>{success}</span>
                </div>,
                document.body
            )}

            {/* Processing Modal Overlay */}
            {processing && createPortal(
                <div className="pu-modal-overlay">
                    <div className="pu-upload-card">
                        <div className="pu-modal-spinner">
                            <Unlock size={22} />
                        </div>
                        <h3 className="pu-upload-title">Removing Restrictions</h3>
                        <p className="pu-upload-status">{processStatus}</p>
                        <div className="pu-depth-progress-wrap">
                            <div className="pu-depth-progress-track">
                                <div className="pu-depth-progress-fill" style={{ width: `${processProgress}%` }}>
                                    <span className="pu-depth-progress-glow" />
                                </div>
                            </div>
                            <span className="pu-depth-progress-pct">{processProgress}%</span>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            <style>{`
                .pu-page {
                    width: 100%;
                    padding: 0.85rem 1.5rem 2.5rem;
                    box-sizing: border-box;
                    --pu-depth-raised: 6px 6px 14px rgba(163, 177, 198, 0.28),
                                       -6px -6px 14px rgba(255, 255, 255, 0.95);
                    --pu-depth-raised-sm: 3px 3px 8px rgba(163, 177, 198, 0.26),
                                          -3px -3px 8px rgba(255, 255, 255, 0.95);
                    --pu-depth-inset: inset 3px 3px 7px rgba(163, 177, 198, 0.28),
                                      inset -3px -3px 7px rgba(255, 255, 255, 0.9);
                    --pu-depth-inset-lg: inset 5px 5px 12px rgba(163, 177, 198, 0.34),
                                         inset -5px -5px 12px rgba(255, 255, 255, 0.95);
                }

                /* Full-Width Header with Bare Icons */
                .pu-header {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    height: 46px;
                    padding: 0 0.85rem;
                    background: linear-gradient(145deg, #ffffff 0%, #f8fafc 100%);
                    border: 1px solid rgba(255, 255, 255, 0.9);
                    border-radius: 12px;
                    box-shadow: var(--pu-depth-raised);
                    margin-bottom: 1rem;
                }
                .pu-header-left {
                    display: flex;
                    align-items: center;
                    gap: 0.55rem;
                }
                .pu-bare-icon-btn {
                    width: 30px;
                    height: 30px;
                    border-radius: 50%;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    color: #475569;
                    background: transparent;
                    border: none;
                    cursor: pointer;
                    transition: background 0.15s, color 0.15s;
                    flex-shrink: 0;
                }
                .pu-bare-icon-btn:hover {
                    background: rgba(15, 23, 42, 0.05);
                    color: #0f172a;
                }
                .pu-header-brand {
                    display: flex;
                    align-items: center;
                    gap: 0.45rem;
                }
                .pu-brand-icon {
                    color: #e11d48;
                    flex-shrink: 0;
                }
                .pu-title {
                    font-size: 0.96rem;
                    font-weight: 700;
                    color: #0f172a;
                    margin: 0;
                    line-height: 1.2;
                    letter-spacing: -0.01em;
                }
                .pu-clear-btn {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.3rem;
                    height: 30px;
                    padding: 0 0.65rem;
                    border-radius: 8px;
                    background: transparent;
                    color: #dc2626;
                    border: none;
                    font-size: 0.78rem;
                    font-weight: 600;
                    cursor: pointer;
                    transition: background 0.15s;
                }
                .pu-clear-btn:hover { background: #fef2f2; }

                /* Empty State */
                .pu-empty-wrap {
                    width: 100%;
                    display: flex;
                    flex-direction: column;
                    gap: 1rem;
                }
                .pu-dropzone {
                    position: relative;
                    height: 220px;
                    border: 1.5px solid rgba(244, 63, 94, 0.22);
                    border-radius: 16px;
                    background: radial-gradient(circle at center, #ffffff 0%, #f8fafc 100%);
                    box-shadow: var(--pu-depth-inset-lg);
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    text-align: center;
                    padding: 1.5rem;
                    cursor: pointer;
                    overflow: hidden;
                    transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
                }
                .pu-dropzone::before {
                    content: '';
                    position: absolute;
                    inset: 12px;
                    border: 1.5px dashed rgba(244, 63, 94, 0.26);
                    border-radius: 11px;
                    pointer-events: none;
                    transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
                }
                .pu-dropzone:hover,
                .pu-dropzone.is-dragging {
                    border-color: rgba(244, 63, 94, 0.48);
                    background: radial-gradient(circle at center, #ffffff 0%, #fff1f2 100%);
                }
                .pu-dropzone:hover::before,
                .pu-dropzone.is-dragging::before {
                    inset: 8px;
                    border-color: rgba(244, 63, 94, 0.52);
                }

                .pu-hero-emblem {
                    position: relative;
                    width: 82px;
                    height: 62px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    margin-bottom: 0.85rem;
                }
                .pu-paper-card {
                    position: absolute;
                    width: 34px;
                    height: 44px;
                    background: #ffffff;
                    border: 1px solid rgba(244, 63, 94, 0.16);
                    border-radius: 6px;
                    box-shadow: var(--pu-depth-raised-sm);
                    transition: transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
                    pointer-events: none;
                }
                .pu-paper-back {
                    left: 6px;
                    top: 8px;
                    transform: rotate(-11deg);
                    padding: 8px 6px;
                    display: flex;
                    flex-direction: column;
                    gap: 4px;
                }
                .pu-mini-line {
                    display: block;
                    height: 3px;
                    width: 100%;
                    border-radius: 2px;
                    background: #e2e8f0;
                }
                .pu-mini-line.short { width: 65%; }
                .pu-paper-front {
                    right: 6px;
                    top: 8px;
                    transform: rotate(11deg);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                }
                .pu-mini-unlock {
                    color: #f43f5e;
                    opacity: 0.78;
                    transform: rotate(-8deg);
                }
                .pu-dropzone:hover .pu-paper-back,
                .pu-dropzone.is-dragging .pu-paper-back {
                    transform: translate(-6px, -3px) rotate(-17deg);
                }
                .pu-dropzone:hover .pu-paper-front,
                .pu-dropzone.is-dragging .pu-paper-front {
                    transform: translate(6px, -3px) rotate(17deg);
                }
                .pu-dropzone-icon {
                    position: relative;
                    z-index: 2;
                    width: 46px;
                    height: 46px;
                    border-radius: 12px;
                    background: #ffffff;
                    color: #e11d48;
                    border: 1px solid rgba(244, 63, 94, 0.16);
                    box-shadow: var(--pu-depth-raised);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    transition: transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1), color 0.2s;
                }
                .pu-dropzone:hover .pu-dropzone-icon,
                .pu-dropzone.is-dragging .pu-dropzone-icon {
                    transform: translateY(-4px) scale(1.05);
                    color: #be123c;
                }
                .pu-dropzone-title {
                    font-size: 1rem;
                    font-weight: 700;
                    color: #0f172a;
                    margin: 0 0 0.25rem 0;
                    line-height: 1.3;
                    position: relative;
                    z-index: 2;
                }
                .pu-dropzone-title span { color: #e11d48; }
                .pu-dropzone-sub {
                    font-size: 0.8125rem;
                    color: #64748b;
                    margin: 0;
                    line-height: 1.4;
                    position: relative;
                    z-index: 2;
                }

                /* Capability Strip */
                .pu-capabilities {
                    display: grid;
                    grid-template-columns: repeat(3, 1fr);
                    gap: 1rem;
                }
                .pu-cap-item {
                    display: flex;
                    align-items: center;
                    gap: 0.75rem;
                    padding: 0.85rem 1.05rem;
                    background: linear-gradient(145deg, #ffffff 0%, #f8fafc 100%);
                    border: 1px solid rgba(255, 255, 255, 0.9);
                    border-radius: 13px;
                    box-shadow: var(--pu-depth-raised);
                    transition: transform 0.2s ease;
                }
                .pu-cap-item:hover { transform: translateY(-2px); }
                .pu-cap-bare-icon { flex-shrink: 0; }
                .pu-cap-bare-icon.is-rose { color: #e11d48; }
                .pu-cap-bare-icon.is-blue { color: #2563eb; }
                .pu-cap-bare-icon.is-green { color: #059669; }
                .pu-cap-text { min-width: 0; }
                .pu-cap-text h3 {
                    font-size: 0.82rem;
                    font-weight: 700;
                    color: #0f172a;
                    margin: 0;
                    line-height: 1.25;
                }
                .pu-cap-text p {
                    font-size: 0.72rem;
                    color: #64748b;
                    margin: 0.1rem 0 0 0;
                    line-height: 1.25;
                }

                /* Full-Width Active Workspace */
                .pu-workspace-grid {
                    display: grid;
                    grid-template-columns: 1fr;
                    gap: 1rem;
                    align-items: start;
                }
                @media (min-width: 900px) {
                    .pu-workspace-grid {
                        grid-template-columns: minmax(0, 1fr) 360px;
                        align-items: stretch;
                    }
                }

                .pu-card {
                    background: linear-gradient(145deg, #ffffff 0%, #f8fafc 100%);
                    border: 1px solid rgba(255, 255, 255, 0.9);
                    border-radius: 13px;
                    box-shadow: var(--pu-depth-raised);
                    overflow: hidden;
                }
                .pu-card.is-dragging {
                    border-color: #f43f5e;
                    box-shadow: 0 0 0 3px rgba(244, 63, 94, 0.15), var(--pu-depth-raised);
                }
                .pu-card-header {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.65rem;
                    padding: 0.6rem 0.9rem;
                    border-bottom: 1px solid rgba(226, 232, 240, 0.7);
                }
                .pu-card-head-left {
                    display: flex;
                    align-items: center;
                    gap: 0.5rem;
                    min-width: 0;
                }
                .pu-card-title {
                    font-size: 0.8rem;
                    font-weight: 700;
                    color: #0f172a;
                    flex-shrink: 0;
                }
                .pu-status-pill {
                    font-size: 0.68rem;
                    font-weight: 600;
                    padding: 0.16rem 0.55rem;
                    border-radius: 999px;
                    white-space: nowrap;
                }
                .pu-status-pill.is-ready { background: #ecfdf5; color: #059669; }
                .pu-status-pill.is-locked { background: #fff1f2; color: #e11d48; }

                /* Documents List */
                .pu-docs-card {
                    display: flex;
                    flex-direction: column;
                }
                .pu-add-btn {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.25rem;
                    height: 26px;
                    padding: 0 0.55rem;
                    border-radius: 7px;
                    background: transparent;
                    color: #e11d48;
                    border: none;
                    font-size: 0.75rem;
                    font-weight: 600;
                    cursor: pointer;
                    flex-shrink: 0;
                    transition: background 0.15s;
                }
                .pu-add-btn:hover { background: #fff1f2; }
                .pu-file-list {
                    display: flex;
                    flex-direction: column;
                    flex: 1;
                    max-height: 430px;
                    overflow-y: auto;
                }
                .pu-file-row-wrap {
                    border-bottom: 1px solid rgba(226, 232, 240, 0.65);
                    transition: background 0.15s;
                }
                .pu-file-row-wrap:last-child { border-bottom: none; }
                .pu-file-row {
                    display: flex;
                    align-items: center;
                    gap: 0.65rem;
                    padding: 0.65rem 0.9rem;
                }
                .pu-file-bare-icon { flex-shrink: 0; }
                .pu-file-bare-icon.is-ready { color: #10b981; }
                .pu-file-bare-icon.is-locked { color: #e11d48; }
                .pu-file-info {
                    flex: 1;
                    min-width: 0;
                }
                .pu-file-name {
                    font-size: 0.8rem;
                    font-weight: 600;
                    color: #0f172a;
                    margin: 0;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }
                .pu-file-meta {
                    font-size: 0.7rem;
                    color: #64748b;
                    margin: 0.1rem 0 0 0;
                }
                .pu-badge {
                    font-size: 0.66rem;
                    font-weight: 700;
                    padding: 0.16rem 0.5rem;
                    border-radius: 999px;
                    flex-shrink: 0;
                }
                .pu-badge.is-ready { background: #ecfdf5; color: #059669; }
                .pu-badge.is-locked { background: #fff1f2; color: #e11d48; }
                .pu-file-remove {
                    width: 24px;
                    height: 24px;
                    border-radius: 6px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    color: #94a3b8;
                    background: transparent;
                    border: none;
                    cursor: pointer;
                    flex-shrink: 0;
                    transition: background 0.15s, color 0.15s;
                }
                .pu-file-remove:hover {
                    background: #fee2e2;
                    color: #dc2626;
                }

                /* Inline Password Box */
                .pu-unlock-box {
                    margin: 0 0.9rem 0.75rem;
                    padding: 0.55rem 0.65rem;
                    background: #f8fafc;
                    box-shadow: var(--pu-depth-inset);
                    border-radius: 9px;
                }
                .pu-unlock-input-row {
                    display: flex;
                    align-items: center;
                    gap: 0.45rem;
                }
                .pu-pass-wrap {
                    position: relative;
                    flex: 1;
                    display: flex;
                    align-items: center;
                }
                .pu-input {
                    width: 100%;
                    height: 34px;
                    padding: 0 0.6rem;
                    border: 1px solid rgba(226, 232, 240, 0.65);
                    border-radius: 8px;
                    background: #ffffff;
                    box-shadow: var(--pu-depth-inset);
                    color: #0f172a;
                    font-size: 0.78rem;
                    font-weight: 500;
                    outline: none;
                    transition: border-color 0.15s, box-shadow 0.15s;
                    box-sizing: border-box;
                }
                .pu-input:focus {
                    border-color: #f43f5e;
                    box-shadow: var(--pu-depth-inset), 0 0 0 2px rgba(244, 63, 94, 0.14);
                }
                .pu-pass-input { padding-right: 2rem; }
                .pu-eye-btn {
                    position: absolute;
                    right: 0.45rem;
                    width: 24px;
                    height: 24px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    background: transparent;
                    border: none;
                    color: #94a3b8;
                    cursor: pointer;
                }
                .pu-eye-btn:hover { color: #475569; }
                .pu-verify-btn {
                    height: 34px;
                    padding: 0 0.85rem;
                    border-radius: 8px;
                    border: none;
                    background: linear-gradient(135deg, #f43f5e 0%, #e11d48 100%);
                    color: #ffffff;
                    font-size: 0.75rem;
                    font-weight: 600;
                    cursor: pointer;
                    flex-shrink: 0;
                    box-shadow: 0 3px 10px rgba(225, 29, 72, 0.25);
                    transition: transform 0.15s, box-shadow 0.15s;
                }
                .pu-verify-btn:hover {
                    transform: translateY(-1px);
                    box-shadow: 0 5px 14px rgba(225, 29, 72, 0.35);
                }
                .pu-inline-error {
                    margin: 0.35rem 0 0 0;
                    display: flex;
                    align-items: center;
                    gap: 0.3rem;
                    font-size: 0.7rem;
                    font-weight: 600;
                    color: #dc2626;
                }

                /* Right Sidebar */
                .pu-sidebar-card {
                    padding: 0.95rem;
                    height: 100%;
                    display: flex;
                    flex-direction: column;
                    justify-content: space-between;
                    box-sizing: border-box;
                }
                .pu-metrics-grid {
                    display: grid;
                    grid-template-columns: repeat(3, 1fr);
                    gap: 0.55rem;
                }
                .pu-metric-tile {
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    padding: 0.6rem 0.4rem;
                    background: #f8fafc;
                    box-shadow: var(--pu-depth-inset);
                    border-radius: 10px;
                }
                .pu-metric-label {
                    font-size: 0.66rem;
                    font-weight: 600;
                    color: #64748b;
                }
                .pu-metric-val {
                    font-size: 1rem;
                    font-weight: 700;
                    color: #0f172a;
                    margin-top: 0.1rem;
                }
                .pu-metric-val.is-green { color: #059669; }
                .pu-metric-val.is-rose { color: #e11d48; }

                .pu-output-section {
                    margin-top: 1rem;
                    padding-top: 0.9rem;
                    border-top: 1px solid rgba(226, 232, 240, 0.8);
                }
                .pu-field {
                    display: flex;
                    flex-direction: column;
                    gap: 0.28rem;
                }
                .pu-label {
                    font-size: 0.7rem;
                    font-weight: 600;
                    color: #475569;
                }
                .pu-suffix-group {
                    display: flex;
                    align-items: center;
                    height: 35px;
                    border: 1px solid rgba(226, 232, 240, 0.6);
                    border-radius: 8px;
                    background: #f8fafc;
                    box-shadow: var(--pu-depth-inset);
                    overflow: hidden;
                }
                .pu-suffix-group:focus-within {
                    border-color: #f43f5e;
                    background: #ffffff;
                    box-shadow: var(--pu-depth-inset), 0 0 0 2px rgba(244, 63, 94, 0.14);
                }
                .pu-suffix-input {
                    border: none !important;
                    background: transparent !important;
                    box-shadow: none !important;
                    height: 100%;
                    border-radius: 0;
                }
                .pu-suffix-tag {
                    padding: 0 0.55rem;
                    height: 100%;
                    display: flex;
                    align-items: center;
                    background: #eef2f6;
                    border-left: 1px solid rgba(226, 232, 240, 0.8);
                    font-size: 0.72rem;
                    font-weight: 600;
                    color: #64748b;
                    flex-shrink: 0;
                }

                .pu-primary-btn {
                    margin-top: 0.85rem;
                    width: 100%;
                    height: 40px;
                    border-radius: 10px;
                    border: none;
                    background: linear-gradient(135deg, #f43f5e 0%, #e11d48 100%);
                    color: #ffffff;
                    font-size: 0.82rem;
                    font-weight: 600;
                    box-shadow: 0 5px 15px rgba(225, 29, 72, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.25);
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    gap: 0.45rem;
                    cursor: pointer;
                    transition: all 0.2s ease;
                }
                .pu-primary-btn:hover:not(:disabled) {
                    background: linear-gradient(135deg, #e11d48 0%, #be123c 100%);
                    box-shadow: 0 8px 22px rgba(225, 29, 72, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.3);
                    transform: translateY(-1px);
                }
                .pu-primary-btn:disabled {
                    background: #cbd5e1;
                    color: #64748b;
                    box-shadow: none;
                    cursor: not-allowed;
                }
                .pu-helper-warn {
                    margin: 0.5rem 0 0 0;
                    text-align: center;
                    font-size: 0.7rem;
                    font-weight: 600;
                    color: #e11d48;
                }

                /* Creative Upload Progress Modal */
                .pu-modal-overlay {
                    position: fixed;
                    inset: 0;
                    background: rgba(15, 23, 42, 0.52);
                    backdrop-filter: blur(8px);
                    -webkit-backdrop-filter: blur(8px);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    padding: 1rem;
                    z-index: 200000;
                    animation: puFadeIn 0.18s ease-out;
                }
                @keyframes puFadeIn {
                    from { opacity: 0; }
                    to { opacity: 1; }
                }
                .pu-upload-card {
                    width: 100%;
                    max-width: 370px;
                    background: linear-gradient(145deg, #ffffff 0%, #f8fafc 100%);
                    border: 1px solid rgba(255, 255, 255, 0.95);
                    border-radius: 20px;
                    padding: 1.85rem 1.65rem 1.5rem;
                    text-align: center;
                    box-shadow: 0 24px 50px rgba(15, 23, 42, 0.22),
                                inset 0 1px 0 rgba(255, 255, 255, 1);
                }
                .pu-upload-visual {
                    position: relative;
                    width: 104px;
                    height: 104px;
                    margin: 0 auto 1.1rem;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                }
                .pu-progress-ring {
                    position: absolute;
                    inset: 0;
                    width: 100%;
                    height: 100%;
                    transform: rotate(-90deg);
                }
                .pu-ring-bg {
                    fill: none;
                    stroke: #e2e8f0;
                    stroke-width: 5;
                }
                .pu-ring-fill {
                    fill: none;
                    stroke-width: 5;
                    stroke-linecap: round;
                    transition: stroke-dashoffset 0.25s ease;
                    filter: drop-shadow(0 0 6px rgba(244, 63, 94, 0.35));
                }
                .pu-scan-doc {
                    position: relative;
                    width: 48px;
                    height: 60px;
                    background: #ffffff;
                    border: 1px solid rgba(244, 63, 94, 0.22);
                    border-radius: 7px;
                    box-shadow: 4px 4px 10px rgba(163, 177, 198, 0.35),
                                -3px -3px 8px rgba(255, 255, 255, 0.95);
                    padding: 10px 8px;
                    display: flex;
                    flex-direction: column;
                    justify-content: space-between;
                    overflow: hidden;
                }
                .pu-scan-lines {
                    display: flex;
                    flex-direction: column;
                    gap: 4px;
                }
                .pu-scan-lines span {
                    display: block;
                    height: 3px;
                    width: 100%;
                    background: #e2e8f0;
                    border-radius: 2px;
                }
                .pu-scan-lines span.short { width: 68%; }
                .pu-scan-seal {
                    align-self: center;
                    color: #94a3b8;
                    border: 1px dashed #cbd5e1;
                    border-radius: 4px;
                    padding: 3px 5px;
                    transition: all 0.25s ease;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                }
                .pu-scan-seal.is-stamped {
                    color: #e11d48;
                    background: #fff1f2;
                    border: 1px solid rgba(244, 63, 94, 0.45);
                    transform: scale(1.06);
                }
                .pu-scan-beam {
                    position: absolute;
                    left: 0;
                    right: 0;
                    height: 3px;
                    background: linear-gradient(90deg, transparent, #f43f5e, transparent);
                    box-shadow: 0 0 10px rgba(244, 63, 94, 0.75);
                    animation: puScanSweep 1.35s ease-in-out infinite;
                }
                @keyframes puScanSweep {
                    0% { top: 4px; opacity: 0.4; }
                    50% { top: calc(100% - 7px); opacity: 1; }
                    100% { top: 4px; opacity: 0.4; }
                }

                .pu-upload-badge-row {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 0.45rem;
                    margin-bottom: 0.55rem;
                }
                .pu-upload-count,
                .pu-upload-size {
                    font-size: 0.68rem;
                    font-weight: 700;
                    padding: 0.18rem 0.55rem;
                    border-radius: 999px;
                }
                .pu-upload-count { background: #fff1f2; color: #e11d48; }
                .pu-upload-size { background: #f1f5f9; color: #475569; }
                .pu-upload-title {
                    font-size: 1.02rem;
                    font-weight: 700;
                    color: #0f172a;
                    margin: 0 0 0.25rem 0;
                }
                .pu-upload-status {
                    font-size: 0.78rem;
                    color: #64748b;
                    margin: 0 0 1.15rem 0;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }
                .pu-depth-progress-wrap {
                    display: flex;
                    align-items: center;
                    gap: 0.65rem;
                }
                .pu-depth-progress-track {
                    flex: 1;
                    height: 10px;
                    background: #eef2f6;
                    border-radius: 999px;
                    box-shadow: inset 2px 2px 4px rgba(163, 177, 198, 0.35),
                                inset -2px -2px 4px rgba(255, 255, 255, 0.9);
                    overflow: hidden;
                    padding: 1.5px;
                }
                .pu-depth-progress-fill {
                    position: relative;
                    height: 100%;
                    border-radius: 999px;
                    background: linear-gradient(90deg, #f43f5e 0%, #e11d48 100%);
                    transition: width 0.2s ease;
                    overflow: hidden;
                }
                .pu-depth-progress-glow {
                    position: absolute;
                    top: 0;
                    right: 0;
                    width: 18px;
                    height: 100%;
                    background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.65));
                }
                .pu-depth-progress-pct {
                    font-size: 0.78rem;
                    font-weight: 700;
                    color: #e11d48;
                    min-width: 36px;
                    text-align: right;
                    font-variant-numeric: tabular-nums;
                }
                .pu-upload-stages {
                    margin-top: 1.15rem;
                    padding-top: 0.9rem;
                    border-top: 1px solid rgba(226, 232, 240, 0.8);
                    display: grid;
                    grid-template-columns: repeat(3, 1fr);
                    gap: 0.45rem;
                }
                .pu-stage-pill {
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    gap: 0.35rem;
                    padding: 0.35rem 0.45rem;
                    border-radius: 8px;
                    font-size: 0.7rem;
                    font-weight: 600;
                    color: #94a3b8;
                    background: #f8fafc;
                    box-shadow: inset 1px 1px 3px rgba(163, 177, 198, 0.2),
                                inset -1px -1px 3px rgba(255, 255, 255, 0.85);
                    transition: all 0.2s;
                }
                .pu-stage-dot {
                    width: 16px;
                    height: 16px;
                    border-radius: 50%;
                    background: #e2e8f0;
                    color: #64748b;
                    font-size: 0.62rem;
                    font-weight: 700;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                }
                .pu-stage-pill.is-current { color: #be123c; background: #fff1f2; }
                .pu-stage-pill.is-current .pu-stage-dot { background: #e11d48; color: #ffffff; }
                .pu-stage-pill.is-done { color: #059669; background: #ecfdf5; }
                .pu-stage-pill.is-done .pu-stage-dot { background: #10b981; color: #ffffff; }

                .pu-modal-spinner {
                    width: 50px;
                    height: 50px;
                    margin: 0 auto 1rem;
                    border-radius: 14px;
                    background: #fff1f2;
                    color: #e11d48;
                    box-shadow: 4px 4px 10px rgba(163, 177, 198, 0.3),
                                -4px -4px 10px rgba(255, 255, 255, 0.95);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                }

                .spin { animation: pu-spin 1s linear infinite; }
                @keyframes pu-spin {
                    from { transform: rotate(0deg); }
                    to { transform: rotate(360deg); }
                }

                /* Tablet & Mobile Responsiveness */
                @media (max-width: 768px) {
                    .pu-page { padding: 0.5rem 0.75rem 3rem; }
                    .pu-header {
                        position: sticky;
                        top: 0.5rem;
                        z-index: 50;
                        height: 44px;
                        margin-bottom: 0.75rem;
                    }
                    .pu-title { font-size: 0.9rem; }
                    .pu-clear-btn span { display: none; }
                    .pu-clear-btn {
                        width: 30px;
                        padding: 0;
                        justify-content: center;
                    }
                    .pu-dropzone { height: 185px; }
                    .pu-capabilities {
                        grid-template-columns: 1fr;
                        gap: 0.55rem;
                    }
                    .pu-file-list { max-height: 220px; }
                }
            `}</style>
        </main>
    );
};

export default PdfUnlock;
