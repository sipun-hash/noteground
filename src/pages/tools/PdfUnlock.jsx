import SEO from '../../components/SEO';
import { buildToolStructuredData } from '../../utils/seoSchemas';
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
    X, AlertCircle, Check, RotateCw, ChevronLeft, Unlock, Lock, Key,
    ShieldAlert, Eye, EyeOff, Plus, Download, ArrowRight, FileText,
    Minimize2, Droplets
} from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import { decryptPDF, isEncrypted } from '@pdfsmaller/pdf-decrypt';
import JSZip from 'jszip';
import { isPdfFile, formatBytesCompact } from '../../utils/pdfMergeHelpers';
import { sanitizeOutputFilename } from '../../utils/pdfSplitHelpers';
import { consumeHandoffFiles, getChainTargets, setHandoffFiles } from '../../services/toolHandoffStore';

const TOOL_CARD_META = {
    'pdf-viewer': { icon: Eye, desc: 'Read & annotate' },
    'pdf-compressor': { icon: Minimize2, desc: 'Reduce file size' },
    'pdf-watermark': { icon: Droplets, desc: 'Add text or stamp' },
    'pdf-protect': { icon: Lock, desc: 'Set password lock' }
};

const PdfUnlock = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const fileInputRef = useRef(null);
    const resultUrlRef = useRef(null);

    const [files, setFiles] = useState([]);
    const [uploading, setUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [uploadStatus, setUploadStatus] = useState('');
    const [verifyingIds, setVerifyingIds] = useState({});

    const [processing, setProcessing] = useState(false);
    const [processProgress, setProcessProgress] = useState(0);
    const [processStatus, setProcessStatus] = useState('');
    const [error, setError] = useState(null);
    const [success, setSuccess] = useState(null);
    const [outputName, setOutputName] = useState('unlocked_document');
    const [isDraggingOver, setIsDraggingOver] = useState(false);
    const [visiblePasswords, setVisiblePasswords] = useState({});

    const [completeResult, setCompleteResult] = useState(null);
    const [handoffBusyId, setHandoffBusyId] = useState(null);

    const revokeResultUrl = () => {
        if (resultUrlRef.current && typeof URL?.revokeObjectURL === 'function') {
            URL.revokeObjectURL(resultUrlRef.current);
            resultUrlRef.current = null;
        }
    };

    useEffect(() => {
        return () => revokeResultUrl();
    }, []);

    const processSelectedFiles = async (selectedFiles) => {
        if (!selectedFiles || selectedFiles.length === 0) return;

        const validCandidates = selectedFiles.filter((f) => {
            const valid = isPdfFile(f);
            if (!valid) {
                setError(`"${f.name}" is not a PDF.`);
                setTimeout(() => setError(null), 3000);
            }
            return valid;
        });

        if (validCandidates.length === 0) {
            if (fileInputRef.current) fileInputRef.current.value = '';
            return;
        }

        setCompleteResult(null);
        setUploading(true);
        setUploadProgress(10);
        setUploadStatus(`Inspecting ${validCandidates[0].name}...`);
        setError(null);

        const newFiles = [];
        for (let i = 0; i < validCandidates.length; i++) {
            const f = validCandidates[i];
            setUploadStatus(`Checking encryption on ${f.name}...`);
            try {
                const arrayBuffer = await f.arrayBuffer();
                const uint8Array = new Uint8Array(arrayBuffer);
                const info = await isEncrypted(uint8Array);
                const initiallyLocked = Boolean(info?.encrypted);

                let autoDecryptedBytes = initiallyLocked ? null : uint8Array;
                let restrictionsAutoCleared = false;

                // Automatically unlock owner-restriction-only PDFs that have an empty user password
                if (initiallyLocked) {
                    try {
                        autoDecryptedBytes = await decryptPDF(uint8Array, '');
                        restrictionsAutoCleared = true;
                    } catch {
                        autoDecryptedBytes = null;
                    }
                }

                newFiles.push({
                    id: `unlock-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                    name: f.name,
                    size: f.size,
                    uint8Array,
                    isLocked: initiallyLocked,
                    isUnlocked: !initiallyLocked || restrictionsAutoCleared,
                    restrictionsAutoCleared,
                    password: '',
                    decryptedBytes: autoDecryptedBytes,
                    error: null
                });
                setUploadProgress(Math.round(((i + 1) / validCandidates.length) * 100));
            } catch (err) {
                console.error('Failed to parse file:', err);
                setError(`Failed to read ${f.name}: ${err.message || 'Invalid PDF'}`);
                setTimeout(() => setError(null), 3500);
            }
        }

        if (newFiles.length > 0) {
            setFiles((prev) => {
                const merged = [...prev, ...newFiles];
                if (prev.length === 0 && newFiles.length === 1) {
                    setOutputName(`${newFiles[0].name.replace(/\.pdf$/i, '')}_unlocked`);
                } else if (merged.length > 1) {
                    setOutputName('unlocked_documents');
                }
                return merged;
            });
        }

        setUploading(false);
        setUploadProgress(0);
        setUploadStatus('');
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
    }, [location.search, navigate]);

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
        setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, password: val, error: null } : f)));
    };

    const handleUnlockFile = async (id, password) => {
        const targetFile = files.find((f) => f.id === id);
        if (!targetFile || verifyingIds[id]) return;

        setVerifyingIds((prev) => ({ ...prev, [id]: true }));
        setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, error: null } : f)));

        try {
            const decryptedBytes = await decryptPDF(targetFile.uint8Array, password);
            setFiles((prev) => prev.map((f) => (
                f.id === id
                    ? { ...f, isUnlocked: true, password, decryptedBytes, error: null }
                    : f
            )));
            setSuccess(`Unlocked ${targetFile.name}`);
            setTimeout(() => setSuccess(null), 2200);
        } catch {
            setFiles((prev) => prev.map((f) => (
                f.id === id ? { ...f, error: 'Incorrect password. Try again.' } : f
            )));
        } finally {
            setVerifyingIds((prev) => {
                const copy = { ...prev };
                delete copy[id];
                return copy;
            });
        }
    };

    const removeFile = (id) => {
        setFiles((prev) => prev.filter((f) => f.id !== id));
    };

    const handleClearAll = () => {
        revokeResultUrl();
        setFiles([]);
        setVisiblePasswords({});
        setCompleteResult(null);
        setError(null);
        setSuccess(null);
    };

    const triggerBlobDownload = (url, fileName) => {
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const handleProcessUnlock = async () => {
        if (files.length === 0 || files.some((f) => !f.isUnlocked)) return;

        setProcessing(true);
        setProcessProgress(10);
        setProcessStatus('Packaging unlocked files...');
        setError(null);

        try {
            const unlockedFilesData = [];
            for (let i = 0; i < files.length; i++) {
                const fileObj = files[i];
                const bytes = fileObj.decryptedBytes || fileObj.uint8Array;
                const safeItemBase = sanitizeOutputFilename(
                    fileObj.name.replace(/\.[^/.]+$/, ''),
                    'document'
                );
                unlockedFilesData.push({
                    name: `${safeItemBase}_unlocked.pdf`,
                    bytes
                });
                setProcessProgress(Math.round(((i + 1) / files.length) * 100));
            }

            revokeResultUrl();
            const outFiles = unlockedFilesData.map((item) => new File([item.bytes], item.name, {
                type: 'application/pdf',
                lastModified: Date.now()
            }));

            let downloadBlob;
            let finalName;

            if (unlockedFilesData.length === 1) {
                const rawBase = (outputName || '').trim().replace(/\.pdf$/i, '');
                finalName = rawBase
                    ? `${sanitizeOutputFilename(rawBase, 'unlocked_document')}.pdf`
                    : unlockedFilesData[0].name;
                downloadBlob = new Blob([unlockedFilesData[0].bytes], { type: 'application/pdf' });
            } else {
                setProcessStatus('Creating ZIP archive...');
                const zip = new JSZip();
                unlockedFilesData.forEach((item) => zip.file(item.name, item.bytes));
                downloadBlob = await zip.generateAsync({ type: 'blob' });
                const rawBase = sanitizeOutputFilename(
                    (outputName || 'unlocked_documents').trim().replace(/\.(zip|pdf)$/i, ''),
                    'unlocked_documents'
                );
                finalName = `${rawBase}.zip`;
            }

            const url = URL.createObjectURL(downloadBlob);
            resultUrlRef.current = url;
            triggerBlobDownload(url, finalName);

            setCompleteResult({
                fileName: finalName,
                fileCount: unlockedFilesData.length,
                sizeBytes: downloadBlob.size,
                outFiles
            });
            setSuccess('Unlocked PDF downloaded!');
            setTimeout(() => setSuccess(null), 2600);
        } catch (err) {
            console.error('Decryption saving failed:', err);
            setError(`Export failed: ${err.message || 'Verification error'}`);
        } finally {
            setProcessing(false);
            setProcessStatus('');
        }
    };

    const handleDownloadAgain = () => {
        if (!completeResult || !resultUrlRef.current) return;
        triggerBlobDownload(resultUrlRef.current, completeResult.fileName);
    };

    const chainTools = useMemo(
        () => getChainTargets('pdf-unlock', completeResult?.outFiles?.length || files.length || 1),
        [completeResult?.outFiles?.length, files.length]
    );

    const handleSendToTool = async (tool) => {
        if (!completeResult?.outFiles?.length || handoffBusyId) return;
        setHandoffBusyId(tool.id);
        try {
            setHandoffFiles(completeResult.outFiles, 'pdf-unlock');
            navigate(`${tool.route}?handoff=1`);
        } catch (err) {
            setError(err.message || 'Could not pass PDF to selected tool.');
        } finally {
            setHandoffBusyId(null);
        }
    };

    const lockedCount = files.filter((f) => f.isLocked && !f.isUnlocked).length;
    const readyCount = files.filter((f) => f.isUnlocked).length;

    return (
        <main className="container pop-in pdf-unlock-container">
            <SEO
                title="Unlock PDF - Remove Password & Restrictions Free"
                description="Remove password protection, owner restrictions, and security locks from authorized PDF files instantly online. 100% client-side on Noteground."
                canonicalPath="/workspace/pdf-unlock"
                structuredData={buildToolStructuredData({
                    name: 'Unlock PDF - Remove Password & Restrictions Free',
                    description: 'Remove password protection, owner restrictions, and security locks from authorized PDF files instantly online. 100% client-side on Noteground.',
                    path: '/workspace/pdf-unlock'
                })}
            />

            <header className="pu-header">
                <div className="pu-header-left">
                    <button
                        type="button"
                        onClick={() => (completeResult ? setCompleteResult(null) : navigate('/workspace'))}
                        className="pu-bare-back-btn"
                        aria-label={completeResult ? 'Back to Files' : 'Back to Workspace'}
                        title="Back"
                    >
                        <ChevronLeft size={20} strokeWidth={2.1} />
                    </button>
                    <div className="pu-header-brand">
                        <Unlock size={17} strokeWidth={2} className="pu-brand-icon" />
                        <h1 className="pu-title">Unlock PDF</h1>
                    </div>
                </div>

                {files.length > 0 && (
                    <button
                        type="button"
                        onClick={handleClearAll}
                        className="pu-bare-clear-btn"
                        title="Clear all files"
                    >
                        <X size={14} strokeWidth={2.1} />
                        <span>{completeResult ? 'New PDF' : 'Clear'}</span>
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

            {completeResult ? (
                <section className="pu-complete-wrap" aria-label="Unlocked PDF Ready">
                    <div className="pu-complete-card">
                        <div className="pu-complete-top">
                            <span className="pu-complete-badge">
                                <Check size={13} strokeWidth={2.5} />
                                <span>Download Complete</span>
                            </span>
                            <h2 className="pu-complete-heading">Your PDF is unlocked</h2>
                        </div>

                        <div className="pu-final-file-well">
                            <div className="pu-final-file-row">
                                <div className="pu-final-thumb">
                                    <Unlock size={20} color="#f43f5e" />
                                </div>
                                <div className="pu-final-meta-col">
                                    <p className="pu-final-filename">{completeResult.fileName}</p>
                                    <p className="pu-final-specs">
                                        {completeResult.fileCount} {completeResult.fileCount === 1 ? 'PDF' : 'PDFs'} · Locks removed · {formatBytesCompact(completeResult.sizeBytes)}
                                    </p>
                                </div>
                            </div>
                        </div>

                        <div className="pu-complete-actions">
                            <button
                                type="button"
                                onClick={handleDownloadAgain}
                                className="pu-export-btn pu-download-again-btn"
                            >
                                <Download size={15} />
                                <span>Download Again</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setCompleteResult(null)}
                                className="pu-secondary-pill-btn"
                            >
                                <ChevronLeft size={14} />
                                <span>Back to Files</span>
                            </button>
                        </div>
                    </div>

                    <div className="pu-other-tools-section">
                        <div className="pu-other-tools-header">
                            <h3>Other Tools</h3>
                            <button
                                type="button"
                                onClick={() => navigate('/workspace')}
                                className="pu-all-tools-link"
                            >
                                <span>All Tools</span>
                                <ArrowRight size={13} />
                            </button>
                        </div>

                        <div className="pu-other-tools-grid">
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
                                        className="pu-other-tool-card"
                                    >
                                        <span className="pu-other-tool-icon">
                                            {isBusy ? <RotateCw size={16} className="spin" /> : <ToolIcon size={16} strokeWidth={2} />}
                                        </span>
                                        <span className="pu-other-tool-text">
                                            <strong>{tool.label}</strong>
                                            <span>{meta.desc}</span>
                                        </span>
                                        <ArrowRight size={13} className="pu-other-tool-arrow" />
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </section>
            ) : files.length === 0 ? (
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
                        <div className="pu-hero-emblem" aria-hidden="true">
                            <div className="pu-paper-card pu-paper-back">
                                <span className="pu-mini-line" />
                                <span className="pu-mini-line short" />
                            </div>
                            <div className="pu-paper-card pu-paper-front">
                                <Unlock size={12} className="pu-mini-unlock" />
                            </div>
                            <div className="pu-dropzone-icon">
                                <Unlock size={20} strokeWidth={2} />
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
                            <Key size={14} className="pu-cap-bare-icon is-rose" />
                            <div className="pu-cap-text">
                                <h3>Password Removal</h3>
                                <p>Strip open &amp; edit locks</p>
                            </div>
                        </div>
                        <div className="pu-cap-item">
                            <Unlock size={14} className="pu-cap-bare-icon is-blue" />
                            <div className="pu-cap-text">
                                <h3>Instant Decrypt</h3>
                                <p>100% browser sandbox</p>
                            </div>
                        </div>
                        <div className="pu-cap-item">
                            <Check size={14} strokeWidth={2.2} className="pu-cap-bare-icon is-green" />
                            <div className="pu-cap-text">
                                <h3>Batch Export</h3>
                                <p>Single PDF or ZIP bundle</p>
                            </div>
                        </div>
                    </div>
                </section>
            ) : (
                <div className="pdfunlock-layout-grid has-files">
                    <div className="pdfunlock-main">
                        <section className="pu-files-section">
                            <div className="pu-section-bar">
                                <div className="pu-section-title-group">
                                    <h2 className="pu-section-title">Files</h2>
                                    <span className={`pu-status-badge ${lockedCount > 0 ? 'is-locked' : 'is-ready'}`}>
                                        {lockedCount > 0 ? `${lockedCount} locked` : `${readyCount} ready`}
                                    </span>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => fileInputRef.current?.click()}
                                    className="pu-add-pill-btn"
                                >
                                    <Plus size={13} /> Add PDFs
                                </button>
                            </div>

                            <div
                                className={`pu-files-well ${isDraggingOver ? 'is-dragging' : ''}`}
                                onDragOver={handleDragOver}
                                onDragLeave={handleDragLeave}
                                onDrop={handleDrop}
                            >
                                <div className="pu-files-list">
                                    {files.map((f) => {
                                        const showPass = Boolean(visiblePasswords[f.id]);
                                        const isVerifying = Boolean(verifyingIds[f.id]);
                                        return (
                                            <div key={f.id} className={`pu-file-card ${f.isUnlocked ? 'is-ready' : 'is-locked'}`}>
                                                <div className="pu-file-top">
                                                    <span className={`pu-file-icon ${f.isUnlocked ? 'is-ready' : 'is-locked'}`}>
                                                        {f.isUnlocked ? <Unlock size={15} strokeWidth={2} /> : <Lock size={15} strokeWidth={2} />}
                                                    </span>
                                                    <div className="pu-file-details">
                                                        <p className="pu-file-name" title={f.name}>{f.name}</p>
                                                        <p className="pu-file-meta">
                                                            {formatBytesCompact(f.size)} · {
                                                                f.restrictionsAutoCleared
                                                                    ? 'Restrictions cleared'
                                                                    : f.isUnlocked
                                                                    ? 'Ready'
                                                                    : 'Password needed'
                                                            }
                                                        </p>
                                                    </div>
                                                    <span className={`pu-badge ${f.isUnlocked ? 'is-ready' : 'is-locked'}`}>
                                                        {f.isUnlocked ? 'Ready' : 'Locked'}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() => removeFile(f.id)}
                                                        className="pu-file-remove-btn"
                                                        aria-label={`Remove ${f.name}`}
                                                        title="Remove"
                                                    >
                                                        <X size={13} />
                                                    </button>
                                                </div>

                                                {f.isLocked && !f.isUnlocked && (
                                                    <div className="pu-unlock-box">
                                                        <div className="pu-unlock-input-row">
                                                            <div className="pu-pass-wrap">
                                                                <input
                                                                    type={showPass ? 'text' : 'password'}
                                                                    value={f.password}
                                                                    onChange={(e) => handlePasswordChange(f.id, e.target.value)}
                                                                    onKeyDown={(e) => {
                                                                        if (e.key === 'Enter') handleUnlockFile(f.id, f.password);
                                                                    }}
                                                                    placeholder="Enter PDF password"
                                                                    className="pu-input pu-pass-input"
                                                                />
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setVisiblePasswords((prev) => ({ ...prev, [f.id]: !prev[f.id] }))}
                                                                    className="pu-eye-btn"
                                                                    aria-label={showPass ? 'Hide password' : 'Show password'}
                                                                >
                                                                    {showPass ? <EyeOff size={14} /> : <Eye size={14} />}
                                                                </button>
                                                            </div>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleUnlockFile(f.id, f.password)}
                                                                disabled={isVerifying}
                                                                className="pu-verify-btn"
                                                            >
                                                                {isVerifying ? <RotateCw size={13} className="spin" /> : 'Verify'}
                                                            </button>
                                                        </div>
                                                        {f.error && (
                                                            <p className="pu-inline-error">
                                                                <ShieldAlert size={12} />
                                                                <span>{f.error}</span>
                                                            </p>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        </section>

                        {(uploading || processing) && (
                            <div className="pu-inline-progress" role="status" aria-live="polite">
                                <div className="pu-inline-progress-top">
                                    <div className="pu-loader-head">
                                        <div className="pu-loader-emblem" aria-hidden="true">
                                            <Unlock size={14} />
                                            <span className="pu-loader-scan" />
                                        </div>
                                        <span className="pu-loader-title">
                                            {processing ? processStatus || 'Preparing output...' : uploadStatus || 'Checking PDF...'}
                                        </span>
                                    </div>
                                    <span className="pu-inline-progress-pct">
                                        {processing ? processProgress : uploadProgress}%
                                    </span>
                                </div>
                                <div className="pu-inline-track">
                                    <div
                                        className="pu-inline-fill"
                                        style={{ width: `${Math.max(8, processing ? processProgress : uploadProgress)}%` }}
                                    />
                                </div>
                            </div>
                        )}
                    </div>

                    <aside className="pdfunlock-sidebar">
                        <div className="pu-summary-card">
                            <div className="pu-summary-head">
                                <h3 className="pu-summary-title">Export</h3>
                                <span className="pu-summary-count">
                                    {readyCount}/{files.length} ready
                                </span>
                            </div>

                            <div className="pu-metrics-grid">
                                <div className="pu-metric-tile">
                                    <span>Files</span>
                                    <strong>{files.length}</strong>
                                </div>
                                <div className="pu-metric-tile">
                                    <span>Ready</span>
                                    <strong className="is-green">{readyCount}</strong>
                                </div>
                                <div className="pu-metric-tile">
                                    <span>Locked</span>
                                    <strong className={lockedCount > 0 ? 'is-rose' : ''}>{lockedCount}</strong>
                                </div>
                            </div>

                            <div className="pu-field-group">
                                <label className="pu-field-label" htmlFor="pu-output-name">File name</label>
                                <div className="pu-filename-row">
                                    <input
                                        id="pu-output-name"
                                        type="text"
                                        value={outputName}
                                        onChange={(e) => setOutputName(e.target.value)}
                                        placeholder="unlocked_document"
                                        className="pu-input"
                                    />
                                    <span className="pu-ext-badge">{files.length > 1 ? '.zip' : '.pdf'}</span>
                                </div>
                            </div>

                            <button
                                type="button"
                                className={`pu-export-btn ${processing ? 'is-processing' : ''}`}
                                onClick={handleProcessUnlock}
                                disabled={processing || files.length === 0 || lockedCount > 0}
                            >
                                {processing ? (
                                    <>
                                        <RotateCw className="spin" size={15} />
                                        <span>Saving {processProgress}%</span>
                                    </>
                                ) : (
                                    <>
                                        <Download size={15} />
                                        <span>Unlock &amp; Download</span>
                                    </>
                                )}
                            </button>

                            {lockedCount > 0 && (
                                <p className="pu-helper-warn">
                                    Enter &amp; verify password for {lockedCount} locked {lockedCount === 1 ? 'file' : 'files'}
                                </p>
                            )}
                        </div>
                    </aside>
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

            <style>{`
                /* Unlock PDF - Workspace Rose Depth UI Palette */
                .pdf-unlock-container {
                    min-height: 100vh;
                    min-height: 100svh;
                    display: flex;
                    flex-direction: column;
                    padding-top: 0.75rem;
                    padding-bottom: 3.5rem;
                    --pu-depth-card: 0 10px 26px -14px rgba(15, 23, 42, 0.14), 0 4px 12px -6px rgba(244, 63, 94, 0.16), inset 0 1px 0 #ffffff;
                    --pu-depth-inset-lg: inset 0 4px 10px rgba(244, 63, 94, 0.09), inset 0 -1px 0 rgba(255, 255, 255, 0.88);
                    --pu-depth-inset-sm: inset 0 2px 5px rgba(244, 63, 94, 0.08);
                }

                .pu-header {
                    position: sticky; top: 0; z-index: 40; display: flex; align-items: center; justify-content: space-between;
                    gap: 0.75rem; padding: 0.45rem 0 0.75rem; margin-bottom: 0.85rem;
                    background: linear-gradient(180deg, rgba(248, 250, 252, 0.96) 72%, rgba(248, 250, 252, 0) 100%);
                    backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
                }
                .pu-header-left { display: flex; align-items: center; gap: 0.5rem; min-width: 0; }
                .pu-bare-back-btn {
                    width: 30px; height: 30px; padding: 0; border: none; border-radius: 999px; background: transparent;
                    color: #334155; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
                    flex-shrink: 0; transition: transform 0.16s ease, color 0.16s ease;
                }
                .pu-bare-back-btn:hover { color: #f43f5e; transform: translateX(-1px); }
                .pu-header-brand { display: inline-flex; align-items: center; gap: 0.45rem; min-width: 0; }
                .pu-brand-icon { color: #f43f5e; flex-shrink: 0; }
                .pu-title { font-size: 1.05rem; font-weight: 550; color: #0f172a; margin: 0; line-height: 1.2; letter-spacing: -0.015em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .pu-bare-clear-btn {
                    display: inline-flex; align-items: center; gap: 0.28rem; padding: 0.25rem 0.2rem; border: none;
                    background: transparent; color: #f43f5e; font-size: 0.78rem; font-weight: 500; cursor: pointer;
                    flex-shrink: 0; transition: opacity 0.16s ease, transform 0.16s ease;
                }
                .pu-bare-clear-btn:hover { opacity: 0.8; transform: translateY(-1px); }

                /* Empty State Dropzone */
                .pu-empty-wrap { width: 100%; max-width: 680px; margin: auto; display: flex; flex-direction: column; gap: 1rem; }
                .pu-dropzone {
                    position: relative; height: 164px; border: 1.5px dashed rgba(244, 63, 94, 0.34); border-radius: 22px;
                    background: linear-gradient(135deg, rgb(255, 241, 242) 0%, rgb(255, 228, 230) 52%, rgb(255, 237, 240) 100%);
                    display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center;
                    padding: 1.15rem 1.25rem; cursor: pointer;
                    box-shadow: var(--pu-depth-inset-lg), 0 12px 26px -16px rgba(244, 63, 94, 0.24);
                    transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.2s ease, box-shadow 0.2s ease;
                    overflow: hidden;
                }
                .pu-dropzone::before { content: ''; position: absolute; inset: 8px; border-radius: 16px; border: 1px dashed rgba(244, 63, 94, 0.16); pointer-events: none; }
                .pu-dropzone:hover, .pu-dropzone.is-dragging { transform: translateY(-2px); border-color: #f43f5e; box-shadow: var(--pu-depth-inset-lg), 0 18px 34px -14px rgba(244, 63, 94, 0.32); }
                .pu-hero-emblem { position: relative; width: 82px; height: 50px; display: flex; align-items: center; justify-content: center; margin-bottom: 0.65rem; }
                .pu-paper-card {
                    position: absolute; width: 32px; height: 38px; border-radius: 6px; background: #ffffff;
                    border: 1px solid rgba(244, 63, 94, 0.2); box-shadow: 0 6px 14px -6px rgba(15, 23, 42, 0.16);
                    padding: 5px 4px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px;
                    transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
                }
                .pu-paper-back { transform: translate(-18px, 3px) rotate(-13deg); opacity: 0.9; }
                .pu-paper-front { transform: translate(18px, 3px) rotate(13deg); opacity: 0.94; }
                .pu-mini-line { display: block; height: 3px; width: 100%; border-radius: 2px; background: #e2e8f0; }
                .pu-mini-line.short { width: 65%; }
                .pu-mini-unlock { color: #f43f5e; }
                .pu-dropzone:hover .pu-paper-back, .pu-dropzone.is-dragging .pu-paper-back { transform: translate(-22px, 0) rotate(-17deg); }
                .pu-dropzone:hover .pu-paper-front, .pu-dropzone.is-dragging .pu-paper-front { transform: translate(22px, 0) rotate(17deg); }
                .pu-dropzone-icon {
                    position: relative; z-index: 2; width: 44px; height: 44px; border-radius: 13px;
                    background: linear-gradient(135deg, #fb7185 0%, #f43f5e 100%); color: #ffffff;
                    border: 1px solid rgba(255, 255, 255, 0.35);
                    box-shadow: 0 8px 18px -6px rgba(244, 63, 94, 0.38), inset 0 1px 0 rgba(255, 255, 255, 0.32);
                    display: flex; align-items: center; justify-content: center;
                }
                .pu-dropzone-title { font-size: 1rem; font-weight: 550; color: #0f172a; margin: 0 0 0.2rem; line-height: 1.3; position: relative; z-index: 2; }
                .pu-dropzone-title span { color: #f43f5e; }
                .pu-dropzone-sub { font-size: 0.78rem; font-weight: 450; color: #475569; margin: 0; line-height: 1.4; position: relative; z-index: 2; }

                .pu-capabilities { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.5rem; width: 100%; }
                .pu-cap-item {
                    display: inline-flex; align-items: center; justify-content: center; gap: 0.38rem; padding: 0.42rem 0.55rem;
                    background: linear-gradient(180deg, #ffffff 0%, rgb(255, 245, 246) 100%);
                    border: 1px solid rgba(244, 63, 94, 0.14); border-radius: 999px;
                    box-shadow: 0 4px 10px -6px rgba(244, 63, 94, 0.14), inset 0 1px 0 #ffffff; min-width: 0;
                }
                .pu-cap-bare-icon { flex-shrink: 0; }
                .pu-cap-bare-icon.is-rose { color: #f43f5e; }
                .pu-cap-bare-icon.is-blue { color: #3b82f6; }
                .pu-cap-bare-icon.is-green { color: #10b981; }
                .pu-cap-text { min-width: 0; }
                .pu-cap-text h3 { font-size: 0.72rem; font-weight: 500; color: #334155; margin: 0; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .pu-cap-text p { display: none; }

                /* Responsive 2-Col Studio Layout */
                .pdfunlock-layout-grid { display: grid; grid-template-columns: 1fr; gap: 1.2rem; align-items: start; max-width: 100%; overflow: hidden; }
                .pdfunlock-main { max-width: 100%; overflow: hidden; min-width: 0; }
                .pdfunlock-sidebar { min-width: 0; width: 100%; }
                @media (min-width: 960px) {
                    .pdfunlock-layout-grid.has-files { grid-template-columns: minmax(0, 1fr) 300px; }
                }

                .pu-section-bar { display: flex; align-items: center; justify-content: space-between; gap: 0.65rem; margin-bottom: 0.6rem; }
                .pu-section-title-group { display: flex; align-items: center; gap: 0.45rem; min-width: 0; }
                .pu-section-title { margin: 0; font-size: 0.86rem; font-weight: 550; color: #0f172a; }
                .pu-status-badge { font-size: 0.68rem; font-weight: 550; padding: 0.15rem 0.52rem; border-radius: 999px; }
                .pu-status-badge.is-locked { color: #f43f5e; background: rgba(244, 63, 94, 0.1); }
                .pu-status-badge.is-ready { color: #059669; background: #ecfdf5; border: 1px solid rgba(16, 185, 129, 0.22); }
                .pu-add-pill-btn {
                    display: inline-flex; align-items: center; gap: 0.3rem; padding: 0.35rem 0.78rem; border-radius: 999px;
                    border: 1px solid rgba(244, 63, 94, 0.22); background: linear-gradient(135deg, rgba(244, 63, 94, 0.08) 0%, rgba(244, 63, 94, 0.16) 100%);
                    color: #f43f5e; font-size: 0.72rem; font-weight: 550; cursor: pointer;
                }

                .pu-files-well {
                    background: linear-gradient(135deg, rgb(255, 241, 242) 0%, rgb(255, 228, 230) 52%, rgb(255, 237, 240) 100%);
                    border: 1.5px solid rgba(244, 63, 94, 0.16); border-radius: 18px; padding: 0.7rem;
                    box-shadow: var(--pu-depth-inset-lg);
                }
                .pu-files-list { display: flex; flex-direction: column; gap: 0.6rem; }
                .pu-file-card {
                    background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.08); border-left: 3px solid #f43f5e; border-radius: 0;
                    padding: 0.65rem 0.78rem; box-shadow: 0 6px 14px -8px rgba(15, 23, 42, 0.12), inset 0 1px 0 #ffffff;
                    display: flex; flex-direction: column; gap: 0.6rem;
                }
                .pu-file-card.is-ready { border-left-color: #10b981; }
                .pu-file-top { display: flex; align-items: center; gap: 0.55rem; }
                .pu-file-icon { display: flex; align-items: center; flex-shrink: 0; }
                .pu-file-icon.is-locked { color: #f43f5e; }
                .pu-file-icon.is-ready { color: #10b981; }
                .pu-file-details { flex: 1; min-width: 0; }
                .pu-file-name { font-size: 0.78rem; font-weight: 550; color: #0f172a; margin: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .pu-file-meta { font-size: 0.66rem; font-weight: 450; color: #64748b; margin: 0.06rem 0 0; }
                .pu-badge { font-size: 0.64rem; font-weight: 600; padding: 0.16rem 0.48rem; border-radius: 999px; flex-shrink: 0; }
                .pu-badge.is-locked { color: #f43f5e; background: rgb(255, 241, 242); }
                .pu-badge.is-ready { color: #059669; background: #ecfdf5; }
                .pu-file-remove-btn {
                    width: 24px; height: 24px; border-radius: 999px; border: none; background: transparent; color: #94a3b8;
                    display: flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0;
                }
                .pu-file-remove-btn:hover { color: #f43f5e; background: rgba(244, 63, 94, 0.1); }

                .pu-unlock-box { display: flex; flex-direction: column; gap: 0.38rem; padding-top: 0.25rem; border-top: 1px dashed rgba(244, 63, 94, 0.18); }
                .pu-unlock-input-row { display: flex; align-items: center; gap: 0.45rem; }
                .pu-pass-wrap { position: relative; flex: 1; display: flex; align-items: center; min-width: 0; }
                .pu-input {
                    width: 100%; min-width: 0; padding: 0.48rem 0.65rem; font-size: 0.76rem; font-weight: 500;
                    border: 1px solid rgba(15, 23, 42, 0.12); border-radius: 10px; outline: none; color: #0f172a; background: #ffffff; box-sizing: border-box;
                }
                .pu-pass-input { padding-right: 2.1rem; }
                .pu-input:focus { border-color: #f43f5e; box-shadow: 0 0 0 3px rgba(244, 63, 94, 0.12); }
                .pu-eye-btn {
                    position: absolute; right: 0.4rem; border: none; background: transparent; color: #64748b;
                    width: 24px; height: 24px; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
                }
                .pu-verify-btn {
                    border: none; border-radius: 10px; padding: 0.48rem 0.9rem; font-size: 0.74rem; font-weight: 550; color: #ffffff;
                    background: linear-gradient(135deg, #fb7185 0%, #f43f5e 100%); cursor: pointer; flex-shrink: 0;
                    display: inline-flex; align-items: center; justify-content: center; min-width: 64px;
                }
                .pu-verify-btn:disabled { opacity: 0.5; cursor: wait; }
                .pu-inline-error { margin: 0; font-size: 0.69rem; font-weight: 550; color: #e11d48; display: inline-flex; align-items: center; gap: 0.3rem; }

                /* Non-blocking Inline Progress Banner */
                .pu-inline-progress {
                    background: linear-gradient(135deg, #ffffff 0%, rgb(255, 245, 246) 55%, rgb(255, 234, 237) 100%);
                    border: 1px solid rgba(244, 63, 94, 0.18); border-radius: 16px; padding: 0.7rem 0.9rem; margin-top: 0.85rem;
                    box-shadow: 0 10px 22px -12px rgba(244, 63, 94, 0.2), inset 0 1px 0 #ffffff;
                }
                .pu-inline-progress-top { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; margin-bottom: 0.5rem; }
                .pu-loader-head { display: flex; align-items: center; gap: 0.55rem; min-width: 0; flex: 1; }
                .pu-loader-emblem { position: relative; width: 28px; height: 28px; border-radius: 8px; background: rgba(244, 63, 94, 0.1); color: #f43f5e; display: flex; align-items: center; justify-content: center; overflow: hidden; }
                .pu-loader-scan { position: absolute; left: 2px; right: 2px; height: 2px; background: #f43f5e; animation: puScanBeam 1.2s ease-in-out infinite; }
                .pu-loader-title { font-size: 0.75rem; font-weight: 550; color: #0f172a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .pu-inline-progress-pct { font-size: 0.72rem; font-weight: 600; color: #f43f5e; }
                .pu-inline-track { width: 100%; height: 6px; border-radius: 999px; background: rgba(244, 63, 94, 0.12); overflow: hidden; }
                .pu-inline-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, #fda4af 0%, #fb7185 45%, #f43f5e 100%); transition: width 0.2s ease; }
                @keyframes puScanBeam { 0%, 100% { top: 4px; opacity: 0.4; } 50% { top: calc(100% - 6px); opacity: 1; } }

                /* Sidebar Export Card */
                .pu-summary-card {
                    background: linear-gradient(180deg, #ffffff 0%, rgb(255, 248, 249) 100%);
                    border: 1px solid rgba(244, 63, 94, 0.16); border-radius: 20px; padding: 1.1rem;
                    box-shadow: var(--pu-depth-card); position: sticky; top: 3.4rem; width: 100%; box-sizing: border-box;
                }
                .pu-summary-head { display: flex; align-items: baseline; justify-content: space-between; gap: 0.5rem; margin-bottom: 0.85rem; }
                .pu-summary-title { font-size: 0.92rem; font-weight: 550; margin: 0; color: #0f172a; }
                .pu-summary-count { font-size: 0.7rem; font-weight: 550; color: #059669; }

                .pu-metrics-grid {
                    display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.42rem; padding: 0.55rem;
                    background: linear-gradient(135deg, rgb(255, 241, 242) 0%, rgb(255, 228, 230) 100%);
                    border-radius: 14px; box-shadow: var(--pu-depth-inset-sm); margin-bottom: 0.9rem;
                }
                .pu-metric-tile { background: #ffffff; border-radius: 10px; padding: 0.45rem 0.35rem; text-align: center; display: flex; flex-direction: column; gap: 0.1rem; }
                .pu-metric-tile span { font-size: 0.62rem; font-weight: 500; color: #64748b; }
                .pu-metric-tile strong { font-size: 0.88rem; font-weight: 600; color: #0f172a; }
                .pu-metric-tile strong.is-green { color: #059669; }
                .pu-metric-tile strong.is-rose { color: #f43f5e; }

                .pu-field-group { margin-bottom: 0.88rem; }
                .pu-field-label { display: block; font-size: 0.7rem; font-weight: 500; color: #475569; margin-bottom: 0.35rem; }
                .pu-filename-row { display: flex; align-items: center; gap: 0.4rem; }
                .pu-ext-badge { font-size: 0.68rem; font-weight: 550; color: #f43f5e; background: rgba(244, 63, 94, 0.1); padding: 0.4rem 0.55rem; border-radius: 10px; flex-shrink: 0; }

                .pu-export-btn {
                    width: 100%; border: none; padding: 0.74rem 1rem; font-weight: 550;
                    display: flex; align-items: center; justify-content: center; gap: 7px;
                    cursor: pointer; transition: all 0.2s ease; font-size: 0.82rem; border-radius: 999px; color: #ffffff;
                    background: linear-gradient(135deg, #fb7185 0%, #f43f5e 100%);
                    box-shadow: 0 8px 18px -6px rgba(244, 63, 94, 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.32);
                }
                .pu-export-btn:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 10px 22px -6px rgba(244, 63, 94, 0.44), inset 0 1px 0 rgba(255, 255, 255, 0.32); }
                .pu-export-btn:disabled { opacity: 0.45; cursor: not-allowed; background: #cbd5e1 !important; box-shadow: none !important; color: #64748b !important; }
                .pu-helper-warn { margin: 0.55rem 0 0; font-size: 0.68rem; font-weight: 500; color: #e11d48; text-align: center; }

                /* Post-Download Completion & Other Tools */
                .pu-complete-wrap { width: 100%; max-width: 720px; margin: 0.75rem auto 0; display: flex; flex-direction: column; gap: 1.5rem; }
                .pu-complete-card {
                    background: linear-gradient(180deg, #ffffff 0%, rgb(255, 248, 249) 100%);
                    border: 1px solid rgba(244, 63, 94, 0.16); border-radius: 22px; padding: 1.35rem;
                    box-shadow: var(--pu-depth-card); display: flex; flex-direction: column; gap: 1rem;
                }
                .pu-complete-top { display: flex; flex-direction: column; align-items: flex-start; gap: 0.45rem; }
                .pu-complete-badge { display: inline-flex; align-items: center; gap: 0.35rem; padding: 0.28rem 0.72rem; border-radius: 999px; background: #ecfdf5; border: 1px solid rgba(16, 185, 129, 0.22); color: #059669; font-size: 0.72rem; font-weight: 550; }
                .pu-complete-heading { margin: 0; font-size: 1.12rem; font-weight: 600; color: #0f172a; letter-spacing: -0.015em; }
                .pu-final-file-well {
                    background: linear-gradient(135deg, rgb(255, 241, 242) 0%, rgb(255, 228, 230) 52%, rgb(255, 237, 240) 100%);
                    border: 1px solid rgba(244, 63, 94, 0.16); border-radius: 16px; padding: 0.85rem; box-shadow: var(--pu-depth-inset-lg);
                }
                .pu-final-file-row { background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.08); border-radius: 0; padding: 0.7rem 0.85rem; display: flex; align-items: center; gap: 0.85rem; box-shadow: 0 6px 14px -8px rgba(15, 23, 42, 0.12); }
                .pu-final-thumb { width: 44px; height: 54px; border: 1px solid rgba(244, 63, 94, 0.2); border-radius: 0; background: rgb(255, 241, 242); display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
                .pu-final-meta-col { min-width: 0; flex: 1; }
                .pu-final-filename { margin: 0 0 0.22rem; font-size: 0.92rem; font-weight: 600; color: #0f172a; word-break: break-word; }
                .pu-final-specs { margin: 0; font-size: 0.74rem; font-weight: 450; color: #64748b; }
                .pu-complete-actions { display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap; }
                .pu-download-again-btn { flex: 1; min-width: 170px; }
                .pu-secondary-pill-btn {
                    display: inline-flex; align-items: center; justify-content: center; gap: 0.32rem; padding: 0.72rem 1.05rem;
                    border-radius: 999px; border: 1px solid rgba(15, 23, 42, 0.12); background: #ffffff; color: #334155;
                    font-size: 0.8rem; font-weight: 550; cursor: pointer; transition: all 0.18s ease;
                }
                .pu-secondary-pill-btn:hover { border-color: rgba(244, 63, 94, 0.35); color: #f43f5e; }

                .pu-other-tools-section { display: flex; flex-direction: column; gap: 0.72rem; }
                .pu-other-tools-header { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
                .pu-other-tools-header h3 { margin: 0; font-size: 0.9rem; font-weight: 550; color: #0f172a; }
                .pu-all-tools-link { display: inline-flex; align-items: center; gap: 0.28rem; border: none; background: transparent; color: #f43f5e; font-size: 0.76rem; font-weight: 550; cursor: pointer; padding: 0.2rem 0.1rem; }
                .pu-other-tools-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(195px, 1fr)); gap: 0.65rem; }
                .pu-other-tool-card {
                    display: flex; align-items: center; gap: 0.65rem; padding: 0.72rem 0.85rem; background: #ffffff;
                    border: 1px solid rgba(15, 23, 42, 0.08); border-radius: 16px;
                    box-shadow: 0 6px 16px -10px rgba(15, 23, 42, 0.12), inset 0 1px 0 #ffffff; cursor: pointer; text-align: left;
                    transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
                }
                .pu-other-tool-card:hover { transform: translateY(-2px); border-color: rgba(244, 63, 94, 0.3); box-shadow: 0 10px 22px -10px rgba(244, 63, 94, 0.22); }
                .pu-other-tool-icon { width: 34px; height: 34px; border-radius: 10px; background: rgba(244, 63, 94, 0.1); color: #f43f5e; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
                .pu-other-tool-text { display: flex; flex-direction: column; min-width: 0; flex: 1; }
                .pu-other-tool-text strong { font-size: 0.78rem; font-weight: 550; color: #0f172a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .pu-other-tool-text span { font-size: 0.67rem; font-weight: 450; color: #64748b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .pu-other-tool-arrow { color: #94a3b8; flex-shrink: 0; }

                .error-toast { position: fixed; bottom: 2rem; left: 50%; transform: translateX(-50%); background: #ffffff; padding: 0.85rem 1.35rem; border-radius: 14px; box-shadow: 0 20px 40px rgba(15, 23, 42, 0.14); display: flex; align-items: center; gap: 10px; z-index: 10000; border: 1px solid #fee2e2; font-size: 0.82rem; }
                .success-toast { position: fixed; bottom: 2rem; left: 50%; transform: translateX(-50%); color: #ffffff; padding: 0.78rem 1.35rem; border-radius: 999px; display: flex; align-items: center; gap: 10px; z-index: 10000; font-size: 0.82rem; font-weight: 550; box-shadow: 0 20px 40px rgba(15, 23, 42, 0.2); background: #0f172a; }
                .toast-close-btn { background: none; border: none; color: #94a3b8; cursor: pointer; }
                .spin { animation: spin 1s linear infinite; }
                @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }

                @media (max-width: 768px) {
                    .pdf-unlock-container { padding-top: 0 !important; padding-bottom: 5.5rem !important; }
                    .pu-header { margin: 0 -0.75rem 0.85rem; padding: calc(env(safe-area-inset-top, 0px) + 0.65rem) 0.75rem 0.65rem; }
                    .pu-title { font-size: 0.94rem; }
                    .pu-dropzone { height: 148px; }
                    .pu-cap-item { padding: 0.38rem 0.42rem; gap: 0.3rem; }
                    .pu-cap-text h3 { font-size: 0.66rem; }
                    .pu-files-well { padding: 0.55rem; border-radius: 16px; }
                    .pu-summary-card { position: static; margin-top: 0.25rem; padding: 1rem; }
                    .pu-complete-card { padding: 1rem; border-radius: 18px; }
                    .pu-other-tools-grid { grid-template-columns: 1fr; }
                }
            `}</style>
        </main>
    );
};

export default PdfUnlock;
