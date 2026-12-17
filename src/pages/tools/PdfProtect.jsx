import SEO from '../../components/SEO';
import { buildToolStructuredData } from '../../utils/seoSchemas';
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { createPortal } from 'react-dom';
import {
    ChevronLeft, X, Lock, ShieldCheck, Eye, EyeOff,
    FileText, Check, AlertCircle, RotateCw, Key, Plus,
    Download, ArrowRight, Minimize2, Droplets, Unlock
} from 'lucide-react';
import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import { encryptPdfSafe } from '../../utils/pdfEncryptSafe';
import { isPdfFile, formatBytesCompact } from '../../utils/pdfMergeHelpers';
import { sanitizeOutputFilename } from '../../utils/pdfSplitHelpers';
import { consumeHandoffFiles, getChainTargets, setHandoffFiles } from '../../services/toolHandoffStore';

const TOOL_CARD_META = {
    'pdf-viewer': { icon: Eye, desc: 'Read & annotate' },
    'pdf-compressor': { icon: Minimize2, desc: 'Reduce file size' },
    'pdf-watermark': { icon: Droplets, desc: 'Add text or stamp' },
    'pdf-unlock': { icon: Unlock, desc: 'Remove security' }
};

const getPasswordStrength = (pw) => {
    const val = String(pw || '');
    if (!val) return { label: '', tone: 'none' };
    let score = 0;
    if (val.length >= 6) score += 1;
    if (val.length >= 10) score += 1;
    if (/[A-Z]/.test(val) && /[a-z]/.test(val)) score += 1;
    if (/[0-9]/.test(val) || /[^A-Za-z0-9]/.test(val)) score += 1;
    if (score <= 1) return { label: 'Weak', tone: 'weak' };
    if (score <= 2) return { label: 'Fair', tone: 'fair' };
    return { label: 'Strong', tone: 'strong' };
};

const PdfProtect = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const fileInputRef = useRef(null);
    const resultUrlRef = useRef(null);

    const [files, setFiles] = useState([]);
    const [uploading, setUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [uploadStatus, setUploadStatus] = useState('');

    const [processing, setProcessing] = useState(false);
    const [processProgress, setProcessProgress] = useState(0);
    const [processStatus, setProcessStatus] = useState('');
    const [error, setError] = useState(null);
    const [success, setSuccess] = useState(null);
    const [isDraggingOver, setIsDraggingOver] = useState(false);

    // Security settings
    const [userPassword, setUserPassword] = useState('');
    const [ownerPassword, setOwnerPassword] = useState('');
    const [allowPrinting, setAllowPrinting] = useState(true);
    const [algorithm, setAlgorithm] = useState('RC4');
    const [outputName, setOutputName] = useState('protected_document');
    const [showUserPass, setShowUserPass] = useState(false);
    const [showOwnerPass, setShowOwnerPass] = useState(false);

    // Completion & handoff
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
        setUploadStatus(`Reading ${validCandidates[0].name}...`);

        const newFiles = [];
        for (let i = 0; i < validCandidates.length; i++) {
            const file = validCandidates[i];
            setUploadStatus(`Inspecting ${file.name}...`);
            try {
                const arrayBuffer = await file.arrayBuffer();
                const bytes = new Uint8Array(arrayBuffer);

                let pageCount = null;
                let alreadyEncrypted = false;
                let isCorruptPdf = false;
                try {
                    const pdfDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
                    pageCount = pdfDoc.getPageCount();
                    alreadyEncrypted = Boolean(pdfDoc.isEncrypted);
                } catch {
                    isCorruptPdf = true;
                }

                if (isCorruptPdf || !pageCount || pageCount < 1) {
                    setError(`"${file.name}" appears corrupted or is not a valid PDF.`);
                    setTimeout(() => setError(null), 3800);
                    continue;
                }

                if (alreadyEncrypted) {
                    setError(`"${file.name}" is already encrypted. Unlock it first before applying a new lock.`);
                    setTimeout(() => setError(null), 3800);
                    continue;
                }

                newFiles.push({
                    id: `pp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                    name: file.name,
                    size: file.size,
                    pageCount,
                    bytes
                });
                setUploadProgress(Math.round(((i + 1) / validCandidates.length) * 100));
            } catch (err) {
                console.error('Error reading file:', err);
                setError(`Failed to read "${file.name}".`);
                setTimeout(() => setError(null), 3000);
            }
        }

        if (newFiles.length > 0) {
            setFiles((prev) => {
                const merged = [...prev, ...newFiles];
                if (prev.length === 0 && newFiles.length === 1) {
                    setOutputName(`${newFiles[0].name.replace(/\.pdf$/i, '')}_protected`);
                } else if (merged.length > 1) {
                    setOutputName('protected_documents');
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
        navigate('/workspace/pdf-protect', { replace: true });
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
        const droppedFiles = Array.from(e.dataTransfer?.files || []);
        processSelectedFiles(droppedFiles);
    };

    const removeFile = (id) => {
        setFiles((prev) => prev.filter((f) => f.id !== id));
    };

    const handleClearAll = () => {
        revokeResultUrl();
        setFiles([]);
        setUserPassword('');
        setOwnerPassword('');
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

    const handleProcessProtect = async () => {
        if (files.length === 0) return;
        if (!userPassword.trim()) {
            setError('Open password is required.');
            setTimeout(() => setError(null), 3000);
            return;
        }

        setProcessing(true);
        setProcessProgress(8);
        setProcessStatus('Encrypting documents...');
        setError(null);

        try {
            const protectedFilesData = [];
            let appliedAlgorithm = algorithm;
            let fallbackNotice = null;
            for (let i = 0; i < files.length; i++) {
                const fileObj = files[i];
                setProcessStatus(`Encrypting ${fileObj.name}...`);

                const encryptedBytes = await encryptPdfSafe(fileObj.bytes, userPassword, {
                    ownerPassword: ownerPassword.trim() ? ownerPassword : undefined,
                    algorithm,
                    allowPrinting,
                    onFallback: ({ requestedAlgorithm, effectiveAlgorithm }) => {
                        appliedAlgorithm = effectiveAlgorithm;
                        fallbackNotice = `${requestedAlgorithm} requires HTTPS (Web Crypto); encrypted with ${effectiveAlgorithm} 128-bit instead.`;
                    }
                });

                const safeItemBase = sanitizeOutputFilename(
                    fileObj.name.replace(/\.[^/.]+$/, ''),
                    'document'
                );
                protectedFilesData.push({
                    name: `${safeItemBase}_protected.pdf`,
                    bytes: encryptedBytes
                });
                setProcessProgress(Math.round(((i + 1) / files.length) * 100));
            }

            revokeResultUrl();
            const outFiles = protectedFilesData.map((item) => new File([item.bytes], item.name, {
                type: 'application/pdf',
                lastModified: Date.now()
            }));

            let downloadBlob;
            let finalName;

            if (protectedFilesData.length === 1) {
                const rawBase = (outputName || '').trim().replace(/\.pdf$/i, '');
                finalName = rawBase
                    ? `${sanitizeOutputFilename(rawBase, 'protected_document')}.pdf`
                    : protectedFilesData[0].name;
                downloadBlob = new Blob([protectedFilesData[0].bytes], { type: 'application/pdf' });
            } else {
                setProcessStatus('Packaging ZIP...');
                const zip = new JSZip();
                protectedFilesData.forEach((item) => zip.file(item.name, item.bytes));
                downloadBlob = await zip.generateAsync({ type: 'blob' });
                const rawBase = sanitizeOutputFilename(
                    (outputName || 'protected_documents').trim().replace(/\.(zip|pdf)$/i, ''),
                    'protected_documents'
                );
                finalName = `${rawBase}.zip`;
            }

            const url = URL.createObjectURL(downloadBlob);
            resultUrlRef.current = url;
            triggerBlobDownload(url, finalName);

            setCompleteResult({
                fileName: finalName,
                fileCount: protectedFilesData.length,
                sizeBytes: downloadBlob.size,
                algorithm: appliedAlgorithm,
                fallbackNotice,
                allowPrinting,
                outFiles
            });
            document.getElementById('main-content')?.scrollTo?.({ top: 0, behavior: 'smooth' });
            if (typeof window !== 'undefined') window.scrollTo?.({ top: 0, behavior: 'smooth' });
            setSuccess(fallbackNotice || 'Protected PDF downloaded!');
            setTimeout(() => setSuccess(null), fallbackNotice ? 5000 : 2600);
        } catch (err) {
            console.error('Encryption failed:', err);
            setError(`Encryption failed: ${err.message || 'Could not protect PDF.'}`);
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
        () => getChainTargets('pdf-protect', completeResult?.outFiles?.length || files.length || 1),
        [completeResult?.outFiles?.length, files.length]
    );

    const handleSendToTool = async (tool) => {
        if (!completeResult?.outFiles?.length || handoffBusyId) return;
        setHandoffBusyId(tool.id);
        try {
            setHandoffFiles(completeResult.outFiles, 'pdf-protect');
            navigate(`${tool.route}?handoff=1`);
        } catch (err) {
            setError(err.message || 'Could not pass PDF to selected tool.');
        } finally {
            setHandoffBusyId(null);
        }
    };

    const totalSize = files.reduce((acc, f) => acc + f.size, 0);
    const pwStrength = getPasswordStrength(userPassword);

    return (
        <main className="container pop-in pdf-protect-container">
            <SEO
                title="Protect PDF - Encrypt and Password Lock PDFs Free"
                description="Apply user/owner passwords and rights restrictions to your PDF documents. Secure AES-256 encryption client-side on Noteground."
                canonicalPath="/workspace/pdf-protect"
                structuredData={buildToolStructuredData({
                    name: 'Protect PDF - Encrypt and Password Lock PDFs Free',
                    description: 'Apply user/owner passwords and rights restrictions to your PDF documents. Secure AES-256 encryption client-side on Noteground.',
                    path: '/workspace/pdf-protect'
                })}
            />

            <header className="pp-header">
                <div className="pp-header-left">
                    <button
                        type="button"
                        onClick={() => (completeResult ? setCompleteResult(null) : navigate('/workspace'))}
                        className="pp-bare-back-btn"
                        aria-label={completeResult ? 'Back to Settings' : 'Back to Workspace'}
                        title="Back"
                    >
                        <ChevronLeft size={20} strokeWidth={2.1} />
                    </button>
                    <div className="pp-header-brand">
                        <Lock size={17} strokeWidth={2} className="pp-brand-icon" />
                        <h1 className="pp-title">Protect PDF</h1>
                    </div>
                </div>

                {files.length > 0 && (
                    <button
                        type="button"
                        onClick={handleClearAll}
                        className="pp-bare-clear-btn"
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
                <section className="pp-complete-wrap" aria-label="Protected PDF Ready">
                    <div className="pp-complete-card">
                        <div className="pp-complete-top">
                            <span className="pp-complete-badge">
                                <Check size={13} strokeWidth={2.5} />
                                <span>Download Complete</span>
                            </span>
                            <h2 className="pp-complete-heading">Your PDF is now password-locked</h2>
                        </div>

                        <div className="pp-final-file-well">
                            <div className="pp-final-file-row">
                                <div className="pp-final-thumb">
                                    <Lock size={20} color="#6366f1" />
                                </div>
                                <div className="pp-final-meta-col">
                                    <p className="pp-final-filename">{completeResult.fileName}</p>
                                    <p className="pp-final-specs">
                                        {completeResult.fileCount} {completeResult.fileCount === 1 ? 'PDF' : 'PDFs'} · {completeResult.algorithm === 'RC4' ? 'Standard 128-bit' : completeResult.algorithm} · {formatBytesCompact(completeResult.sizeBytes)}
                                    </p>
                                </div>
                                {(algorithm === 'AES-128' || algorithm === 'AES-256') && typeof globalThis !== 'undefined' && !globalThis.crypto?.subtle && (
                                    <p style={{ color: '#b45309', fontSize: '0.78rem', marginTop: '0.4rem' }}>
                                        Web Crypto is unavailable in this insecure context; export will use Standard 128-bit RC4.
                                    </p>
                                )}
                            </div>
                        </div>

                        {completeResult.fallbackNotice && (
                            <p className="pp-mobile-hint" style={{ color: '#b45309', background: '#fffbeb', borderColor: '#fde68a' }}>
                                {completeResult.fallbackNotice}
                            </p>
                        )}

                        <p className="pp-mobile-hint">
                            Built-in mobile previewers (like Drive preview) often show blank on locked PDFs. Tap <strong>Open with Password</strong> below or use Adobe Reader / Desktop to unlock &amp; view.
                        </p>

                        <div className="pp-complete-actions">
                            <button
                                type="button"
                                onClick={handleDownloadAgain}
                                className="pp-export-btn pp-download-again-btn"
                            >
                                <Download size={15} />
                                <span>Download Again</span>
                            </button>
                            {completeResult.fileCount === 1 && (
                                <button
                                    type="button"
                                    onClick={() => handleSendToTool({ id: 'pdf-viewer', route: '/workspace/pdf-viewer' })}
                                    disabled={Boolean(handoffBusyId)}
                                    className="pp-secondary-pill-btn"
                                >
                                    <Eye size={14} />
                                    <span>Open with Password</span>
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => setCompleteResult(null)}
                                className="pp-secondary-pill-btn"
                            >
                                <ChevronLeft size={14} />
                                <span>Adjust Lock</span>
                            </button>
                        </div>
                    </div>

                    <div className="pp-other-tools-section">
                        <div className="pp-other-tools-header">
                            <h3>Other Tools</h3>
                            <button
                                type="button"
                                onClick={() => navigate('/workspace')}
                                className="pp-all-tools-link"
                            >
                                <span>All Tools</span>
                                <ArrowRight size={13} />
                            </button>
                        </div>

                        <div className="pp-other-tools-grid">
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
                                        className="pp-other-tool-card"
                                    >
                                        <span className="pp-other-tool-icon">
                                            {isBusy ? <RotateCw size={16} className="spin" /> : <ToolIcon size={16} strokeWidth={2} />}
                                        </span>
                                        <span className="pp-other-tool-text">
                                            <strong>{tool.label}</strong>
                                            <span>{meta.desc}</span>
                                        </span>
                                        <ArrowRight size={13} className="pp-other-tool-arrow" />
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </section>
            ) : files.length === 0 ? (
                <section className="pp-empty-wrap">
                    <div
                        onClick={() => fileInputRef.current?.click()}
                        onDragOver={handleDragOver}
                        onDragLeave={handleDragLeave}
                        onDrop={handleDrop}
                        className={`pp-dropzone ${isDraggingOver ? 'is-dragging' : ''}`}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                fileInputRef.current?.click();
                            }
                        }}
                    >
                        <div className="pp-hero-emblem" aria-hidden="true">
                            <div className="pp-paper-card pp-paper-back">
                                <span className="pp-mini-line" />
                                <span className="pp-mini-line short" />
                            </div>
                            <div className="pp-paper-card pp-paper-front">
                                <Lock size={12} className="pp-mini-lock" />
                            </div>
                            <div className="pp-dropzone-icon">
                                <Lock size={20} strokeWidth={2} />
                            </div>
                        </div>

                        <h2 className="pp-dropzone-title">
                            Drop PDFs here or <span>browse</span>
                        </h2>
                        <p className="pp-dropzone-sub">
                            Encrypt documents with passwords &amp; print control locally
                        </p>
                    </div>

                    <div className="pp-capabilities">
                        <div className="pp-cap-item">
                            <Key size={14} className="pp-cap-bare-icon is-indigo" />
                            <div className="pp-cap-text">
                                <h3>Access Password</h3>
                                <p>Require key to open</p>
                            </div>
                        </div>
                        <div className="pp-cap-item">
                            <Lock size={14} className="pp-cap-bare-icon is-blue" />
                            <div className="pp-cap-text">
                                <h3>Print Control</h3>
                                <p>Restrict printing rights</p>
                            </div>
                        </div>
                        <div className="pp-cap-item">
                            <ShieldCheck size={14} className="pp-cap-bare-icon is-green" />
                            <div className="pp-cap-text">
                                <h3>AES-256 Lock</h3>
                                <p>Client-side encryption</p>
                            </div>
                        </div>
                    </div>
                </section>
            ) : (
                <div className="pdfprotect-layout-grid has-files">
                    <div className="pdfprotect-main">
                        <section className="pp-files-section">
                            <div className="pp-section-bar">
                                <div className="pp-section-title-group">
                                    <h2 className="pp-section-title">Files</h2>
                                    <span className="pp-count-badge">
                                        {files.length} PDF{files.length === 1 ? '' : 's'} · {formatBytesCompact(totalSize)}
                                    </span>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => fileInputRef.current?.click()}
                                    className="pp-add-pill-btn"
                                >
                                    <Plus size={13} /> Add PDFs
                                </button>
                            </div>

                            <div
                                className={`pp-files-well ${isDraggingOver ? 'is-dragging' : ''}`}
                                onDragOver={handleDragOver}
                                onDragLeave={handleDragLeave}
                                onDrop={handleDrop}
                            >
                                <div className="pp-files-track">
                                    {files.map((f) => (
                                        <div key={f.id} className="pp-file-card">
                                            <span className="pp-file-icon">
                                                <FileText size={16} strokeWidth={2} />
                                            </span>
                                            <div className="pp-file-details">
                                                <p className="pp-file-name" title={f.name}>{f.name}</p>
                                                <p className="pp-file-meta">
                                                    {formatBytesCompact(f.size)}
                                                    {f.pageCount ? ` · ${f.pageCount} pages` : ''}
                                                </p>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => removeFile(f.id)}
                                                className="pp-file-remove-btn"
                                                aria-label={`Remove ${f.name}`}
                                                title="Remove"
                                            >
                                                <X size={13} />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                                {(algorithm === 'AES-128' || algorithm === 'AES-256') && typeof globalThis !== 'undefined' && !globalThis.crypto?.subtle && (
                                    <p style={{ color: '#b45309', fontSize: '0.78rem', marginTop: '0.4rem' }}>
                                        Web Crypto is unavailable in this insecure context; export will use Standard 128-bit RC4.
                                    </p>
                                )}
                            </div>
                        </section>

                        {(uploading || processing) && (
                            <div className="pp-inline-progress" role="status" aria-live="polite">
                                <div className="pp-inline-progress-top">
                                    <div className="pp-loader-head">
                                        <div className="pp-loader-emblem" aria-hidden="true">
                                            <Lock size={14} />
                                            <span className="pp-loader-scan" />
                                        </div>
                                        <span className="pp-loader-title">
                                            {processing ? processStatus || 'Encrypting...' : uploadStatus || 'Reading PDF...'}
                                        </span>
                                    </div>
                                    <span className="pp-inline-progress-pct">
                                        {processing ? processProgress : uploadProgress}%
                                    </span>
                                </div>
                                <div className="pp-inline-track">
                                    <div
                                        className="pp-inline-fill"
                                        style={{ width: `${Math.max(8, processing ? processProgress : uploadProgress)}%` }}
                                    />
                                </div>
                                {(algorithm === 'AES-128' || algorithm === 'AES-256') && typeof globalThis !== 'undefined' && !globalThis.crypto?.subtle && (
                                    <p style={{ color: '#b45309', fontSize: '0.78rem', marginTop: '0.4rem' }}>
                                        Web Crypto is unavailable in this insecure context; export will use Standard 128-bit RC4.
                                    </p>
                                )}
                            </div>
                        )}
                    </div>

                    <aside className="pdfprotect-sidebar">
                        <div className="pp-summary-card">
                            <div className="pp-summary-head">
                                <h3 className="pp-summary-title">Security</h3>
                                <span className="pp-summary-count">
                                    {algorithm === 'RC4' ? 'RC4 128-bit' : algorithm}
                                </span>
                            </div>

                            <div className="pp-field-group">
                                <div className="pp-label-row">
                                    <label className="pp-field-label" htmlFor="pp-user-pw">Open password</label>
                                    {pwStrength.label ? (
                                        <span className={`pp-strength-tag is-${pwStrength.tone}`}>{pwStrength.label}</span>
                                    ) : (
                                        <span className="pp-req-tag">Required</span>
                                    )}
                                </div>
                                <div className="pp-pass-wrap">
                                    <input
                                        id="pp-user-pw"
                                        type={showUserPass ? 'text' : 'password'}
                                        value={userPassword}
                                        onChange={(e) => setUserPassword(e.target.value)}
                                        placeholder="Enter open password"
                                        className="pp-input pp-pass-input"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowUserPass((prev) => !prev)}
                                        className="pp-eye-btn"
                                        aria-label={showUserPass ? 'Hide open password' : 'Show open password'}
                                    >
                                        {showUserPass ? <EyeOff size={15} /> : <Eye size={15} />}
                                    </button>
                                </div>
                                {(algorithm === 'AES-128' || algorithm === 'AES-256') && typeof globalThis !== 'undefined' && !globalThis.crypto?.subtle && (
                                    <p style={{ color: '#b45309', fontSize: '0.78rem', marginTop: '0.4rem' }}>
                                        Web Crypto is unavailable in this insecure context; export will use Standard 128-bit RC4.
                                    </p>
                                )}
                            </div>

                            <div className="pp-field-group">
                                <label className="pp-field-label" htmlFor="pp-owner-pw">Owner password (optional)</label>
                                <div className="pp-pass-wrap">
                                    <input
                                        id="pp-owner-pw"
                                        type={showOwnerPass ? 'text' : 'password'}
                                        value={ownerPassword}
                                        onChange={(e) => setOwnerPassword(e.target.value)}
                                        placeholder="Master permissions password"
                                        className="pp-input pp-pass-input"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowOwnerPass((prev) => !prev)}
                                        className="pp-eye-btn"
                                        aria-label={showOwnerPass ? 'Hide owner password' : 'Show owner password'}
                                    >
                                        {showOwnerPass ? <EyeOff size={15} /> : <Eye size={15} />}
                                    </button>
                                </div>
                                {(algorithm === 'AES-128' || algorithm === 'AES-256') && typeof globalThis !== 'undefined' && !globalThis.crypto?.subtle && (
                                    <p style={{ color: '#b45309', fontSize: '0.78rem', marginTop: '0.4rem' }}>
                                        Web Crypto is unavailable in this insecure context; export will use Standard 128-bit RC4.
                                    </p>
                                )}
                            </div>

                            <div className="pp-field-group">
                                <label className="pp-field-label">Encryption</label>
                                <div className="pp-option-row three">
                                    {[
                                        { val: 'RC4', label: 'Standard' },
                                        { val: 'AES-128', label: 'AES-128' },
                                        { val: 'AES-256', label: 'AES-256' }
                                    ].map((opt) => (
                                        <button
                                            key={opt.val}
                                            type="button"
                                            className={`pp-option-pill ${algorithm === opt.val ? 'active' : ''}`}
                                            onClick={() => setAlgorithm(opt.val)}
                                        >
                                            {opt.label}
                                        </button>
                                    ))}
                                </div>
                                {(algorithm === 'AES-128' || algorithm === 'AES-256') && typeof globalThis !== 'undefined' && !globalThis.crypto?.subtle && (
                                    <p style={{ color: '#b45309', fontSize: '0.78rem', marginTop: '0.4rem' }}>
                                        Web Crypto is unavailable in this insecure context; export will use Standard 128-bit RC4.
                                    </p>
                                )}
                            </div>

                            <div className="pp-field-group">
                                <label className="pp-toggle-row">
                                    <span>Allow printing</span>
                                    <input
                                        type="checkbox"
                                        checked={allowPrinting}
                                        onChange={(e) => setAllowPrinting(e.target.checked)}
                                    />
                                </label>
                            </div>

                            <div className="pp-field-group">
                                <label className="pp-field-label" htmlFor="pp-output-name">File name</label>
                                <div className="pp-filename-row">
                                    <input
                                        id="pp-output-name"
                                        type="text"
                                        value={outputName}
                                        onChange={(e) => setOutputName(e.target.value)}
                                        placeholder="protected_document"
                                        className="pp-input"
                                    />
                                    <span className="pp-ext-badge">{files.length > 1 ? '.zip' : '.pdf'}</span>
                                </div>
                                {(algorithm === 'AES-128' || algorithm === 'AES-256') && typeof globalThis !== 'undefined' && !globalThis.crypto?.subtle && (
                                    <p style={{ color: '#b45309', fontSize: '0.78rem', marginTop: '0.4rem' }}>
                                        Web Crypto is unavailable in this insecure context; export will use Standard 128-bit RC4.
                                    </p>
                                )}
                            </div>

                            <button
                                type="button"
                                className={`pp-export-btn ${processing ? 'is-processing' : ''}`}
                                onClick={handleProcessProtect}
                                disabled={processing || files.length === 0 || !userPassword.trim()}
                            >
                                {processing ? (
                                    <>
                                        <RotateCw className="spin" size={15} />
                                        <span>Encrypting {processProgress}%</span>
                                    </>
                                ) : (
                                    <>
                                        <Lock size={15} />
                                        <span>Protect &amp; Download</span>
                                    </>
                                )}
                            </button>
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
                /* Protect PDF - Workspace Indigo Depth UI Palette */
                .pdf-protect-container {
                    min-height: 100vh;
                    min-height: 100svh;
                    display: flex;
                    flex-direction: column;
                    padding-top: 0.75rem;
                    padding-bottom: 3.5rem;
                    --pp-depth-card: 0 10px 26px -14px rgba(15, 23, 42, 0.14), 0 4px 12px -6px rgba(99, 102, 241, 0.16), inset 0 1px 0 #ffffff;
                    --pp-depth-inset-lg: inset 0 4px 10px rgba(99, 102, 241, 0.1), inset 0 -1px 0 rgba(255, 255, 255, 0.88);
                    --pp-depth-inset-sm: inset 0 2px 5px rgba(99, 102, 241, 0.08);
                }

                .pp-header {
                    position: sticky; top: 0; z-index: 40; display: flex; align-items: center; justify-content: space-between;
                    gap: 0.75rem; padding: 0.45rem 0 0.75rem; margin-bottom: 0.85rem;
                    background: linear-gradient(180deg, rgba(248, 250, 252, 0.96) 72%, rgba(248, 250, 252, 0) 100%);
                    backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
                }
                .pp-header-left { display: flex; align-items: center; gap: 0.5rem; min-width: 0; }
                .pp-bare-back-btn {
                    width: 30px; height: 30px; padding: 0; border: none; border-radius: 999px; background: transparent;
                    color: #334155; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
                    flex-shrink: 0; transition: transform 0.16s ease, color 0.16s ease;
                }
                .pp-bare-back-btn:hover { color: #6366f1; transform: translateX(-1px); }
                .pp-header-brand { display: inline-flex; align-items: center; gap: 0.45rem; min-width: 0; }
                .pp-brand-icon { color: #6366f1; flex-shrink: 0; }
                .pp-title { font-size: 1.05rem; font-weight: 550; color: #0f172a; margin: 0; line-height: 1.2; letter-spacing: -0.015em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .pp-bare-clear-btn {
                    display: inline-flex; align-items: center; gap: 0.28rem; padding: 0.25rem 0.2rem; border: none;
                    background: transparent; color: #6366f1; font-size: 0.78rem; font-weight: 500; cursor: pointer;
                    flex-shrink: 0; transition: opacity 0.16s ease, transform 0.16s ease;
                }
                .pp-bare-clear-btn:hover { opacity: 0.8; transform: translateY(-1px); }

                /* Empty State Dropzone */
                .pp-empty-wrap { width: 100%; max-width: 680px; margin: auto; display: flex; flex-direction: column; gap: 1rem; }
                .pp-dropzone {
                    position: relative; height: 164px; border: 1.5px dashed rgba(99, 102, 241, 0.34); border-radius: 22px;
                    background: linear-gradient(135deg, rgb(238, 242, 255) 0%, rgb(224, 231, 255) 52%, rgb(235, 239, 255) 100%);
                    display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center;
                    padding: 1.15rem 1.25rem; cursor: pointer;
                    box-shadow: var(--pp-depth-inset-lg), 0 12px 26px -16px rgba(99, 102, 241, 0.24);
                    transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.2s ease, box-shadow 0.2s ease;
                    overflow: hidden;
                }
                .pp-dropzone::before { content: ''; position: absolute; inset: 8px; border-radius: 16px; border: 1px dashed rgba(99, 102, 241, 0.16); pointer-events: none; }
                .pp-dropzone:hover, .pp-dropzone.is-dragging { transform: translateY(-2px); border-color: #6366f1; box-shadow: var(--pp-depth-inset-lg), 0 18px 34px -14px rgba(99, 102, 241, 0.32); }
                .pp-hero-emblem { position: relative; width: 82px; height: 50px; display: flex; align-items: center; justify-content: center; margin-bottom: 0.65rem; }
                .pp-paper-card {
                    position: absolute; width: 32px; height: 38px; border-radius: 6px; background: #ffffff;
                    border: 1px solid rgba(99, 102, 241, 0.2); box-shadow: 0 6px 14px -6px rgba(15, 23, 42, 0.16);
                    padding: 5px 4px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px;
                    transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
                }
                .pp-paper-back { transform: translate(-18px, 3px) rotate(-13deg); opacity: 0.9; }
                .pp-paper-front { transform: translate(18px, 3px) rotate(13deg); opacity: 0.94; }
                .pp-mini-line { display: block; height: 3px; width: 100%; border-radius: 2px; background: #e2e8f0; }
                .pp-mini-line.short { width: 65%; }
                .pp-mini-lock { color: #6366f1; }
                .pp-dropzone:hover .pp-paper-back, .pp-dropzone.is-dragging .pp-paper-back { transform: translate(-22px, 0) rotate(-17deg); }
                .pp-dropzone:hover .pp-paper-front, .pp-dropzone.is-dragging .pp-paper-front { transform: translate(22px, 0) rotate(17deg); }
                .pp-dropzone-icon {
                    position: relative; z-index: 2; width: 44px; height: 44px; border-radius: 13px;
                    background: linear-gradient(135deg, #818cf8 0%, #6366f1 100%); color: #ffffff;
                    border: 1px solid rgba(255, 255, 255, 0.35);
                    box-shadow: 0 8px 18px -6px rgba(99, 102, 241, 0.38), inset 0 1px 0 rgba(255, 255, 255, 0.32);
                    display: flex; align-items: center; justify-content: center;
                }
                .pp-dropzone-title { font-size: 1rem; font-weight: 550; color: #0f172a; margin: 0 0 0.2rem; line-height: 1.3; position: relative; z-index: 2; }
                .pp-dropzone-title span { color: #6366f1; }
                .pp-dropzone-sub { font-size: 0.78rem; font-weight: 450; color: #475569; margin: 0; line-height: 1.4; position: relative; z-index: 2; }

                .pp-capabilities { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.5rem; width: 100%; }
                .pp-cap-item {
                    display: inline-flex; align-items: center; justify-content: center; gap: 0.38rem; padding: 0.42rem 0.55rem;
                    background: linear-gradient(180deg, #ffffff 0%, rgb(245, 247, 255) 100%);
                    border: 1px solid rgba(99, 102, 241, 0.14); border-radius: 999px;
                    box-shadow: 0 4px 10px -6px rgba(99, 102, 241, 0.14), inset 0 1px 0 #ffffff; min-width: 0;
                }
                .pp-cap-bare-icon { flex-shrink: 0; }
                .pp-cap-bare-icon.is-indigo { color: #6366f1; }
                .pp-cap-bare-icon.is-blue { color: #3b82f6; }
                .pp-cap-bare-icon.is-green { color: #10b981; }
                .pp-cap-text { min-width: 0; }
                .pp-cap-text h3 { font-size: 0.72rem; font-weight: 500; color: #334155; margin: 0; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .pp-cap-text p { display: none; }

                /* Responsive 2-Col Studio Layout */
                .pdfprotect-layout-grid { display: grid; grid-template-columns: 1fr; gap: 1.2rem; align-items: start; max-width: 100%; overflow: hidden; }
                .pdfprotect-main { max-width: 100%; overflow: hidden; min-width: 0; }
                .pdfprotect-sidebar { min-width: 0; width: 100%; }
                @media (min-width: 960px) {
                    .pdfprotect-layout-grid.has-files { grid-template-columns: minmax(0, 1fr) 310px; }
                }

                .pp-section-bar { display: flex; align-items: center; justify-content: space-between; gap: 0.65rem; margin-bottom: 0.6rem; }
                .pp-section-title-group { display: flex; align-items: center; gap: 0.45rem; min-width: 0; }
                .pp-section-title { margin: 0; font-size: 0.86rem; font-weight: 550; color: #0f172a; }
                .pp-count-badge { font-size: 0.68rem; font-weight: 550; color: #6366f1; background: rgba(99, 102, 241, 0.1); padding: 0.15rem 0.52rem; border-radius: 999px; }
                .pp-add-pill-btn {
                    display: inline-flex; align-items: center; gap: 0.3rem; padding: 0.35rem 0.78rem; border-radius: 999px;
                    border: 1px solid rgba(99, 102, 241, 0.22); background: linear-gradient(135deg, rgba(99, 102, 241, 0.1) 0%, rgba(99, 102, 241, 0.18) 100%);
                    color: #6366f1; font-size: 0.72rem; font-weight: 550; cursor: pointer;
                }

                .pp-files-well {
                    background: linear-gradient(135deg, rgb(238, 242, 255) 0%, rgb(224, 231, 255) 52%, rgb(235, 239, 255) 100%);
                    border: 1.5px solid rgba(99, 102, 241, 0.16); border-radius: 18px; padding: 0.65rem;
                    box-shadow: var(--pp-depth-inset-lg); overflow-x: auto; overflow-y: hidden; -webkit-overflow-scrolling: touch;
                }
                .pp-files-track { display: flex; flex-direction: row; flex-wrap: nowrap; gap: 0.6rem; width: max-content; min-width: 100%; align-items: stretch; touch-action: pan-x; }
                .pp-file-card {
                    flex: 0 0 240px; width: 240px; display: flex; align-items: center; gap: 0.55rem; padding: 0.58rem 0.72rem;
                    background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.08); border-left: 3px solid #6366f1; border-radius: 0;
                    box-shadow: 0 6px 14px -8px rgba(15, 23, 42, 0.12), inset 0 1px 0 #ffffff;
                }
                .pp-file-icon { color: #6366f1; display: flex; align-items: center; flex-shrink: 0; }
                .pp-file-details { flex: 1; min-width: 0; }
                .pp-file-name { font-size: 0.78rem; font-weight: 550; color: #0f172a; margin: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .pp-file-meta { font-size: 0.66rem; font-weight: 450; color: #64748b; margin: 0.06rem 0 0; }
                .pp-file-remove-btn {
                    width: 24px; height: 24px; border-radius: 999px; border: none; background: transparent; color: #94a3b8;
                    display: flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0;
                }
                .pp-file-remove-btn:hover { color: #6366f1; background: rgba(99, 102, 241, 0.1); }

                /* Non-blocking Inline Progress Banner */
                .pp-inline-progress {
                    background: linear-gradient(135deg, #ffffff 0%, rgb(245, 247, 255) 55%, rgb(235, 239, 255) 100%);
                    border: 1px solid rgba(99, 102, 241, 0.18); border-radius: 16px; padding: 0.7rem 0.9rem; margin-top: 0.85rem;
                    box-shadow: 0 10px 22px -12px rgba(99, 102, 241, 0.2), inset 0 1px 0 #ffffff;
                }
                .pp-inline-progress-top { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; margin-bottom: 0.5rem; }
                .pp-loader-head { display: flex; align-items: center; gap: 0.55rem; min-width: 0; flex: 1; }
                .pp-loader-emblem { position: relative; width: 28px; height: 28px; border-radius: 8px; background: rgba(99, 102, 241, 0.1); color: #6366f1; display: flex; align-items: center; justify-content: center; overflow: hidden; }
                .pp-loader-scan { position: absolute; left: 2px; right: 2px; height: 2px; background: #6366f1; animation: ppScanBeam 1.2s ease-in-out infinite; }
                .pp-loader-title { font-size: 0.75rem; font-weight: 550; color: #0f172a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .pp-inline-progress-pct { font-size: 0.72rem; font-weight: 600; color: #6366f1; }
                .pp-inline-track { width: 100%; height: 6px; border-radius: 999px; background: rgba(99, 102, 241, 0.12); overflow: hidden; }
                .pp-inline-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, #a5b4fc 0%, #818cf8 45%, #6366f1 100%); transition: width 0.2s ease; }
                @keyframes ppScanBeam { 0%, 100% { top: 4px; opacity: 0.4; } 50% { top: calc(100% - 6px); opacity: 1; } }

                /* Sidebar Security Console */
                .pp-summary-card {
                    background: linear-gradient(180deg, #ffffff 0%, rgb(247, 248, 255) 100%);
                    border: 1px solid rgba(99, 102, 241, 0.16); border-radius: 20px; padding: 1.1rem;
                    box-shadow: var(--pp-depth-card); position: sticky; top: 3.4rem; width: 100%; box-sizing: border-box;
                }
                .pp-summary-head { display: flex; align-items: baseline; justify-content: space-between; gap: 0.5rem; margin-bottom: 0.85rem; }
                .pp-summary-title { font-size: 0.92rem; font-weight: 550; margin: 0; color: #0f172a; }
                .pp-summary-count { font-size: 0.7rem; font-weight: 550; color: #6366f1; }

                .pp-field-group { margin-bottom: 0.85rem; }
                .pp-label-row { display: flex; align-items: center; justify-content: space-between; gap: 0.4rem; margin-bottom: 0.32rem; }
                .pp-label-row .pp-field-label { margin-bottom: 0; }
                .pp-field-label { display: block; font-size: 0.7rem; font-weight: 500; color: #475569; margin-bottom: 0.32rem; }
                .pp-req-tag { font-size: 0.64rem; font-weight: 600; color: #6366f1; }
                .pp-strength-tag { font-size: 0.64rem; font-weight: 600; padding: 0.1rem 0.42rem; border-radius: 999px; }
                .pp-strength-tag.is-weak { color: #d97706; background: #fef3c7; }
                .pp-strength-tag.is-fair { color: #4f46e5; background: #e0e7ff; }
                .pp-strength-tag.is-strong { color: #059669; background: #d1fae5; }

                .pp-pass-wrap { position: relative; display: flex; align-items: center; }
                .pp-input {
                    width: 100%; min-width: 0; padding: 0.5rem 0.68rem; font-size: 0.78rem; font-weight: 500;
                    border: 1px solid rgba(15, 23, 42, 0.12); border-radius: 11px; outline: none; color: #0f172a; background: #ffffff; box-sizing: border-box;
                }
                .pp-pass-input { padding-right: 2.15rem; }
                .pp-input:focus { border-color: #6366f1; box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.12); }
                .pp-eye-btn {
                    position: absolute; right: 0.45rem; border: none; background: transparent; color: #64748b;
                    width: 26px; height: 26px; display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
                }
                .pp-eye-btn:hover { color: #6366f1; }

                .pp-option-row { display: grid; gap: 0.35rem; }
                .pp-option-row.two { grid-template-columns: repeat(2, minmax(0, 1fr)); }
                .pp-option-row.three { grid-template-columns: repeat(3, minmax(0, 1fr)); }
                .pp-option-pill {
                    background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.1); border-radius: 11px;
                    padding: 0.42rem 0.35rem; font-size: 0.7rem; font-weight: 500; color: #475569; cursor: pointer; transition: all 0.16s ease;
                }
                .pp-option-pill:hover { border-color: rgba(99, 102, 241, 0.32); color: #6366f1; }
                .pp-option-pill.active { background: linear-gradient(135deg, #818cf8 0%, #6366f1 100%); color: #ffffff; border-color: transparent; font-weight: 550; }

                .pp-toggle-row {
                    display: flex; align-items: center; justify-content: space-between; gap: 0.5rem;
                    background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.08); border-radius: 11px;
                    padding: 0.46rem 0.68rem; font-size: 0.73rem; font-weight: 500; color: #334155; cursor: pointer;
                }
                .pp-toggle-row input { accent-color: #6366f1; width: 15px; height: 15px; cursor: pointer; }

                .pp-filename-row { display: flex; align-items: center; gap: 0.4rem; }
                .pp-ext-badge { font-size: 0.68rem; font-weight: 550; color: #6366f1; background: rgba(99, 102, 241, 0.1); padding: 0.4rem 0.55rem; border-radius: 10px; flex-shrink: 0; }

                .pp-export-btn {
                    width: 100%; border: none; padding: 0.74rem 1rem; font-weight: 550;
                    display: flex; align-items: center; justify-content: center; gap: 7px;
                    cursor: pointer; transition: all 0.2s ease; font-size: 0.82rem; border-radius: 999px; color: #ffffff;
                    background: linear-gradient(135deg, #818cf8 0%, #6366f1 100%);
                    box-shadow: 0 8px 18px -6px rgba(99, 102, 241, 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.32);
                }
                .pp-export-btn:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 10px 22px -6px rgba(99, 102, 241, 0.44), inset 0 1px 0 rgba(255, 255, 255, 0.32); }
                .pp-export-btn:disabled { opacity: 0.45; cursor: not-allowed; background: #cbd5e1 !important; box-shadow: none !important; color: #64748b !important; }

                /* Post-Download Completion & Other Tools */
                .pp-complete-wrap { width: 100%; max-width: 720px; margin: 0.75rem auto 0; display: flex; flex-direction: column; gap: 1.5rem; }
                .pp-complete-card {
                    background: linear-gradient(180deg, #ffffff 0%, rgb(247, 248, 255) 100%);
                    border: 1px solid rgba(99, 102, 241, 0.16); border-radius: 22px; padding: 1.35rem;
                    box-shadow: var(--pp-depth-card); display: flex; flex-direction: column; gap: 1rem;
                }
                .pp-complete-top { display: flex; flex-direction: column; align-items: flex-start; gap: 0.45rem; }
                .pp-complete-badge { display: inline-flex; align-items: center; gap: 0.35rem; padding: 0.28rem 0.72rem; border-radius: 999px; background: #ecfdf5; border: 1px solid rgba(16, 185, 129, 0.22); color: #059669; font-size: 0.72rem; font-weight: 550; }
                .pp-complete-heading { margin: 0; font-size: 1.12rem; font-weight: 600; color: #0f172a; letter-spacing: -0.015em; }
                .pp-final-file-well {
                    background: linear-gradient(135deg, rgb(238, 242, 255) 0%, rgb(224, 231, 255) 52%, rgb(235, 239, 255) 100%);
                    border: 1px solid rgba(99, 102, 241, 0.16); border-radius: 16px; padding: 0.85rem; box-shadow: var(--pp-depth-inset-lg);
                }
                .pp-final-file-row { background: #ffffff; border: 1px solid rgba(15, 23, 42, 0.08); border-radius: 0; padding: 0.7rem 0.85rem; display: flex; align-items: center; gap: 0.85rem; box-shadow: 0 6px 14px -8px rgba(15, 23, 42, 0.12); }
                .pp-final-thumb { width: 44px; height: 54px; border: 1px solid rgba(99, 102, 241, 0.2); border-radius: 0; background: rgb(238, 242, 255); display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
                .pp-final-meta-col { min-width: 0; flex: 1; }
                .pp-final-filename { margin: 0 0 0.22rem; font-size: 0.92rem; font-weight: 600; color: #0f172a; word-break: break-word; }
                .pp-final-specs { margin: 0; font-size: 0.74rem; font-weight: 450; color: #64748b; }
                .pp-mobile-hint { margin: 0; font-size: 0.72rem; font-weight: 450; color: #475569; line-height: 1.45; }
                .pp-complete-actions { display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap; }
                .pp-download-again-btn { flex: 1; min-width: 170px; }
                .pp-secondary-pill-btn {
                    display: inline-flex; align-items: center; justify-content: center; gap: 0.32rem; padding: 0.72rem 1.05rem;
                    border-radius: 999px; border: 1px solid rgba(15, 23, 42, 0.12); background: #ffffff; color: #334155;
                    font-size: 0.8rem; font-weight: 550; cursor: pointer; transition: all 0.18s ease;
                }
                .pp-secondary-pill-btn:hover { border-color: rgba(99, 102, 241, 0.35); color: #6366f1; }

                .pp-other-tools-section { display: flex; flex-direction: column; gap: 0.72rem; }
                .pp-other-tools-header { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
                .pp-other-tools-header h3 { margin: 0; font-size: 0.9rem; font-weight: 550; color: #0f172a; }
                .pp-all-tools-link { display: inline-flex; align-items: center; gap: 0.28rem; border: none; background: transparent; color: #6366f1; font-size: 0.76rem; font-weight: 550; cursor: pointer; padding: 0.2rem 0.1rem; }
                .pp-other-tools-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(195px, 1fr)); gap: 0.65rem; }
                .pp-other-tool-card {
                    display: flex; align-items: center; gap: 0.65rem; padding: 0.72rem 0.85rem; background: #ffffff;
                    border: 1px solid rgba(15, 23, 42, 0.08); border-radius: 16px;
                    box-shadow: 0 6px 16px -10px rgba(15, 23, 42, 0.12), inset 0 1px 0 #ffffff; cursor: pointer; text-align: left;
                    transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
                }
                .pp-other-tool-card:hover { transform: translateY(-2px); border-color: rgba(99, 102, 241, 0.3); box-shadow: 0 10px 22px -10px rgba(99, 102, 241, 0.22); }
                .pp-other-tool-icon { width: 34px; height: 34px; border-radius: 10px; background: rgba(99, 102, 241, 0.1); color: #6366f1; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
                .pp-other-tool-text { display: flex; flex-direction: column; min-width: 0; flex: 1; }
                .pp-other-tool-text strong { font-size: 0.78rem; font-weight: 550; color: #0f172a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .pp-other-tool-text span { font-size: 0.67rem; font-weight: 450; color: #64748b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                .pp-other-tool-arrow { color: #94a3b8; flex-shrink: 0; }

                .error-toast { position: fixed; bottom: 2rem; left: 50%; transform: translateX(-50%); background: #ffffff; padding: 0.85rem 1.35rem; border-radius: 14px; box-shadow: 0 20px 40px rgba(15, 23, 42, 0.14); display: flex; align-items: center; gap: 10px; z-index: 10000; border: 1px solid #fee2e2; font-size: 0.82rem; }
                .success-toast { position: fixed; bottom: 2rem; left: 50%; transform: translateX(-50%); color: #ffffff; padding: 0.78rem 1.35rem; border-radius: 999px; display: flex; align-items: center; gap: 10px; z-index: 10000; font-size: 0.82rem; font-weight: 550; box-shadow: 0 20px 40px rgba(15, 23, 42, 0.2); background: #0f172a; }
                .toast-close-btn { background: none; border: none; color: #94a3b8; cursor: pointer; }
                .spin { animation: spin 1s linear infinite; }
                @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }

                @media (max-width: 768px) {
                    .pdf-protect-container { padding-top: 0 !important; padding-bottom: 5.5rem !important; }
                    .pp-header { margin: 0 -0.75rem 0.85rem; padding: calc(env(safe-area-inset-top, 0px) + 0.65rem) 0.75rem 0.65rem; }
                    .pp-title { font-size: 0.94rem; }
                    .pp-dropzone { height: 148px; }
                    .pp-cap-item { padding: 0.38rem 0.42rem; gap: 0.3rem; }
                    .pp-cap-text h3 { font-size: 0.66rem; }
                    .pp-files-well { padding: 0.55rem; border-radius: 16px; }
                    .pp-summary-card { position: static; margin-top: 0.25rem; padding: 1rem; }
                    .pp-complete-card { padding: 1rem; border-radius: 18px; }
                    .pp-other-tools-grid { grid-template-columns: 1fr; }
                }
            `}</style>
        </main>
    );
};

export default PdfProtect;
