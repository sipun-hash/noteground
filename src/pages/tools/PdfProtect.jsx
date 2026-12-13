import SEO from '../../components/SEO';
import React, { useState, useRef, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { createPortal } from 'react-dom';
import {
    ChevronLeft, ChevronDown, X, Upload, Lock, ShieldCheck, Eye, EyeOff,
    FileText, Check, AlertCircle, RotateCw, Key, Plus
} from 'lucide-react';
import JSZip from 'jszip';
import { encryptPDF } from '@pdfsmaller/pdf-encrypt';
import { consumeHandoffFiles } from '../../services/toolHandoffStore';
import ToolChainActions from '../../components/ToolChainActions';

const SmoothSelect = ({ value, onChange, options, ariaLabel }) => {
    const [open, setOpen] = useState(false);
    const containerRef = useRef(null);

    useEffect(() => {
        if (!open) return;
        const handleOutside = (e) => {
            if (containerRef.current && !containerRef.current.contains(e.target)) {
                setOpen(false);
            }
        };
        const handleKey = (e) => {
            if (e.key === 'Escape') setOpen(false);
        };
        document.addEventListener('mousedown', handleOutside);
        document.addEventListener('keydown', handleKey);
        return () => {
            document.removeEventListener('mousedown', handleOutside);
            document.removeEventListener('keydown', handleKey);
        };
    }, [open]);

    const selectedOption = options.find((opt) => opt.value === value) || options[0];

    return (
        <div className={`pp-dropdown ${open ? 'is-open' : ''}`} ref={containerRef}>
            <button
                type="button"
                className="pp-dropdown-trigger"
                onClick={() => setOpen((prev) => !prev)}
                aria-haspopup="listbox"
                aria-expanded={open}
                aria-label={ariaLabel}
            >
                <span className="pp-dropdown-value">{selectedOption?.label}</span>
                <ChevronDown size={14} className="pp-dropdown-chevron" />
            </button>

            {open && (
                <div className="pp-dropdown-menu" role="listbox">
                    {options.map((opt) => {
                        const isSelected = opt.value === value;
                        return (
                            <button
                                key={opt.value}
                                type="button"
                                role="option"
                                aria-selected={isSelected}
                                className={`pp-dropdown-item ${isSelected ? 'is-selected' : ''}`}
                                onClick={() => {
                                    onChange(opt.value);
                                    setOpen(false);
                                }}
                            >
                                <span className="pp-dropdown-item-label">{opt.label}</span>
                                {opt.hint && (
                                    <span className="pp-dropdown-item-hint">{opt.hint}</span>
                                )}
                                {isSelected && <Check size={13} className="pp-dropdown-check" />}
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

const ALGORITHM_OPTIONS = [
    { value: 'AES-256', label: 'AES 256-bit', hint: 'Recommended' },
    { value: 'RC4', label: 'RC4 128-bit', hint: 'Legacy' }
];

const PdfProtect = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const fileInputRef = useRef(null);

    const [files, setFiles] = useState([]);
    const [uploading, setUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [uploadStatus, setUploadStatus] = useState('');
    const [uploadStep, setUploadStep] = useState('read'); // 'read' | 'verify' | 'ready' | 'done'
    const [uploadMeta, setUploadMeta] = useState({ current: 0, total: 0, fileName: '', fileSize: 0 });

    const [processing, setProcessing] = useState(false);
    const [processProgress, setProcessProgress] = useState(0);
    const [processStatus, setProcessStatus] = useState('');
    const [error, setError] = useState(null);
    const [success, setSuccess] = useState(null);
    const [isDraggingOver, setIsDraggingOver] = useState(false);

    // Form settings
    const [userPassword, setUserPassword] = useState('');
    const [ownerPassword, setOwnerPassword] = useState('');
    const [allowPrinting, setAllowPrinting] = useState(true);
    const [algorithm, setAlgorithm] = useState('AES-256');
    const [outputName, setOutputName] = useState('protected_documents');

    // Show/hide passwords
    const [showUserPass, setShowUserPass] = useState(false);
    const [showOwnerPass, setShowOwnerPass] = useState(false);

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

        const newFiles = [];
        const totalCount = validCandidates.length;

        for (let i = 0; i < totalCount; i++) {
            const file = validCandidates[i];
            const basePct = (i / totalCount) * 85;
            const sliceSpan = 85 / totalCount;

            setUploadMeta({
                current: i + 1,
                total: totalCount,
                fileName: file.name,
                fileSize: file.size
            });

            try {
                setUploadStep('read');
                setUploadStatus(`Reading ${file.name}...`);
                setUploadProgress(Math.max(10, Math.round(basePct + sliceSpan * 0.35)));
                const arrayBuffer = await file.arrayBuffer();
                const bytes = new Uint8Array(arrayBuffer);

                setUploadStep('verify');
                setUploadStatus(`Verifying ${file.name}...`);
                setUploadProgress(Math.round(basePct + sliceSpan * 0.85));

                newFiles.push({
                    id: Math.random().toString(36).substring(2, 11),
                    name: file.name,
                    size: file.size,
                    bytes
                });
            } catch (err) {
                console.error("Error reading file:", err);
                setError(`Failed to read "${file.name}".`);
                setTimeout(() => setError(null), 3000);
            }
        }

        if (newFiles.length > 0) {
            setUploadStep('done');
            setUploadStatus('Ready to lock');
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
        navigate('/workspace/pdf-protect', { replace: true });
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
        const droppedFiles = Array.from(e.dataTransfer?.files || []);
        processSelectedFiles(droppedFiles);
    };

    const removeFile = (id) => {
        setFiles(prev => prev.filter(f => f.id !== id));
    };

    const handleClearAll = () => {
        setFiles([]);
        setUserPassword('');
        setOwnerPassword('');
    };

    const handleProcessProtect = async (options = {}) => {
        const skipDownload = Boolean(options && typeof options === 'object' && options.skipDownload === true);
        if (files.length === 0) return [];
        if (!userPassword.trim()) {
            setError("User password is required.");
            setTimeout(() => setError(null), 3000);
            return [];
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
                    algorithm,
                    allowPrinting
                });

                protectedFilesData.push({
                    name: fileObj.name.replace(/\.[^/.]+$/, "") + "_protected.pdf",
                    bytes: encryptedBytes
                });

                completed++;
                setProcessProgress(Math.round((completed / total) * 100));
            }

            if (skipDownload) {
                return protectedFilesData.map((item, idx) => {
                    const fileName = protectedFilesData.length === 1 && outputName.trim()
                        ? outputName.trim().replace(/\.[^/.]+$/, '') + '.pdf'
                        : (item.name || `protected_${idx + 1}.pdf`);
                    return new File([item.bytes], fileName, {
                        type: 'application/pdf',
                        lastModified: Date.now()
                    });
                });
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
                setTimeout(() => URL.revokeObjectURL(url), 1000);
            } else {
                setProcessStatus('Creating ZIP archive...');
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
                setTimeout(() => URL.revokeObjectURL(url), 1000);
            }

            setSuccess("Protected PDF downloaded.");
            setTimeout(() => setSuccess(null), 3000);
            return [];
        } catch (err) {
            console.error("Encryption protection failed:", err);
            setError(`Encryption failed: ${err.message || 'Could not protect PDF'}`);
            return [];
        } finally {
            setProcessing(false);
        }
    };

    const totalSize = files.reduce((acc, f) => acc + f.size, 0);

    const ringRadius = 42;
    const ringCircumference = 2 * Math.PI * ringRadius;
    const ringOffset = ringCircumference - (uploadProgress / 100) * ringCircumference;

    const uploadStages = [
        { key: 'read', label: 'Read' },
        { key: 'verify', label: 'Verify' },
        { key: 'ready', label: 'Ready' }
    ];
    const activeStageIndex =
        uploadStep === 'done' ? 3 : uploadStages.findIndex(s => s.key === uploadStep);

    return (
        <main className="pop-in pp-page">
            <SEO
                title="Protect PDF Tool"
                description="Password protect PDF files with AES-256 encryption locally in your browser."
            />

            {/* Full-Width Header (No icon containers) */}
            <header className="pp-header">
                <div className="pp-header-left">
                    <button
                        type="button"
                        onClick={() => navigate('/workspace')}
                        className="pp-bare-icon-btn"
                        aria-label="Back to Workspace"
                        title="Back"
                    >
                        <ChevronLeft size={19} strokeWidth={2.2} />
                    </button>
                    <div className="pp-header-brand">
                        <Lock size={17} strokeWidth={2.2} className="pp-brand-icon" />
                        <h1 className="pp-title">Protect PDF</h1>
                    </div>
                </div>

                {files.length > 0 && (
                    <button
                        type="button"
                        onClick={handleClearAll}
                        className="pp-clear-btn"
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
                        {/* Layered 3D Lock Emblem */}
                        <div className="pp-hero-emblem" aria-hidden="true">
                            <div className="pp-paper-card pp-paper-back">
                                <span className="pp-mini-line" />
                                <span className="pp-mini-line short" />
                            </div>
                            <div className="pp-paper-card pp-paper-front">
                                <Lock size={12} className="pp-mini-lock" />
                            </div>
                            <div className="pp-dropzone-icon">
                                <Upload size={22} strokeWidth={2.1} />
                            </div>
                        </div>

                        <h2 className="pp-dropzone-title">
                            Drop PDFs here or <span>browse</span>
                        </h2>
                        <p className="pp-dropzone-sub">
                            Encrypt documents with passwords &amp; permission controls
                        </p>
                    </div>

                    <div className="pp-capabilities">
                        <div className="pp-cap-item">
                            <Key size={18} className="pp-cap-bare-icon is-indigo" />
                            <div className="pp-cap-text">
                                <h3>Access Password</h3>
                                <p>Require key to open</p>
                            </div>
                        </div>

                        <div className="pp-cap-item">
                            <Lock size={18} className="pp-cap-bare-icon is-blue" />
                            <div className="pp-cap-text">
                                <h3>Print Control</h3>
                                <p>Restrict printing rights</p>
                            </div>
                        </div>

                        <div className="pp-cap-item">
                            <ShieldCheck size={18} className="pp-cap-bare-icon is-green" />
                            <div className="pp-cap-text">
                                <h3>AES-256 Lock</h3>
                                <p>Client-side encryption</p>
                            </div>
                        </div>
                    </div>
                </section>
            ) : (
                /* Full-Width Active Workspace */
                <div className="pp-workspace-grid">
                    {/* Left: Documents List */}
                    <section
                        className={`pp-card pp-docs-card ${isDraggingOver ? 'is-dragging' : ''}`}
                        onDragOver={handleDragOver}
                        onDragLeave={handleDragLeave}
                        onDrop={handleDrop}
                    >
                        <div className="pp-card-header">
                            <div className="pp-card-head-left">
                                <span className="pp-card-title">
                                    Documents ({files.length})
                                </span>
                                <span className="pp-pill-meta">
                                    {formatBytes(totalSize)}
                                </span>
                            </div>
                            <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                className="pp-add-btn"
                            >
                                <Plus size={14} />
                                <span>Add PDFs</span>
                            </button>
                        </div>

                        <div className="pp-file-list">
                            {files.map((file) => (
                                <div key={file.id} className="pp-file-row">
                                    <FileText size={16} className="pp-file-bare-icon" />
                                    <div className="pp-file-info">
                                        <p className="pp-file-name">{file.name}</p>
                                        <p className="pp-file-meta">
                                            {formatBytes(file.size)} · Ready to encrypt
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => removeFile(file.id)}
                                        className="pp-file-remove"
                                        aria-label={`Remove ${file.name}`}
                                        title="Remove"
                                    >
                                        <X size={14} />
                                    </button>
                                </div>
                            ))}
                        </div>
                    </section>

                    {/* Right: Security Controls Sidebar */}
                    <aside className="pp-sidebar">
                        <div className="pp-card pp-sidebar-card">
                            <div className="pp-form-grid">
                                <div className="pp-field pp-span-2">
                                    <div className="pp-label-row">
                                        <label className="pp-label">User Password (To Open)</label>
                                        {!userPassword.trim() && (
                                            <span className="pp-req-tag">Required</span>
                                        )}
                                    </div>
                                    <div className="pp-pass-wrap">
                                        <input
                                            type={showUserPass ? 'text' : 'password'}
                                            value={userPassword}
                                            onChange={(e) => setUserPassword(e.target.value)}
                                            placeholder="Enter open password..."
                                            className="pp-input pp-pass-input"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setShowUserPass(prev => !prev)}
                                            className="pp-eye-btn"
                                            aria-label={showUserPass ? 'Hide password' : 'Show password'}
                                        >
                                            {showUserPass ? <EyeOff size={15} /> : <Eye size={15} />}
                                        </button>
                                    </div>
                                </div>

                                <div className="pp-field pp-span-2">
                                    <label className="pp-label">Owner Password (Optional)</label>
                                    <div className="pp-pass-wrap">
                                        <input
                                            type={showOwnerPass ? 'text' : 'password'}
                                            value={ownerPassword}
                                            onChange={(e) => setOwnerPassword(e.target.value)}
                                            placeholder="Master permissions password..."
                                            className="pp-input pp-pass-input"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setShowOwnerPass(prev => !prev)}
                                            className="pp-eye-btn"
                                            aria-label={showOwnerPass ? 'Hide password' : 'Show password'}
                                        >
                                            {showOwnerPass ? <EyeOff size={15} /> : <Eye size={15} />}
                                        </button>
                                    </div>
                                </div>

                                <div className="pp-field">
                                    <label className="pp-label">Encryption</label>
                                    <SmoothSelect
                                        value={algorithm}
                                        onChange={setAlgorithm}
                                        options={ALGORITHM_OPTIONS}
                                        ariaLabel="Encryption Algorithm"
                                    />
                                </div>

                                <div className="pp-field">
                                    <label className="pp-label">Printing</label>
                                    <label className="pp-toggle-row is-compact">
                                        <span>Allow Print</span>
                                        <input
                                            type="checkbox"
                                            checked={allowPrinting}
                                            onChange={(e) => setAllowPrinting(e.target.checked)}
                                            className="pp-switch-input"
                                        />
                                        <span className="pp-switch-track" />
                                    </label>
                                </div>
                            </div>

                            <div className="pp-output-section">
                                <div className="pp-field">
                                    <label className="pp-label">Output Filename</label>
                                    <div className="pp-suffix-group">
                                        <input
                                            type="text"
                                            value={outputName}
                                            onChange={(e) => setOutputName(e.target.value)}
                                            placeholder="protected_documents"
                                            className="pp-input pp-suffix-input"
                                        />
                                        <span className="pp-suffix-tag">
                                            {files.length > 1 ? '.zip' : '.pdf'}
                                        </span>
                                    </div>
                                </div>

                                <button
                                    type="button"
                                    className="pp-primary-btn"
                                    onClick={handleProcessProtect}
                                    disabled={processing || files.length === 0 || !userPassword.trim()}
                                >
                                    {processing ? (
                                        <RotateCw className="spin" size={15} />
                                    ) : (
                                        <>
                                            <Lock size={15} />
                                            <span>Protect &amp; Download</span>
                                        </>
                                    )}
                                </button>

                                {files.length > 0 && (
                                    <ToolChainActions
                                        currentToolId="pdf-protect"
                                        fileCount={files.length}
                                        disabled={processing || files.length === 0 || !userPassword.trim()}
                                        title={userPassword.trim() ? 'Protect & send to' : 'Set a password to send to next tool'}
                                        onPrepareFiles={() => handleProcessProtect({ skipDownload: true })}
                                    />
                                )}
                            </div>
                        </div>
                    </aside>
                </div>
            )}

            {/* Creative Upload Progress Visual Overlay */}
            {uploading && createPortal(
                <div className="pp-modal-overlay">
                    <div className="pp-upload-card">
                        <div className="pp-upload-visual">
                            <svg className="pp-progress-ring" viewBox="0 0 100 100" aria-hidden="true">
                                <defs>
                                    <linearGradient id="ppRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                                        <stop offset="0%" stopColor="#6366f1" />
                                        <stop offset="100%" stopColor="#4f46e5" />
                                    </linearGradient>
                                </defs>
                                <circle cx="50" cy="50" r={ringRadius} className="pp-ring-bg" />
                                <circle
                                    cx="50"
                                    cy="50"
                                    r={ringRadius}
                                    className="pp-ring-fill"
                                    stroke="url(#ppRingGrad)"
                                    strokeDasharray={ringCircumference}
                                    strokeDashoffset={ringOffset}
                                />
                            </svg>

                            <div className="pp-scan-doc">
                                <div className="pp-scan-lines">
                                    <span />
                                    <span className="short" />
                                    <span />
                                </div>
                                <div className={`pp-scan-seal ${uploadProgress >= 60 ? 'is-stamped' : ''}`}>
                                    {uploadStep === 'done' ? <Check size={12} strokeWidth={3} /> : <Lock size={11} />}
                                </div>
                                <div className="pp-scan-beam" />
                            </div>
                        </div>

                        <div className="pp-upload-badge-row">
                            <span className="pp-upload-count">
                                File {uploadMeta.current} of {uploadMeta.total}
                            </span>
                            {uploadMeta.fileSize > 0 && (
                                <span className="pp-upload-size">{formatBytes(uploadMeta.fileSize)}</span>
                            )}
                        </div>

                        <h3 className="pp-upload-title">
                            {uploadStep === 'done' ? 'Ready to Lock' : 'Preparing Document'}
                        </h3>
                        <p className="pp-upload-status">{uploadStatus}</p>

                        <div className="pp-depth-progress-wrap">
                            <div className="pp-depth-progress-track">
                                <div className="pp-depth-progress-fill" style={{ width: `${uploadProgress}%` }}>
                                    <span className="pp-depth-progress-glow" />
                                </div>
                            </div>
                            <span className="pp-depth-progress-pct">{uploadProgress}%</span>
                        </div>

                        <div className="pp-upload-stages">
                            {uploadStages.map((st, idx) => {
                                const isDone = idx < activeStageIndex;
                                const isCurrent = idx === activeStageIndex;
                                return (
                                    <div
                                        key={st.key}
                                        className={`pp-stage-pill ${isDone ? 'is-done' : ''} ${isCurrent ? 'is-current' : ''}`}
                                    >
                                        <span className="pp-stage-dot">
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
                <div className="pp-modal-overlay">
                    <div className="pp-upload-card">
                        <div className="pp-modal-spinner">
                            <Lock size={22} />
                        </div>
                        <h3 className="pp-upload-title">Encrypting Document</h3>
                        <p className="pp-upload-status">{processStatus}</p>
                        <div className="pp-depth-progress-wrap">
                            <div className="pp-depth-progress-track">
                                <div className="pp-depth-progress-fill" style={{ width: `${processProgress}%` }}>
                                    <span className="pp-depth-progress-glow" />
                                </div>
                            </div>
                            <span className="pp-depth-progress-pct">{processProgress}%</span>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            <style>{`
                .pp-page {
                    width: 100%;
                    padding: 0.85rem 1.5rem 2.5rem;
                    box-sizing: border-box;
                    --pp-depth-raised: 6px 6px 14px rgba(163, 177, 198, 0.28),
                                       -6px -6px 14px rgba(255, 255, 255, 0.95);
                    --pp-depth-raised-sm: 3px 3px 8px rgba(163, 177, 198, 0.26),
                                          -3px -3px 8px rgba(255, 255, 255, 0.95);
                    --pp-depth-inset: inset 3px 3px 7px rgba(163, 177, 198, 0.28),
                                      inset -3px -3px 7px rgba(255, 255, 255, 0.9);
                    --pp-depth-inset-lg: inset 5px 5px 12px rgba(163, 177, 198, 0.34),
                                         inset -5px -5px 12px rgba(255, 255, 255, 0.95);
                }

                /* Full-Width Header with Bare Icons */
                .pp-header {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    height: 46px;
                    padding: 0 0.85rem;
                    background: linear-gradient(145deg, #ffffff 0%, #f8fafc 100%);
                    border: 1px solid rgba(255, 255, 255, 0.9);
                    border-radius: 12px;
                    box-shadow: var(--pp-depth-raised);
                    margin-bottom: 1rem;
                }
                .pp-header-left {
                    display: flex;
                    align-items: center;
                    gap: 0.55rem;
                }
                .pp-bare-icon-btn {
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
                .pp-bare-icon-btn:hover {
                    background: rgba(15, 23, 42, 0.05);
                    color: #0f172a;
                }
                .pp-header-brand {
                    display: flex;
                    align-items: center;
                    gap: 0.45rem;
                }
                .pp-brand-icon {
                    color: #4f46e5;
                    flex-shrink: 0;
                }
                .pp-title {
                    font-size: 0.96rem;
                    font-weight: 700;
                    color: #0f172a;
                    margin: 0;
                    line-height: 1.2;
                    letter-spacing: -0.01em;
                }
                .pp-clear-btn {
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
                .pp-clear-btn:hover { background: #fef2f2; }

                /* Empty State */
                .pp-empty-wrap {
                    width: 100%;
                    display: flex;
                    flex-direction: column;
                    gap: 1rem;
                }
                .pp-dropzone {
                    position: relative;
                    height: 220px;
                    border: 1.5px solid rgba(99, 102, 241, 0.22);
                    border-radius: 16px;
                    background: radial-gradient(circle at center, #ffffff 0%, #f8fafc 100%);
                    box-shadow: var(--pp-depth-inset-lg);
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
                .pp-dropzone::before {
                    content: '';
                    position: absolute;
                    inset: 12px;
                    border: 1.5px dashed rgba(99, 102, 241, 0.26);
                    border-radius: 11px;
                    pointer-events: none;
                    transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
                }
                .pp-dropzone:hover,
                .pp-dropzone.is-dragging {
                    border-color: rgba(99, 102, 241, 0.48);
                    background: radial-gradient(circle at center, #ffffff 0%, #eef2ff 100%);
                }
                .pp-dropzone:hover::before,
                .pp-dropzone.is-dragging::before {
                    inset: 8px;
                    border-color: rgba(99, 102, 241, 0.52);
                }

                .pp-hero-emblem {
                    position: relative;
                    width: 82px;
                    height: 62px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    margin-bottom: 0.85rem;
                }
                .pp-paper-card {
                    position: absolute;
                    width: 34px;
                    height: 44px;
                    background: #ffffff;
                    border: 1px solid rgba(99, 102, 241, 0.16);
                    border-radius: 6px;
                    box-shadow: var(--pp-depth-raised-sm);
                    transition: transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
                    pointer-events: none;
                }
                .pp-paper-back {
                    left: 6px;
                    top: 8px;
                    transform: rotate(-11deg);
                    padding: 8px 6px;
                    display: flex;
                    flex-direction: column;
                    gap: 4px;
                }
                .pp-mini-line {
                    display: block;
                    height: 3px;
                    width: 100%;
                    border-radius: 2px;
                    background: #e2e8f0;
                }
                .pp-mini-line.short { width: 65%; }
                .pp-paper-front {
                    right: 6px;
                    top: 8px;
                    transform: rotate(11deg);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                }
                .pp-mini-lock {
                    color: #6366f1;
                    opacity: 0.75;
                    transform: rotate(-8deg);
                }
                .pp-dropzone:hover .pp-paper-back,
                .pp-dropzone.is-dragging .pp-paper-back {
                    transform: translate(-6px, -3px) rotate(-17deg);
                }
                .pp-dropzone:hover .pp-paper-front,
                .pp-dropzone.is-dragging .pp-paper-front {
                    transform: translate(6px, -3px) rotate(17deg);
                }
                .pp-dropzone-icon {
                    position: relative;
                    z-index: 2;
                    width: 46px;
                    height: 46px;
                    border-radius: 12px;
                    background: #ffffff;
                    color: #4f46e5;
                    border: 1px solid rgba(99, 102, 241, 0.16);
                    box-shadow: var(--pp-depth-raised);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    transition: transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1), color 0.2s;
                }
                .pp-dropzone:hover .pp-dropzone-icon,
                .pp-dropzone.is-dragging .pp-dropzone-icon {
                    transform: translateY(-4px) scale(1.05);
                    color: #4338ca;
                }
                .pp-dropzone-title {
                    font-size: 1rem;
                    font-weight: 700;
                    color: #0f172a;
                    margin: 0 0 0.25rem 0;
                    line-height: 1.3;
                    position: relative;
                    z-index: 2;
                }
                .pp-dropzone-title span { color: #4f46e5; }
                .pp-dropzone-sub {
                    font-size: 0.8125rem;
                    color: #64748b;
                    margin: 0;
                    line-height: 1.4;
                    position: relative;
                    z-index: 2;
                }

                /* Capability Strip */
                .pp-capabilities {
                    display: grid;
                    grid-template-columns: repeat(3, 1fr);
                    gap: 1rem;
                }
                .pp-cap-item {
                    display: flex;
                    align-items: center;
                    gap: 0.75rem;
                    padding: 0.85rem 1.05rem;
                    background: linear-gradient(145deg, #ffffff 0%, #f8fafc 100%);
                    border: 1px solid rgba(255, 255, 255, 0.9);
                    border-radius: 13px;
                    box-shadow: var(--pp-depth-raised);
                    transition: transform 0.2s ease;
                }
                .pp-cap-item:hover { transform: translateY(-2px); }
                .pp-cap-bare-icon { flex-shrink: 0; }
                .pp-cap-bare-icon.is-indigo { color: #4f46e5; }
                .pp-cap-bare-icon.is-blue { color: #2563eb; }
                .pp-cap-bare-icon.is-green { color: #059669; }
                .pp-cap-text { min-width: 0; }
                .pp-cap-text h3 {
                    font-size: 0.82rem;
                    font-weight: 700;
                    color: #0f172a;
                    margin: 0;
                    line-height: 1.25;
                }
                .pp-cap-text p {
                    font-size: 0.72rem;
                    color: #64748b;
                    margin: 0.1rem 0 0 0;
                    line-height: 1.25;
                }

                /* Full-Width Active Workspace */
                .pp-workspace-grid {
                    display: grid;
                    grid-template-columns: 1fr;
                    gap: 1rem;
                    align-items: start;
                }
                @media (min-width: 900px) {
                    .pp-workspace-grid {
                        grid-template-columns: minmax(0, 1fr) 390px;
                        align-items: stretch;
                    }
                }

                .pp-card {
                    background: linear-gradient(145deg, #ffffff 0%, #f8fafc 100%);
                    border: 1px solid rgba(255, 255, 255, 0.9);
                    border-radius: 13px;
                    box-shadow: var(--pp-depth-raised);
                    overflow: hidden;
                }
                .pp-card.is-dragging {
                    border-color: #6366f1;
                    box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.15), var(--pp-depth-raised);
                }
                .pp-card-header {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.65rem;
                    padding: 0.6rem 0.9rem;
                    border-bottom: 1px solid rgba(226, 232, 240, 0.7);
                }
                .pp-card-head-left {
                    display: flex;
                    align-items: center;
                    gap: 0.5rem;
                    min-width: 0;
                }
                .pp-card-title {
                    font-size: 0.8rem;
                    font-weight: 700;
                    color: #0f172a;
                    flex-shrink: 0;
                }
                .pp-pill-meta {
                    font-size: 0.68rem;
                    font-weight: 600;
                    color: #64748b;
                    background: #f1f5f9;
                    box-shadow: var(--pp-depth-inset);
                    padding: 0.16rem 0.55rem;
                    border-radius: 999px;
                    white-space: nowrap;
                }

                /* Documents List */
                .pp-docs-card {
                    display: flex;
                    flex-direction: column;
                }
                .pp-add-btn {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.25rem;
                    height: 26px;
                    padding: 0 0.55rem;
                    border-radius: 7px;
                    background: transparent;
                    color: #4f46e5;
                    border: none;
                    font-size: 0.75rem;
                    font-weight: 600;
                    cursor: pointer;
                    flex-shrink: 0;
                    transition: background 0.15s;
                }
                .pp-add-btn:hover { background: #eef2ff; }
                .pp-file-list {
                    display: flex;
                    flex-direction: column;
                    flex: 1;
                    max-height: 410px;
                    overflow-y: auto;
                }
                .pp-file-row {
                    display: flex;
                    align-items: center;
                    gap: 0.65rem;
                    padding: 0.65rem 0.9rem;
                    border-bottom: 1px solid rgba(226, 232, 240, 0.6);
                    transition: background 0.15s;
                }
                .pp-file-row:last-child { border-bottom: none; }
                .pp-file-row:hover { background: rgba(248, 250, 252, 0.9); }
                .pp-file-bare-icon {
                    color: #4f46e5;
                    flex-shrink: 0;
                }
                .pp-file-info {
                    flex: 1;
                    min-width: 0;
                }
                .pp-file-name {
                    font-size: 0.8rem;
                    font-weight: 600;
                    color: #0f172a;
                    margin: 0;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }
                .pp-file-meta {
                    font-size: 0.7rem;
                    color: #64748b;
                    margin: 0.1rem 0 0 0;
                }
                .pp-file-remove {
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
                .pp-file-remove:hover {
                    background: #fee2e2;
                    color: #dc2626;
                }

                /* Sidebar Controls */
                .pp-sidebar {
                    position: relative;
                    z-index: 20;
                }
                .pp-sidebar-card {
                    padding: 0.95rem;
                    overflow: visible;
                    height: 100%;
                    display: flex;
                    flex-direction: column;
                    justify-content: space-between;
                    box-sizing: border-box;
                }
                .pp-form-grid {
                    display: grid;
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                    gap: 0.7rem;
                }
                .pp-field {
                    display: flex;
                    flex-direction: column;
                    gap: 0.28rem;
                    min-width: 0;
                }
                .pp-span-2 { grid-column: span 2; }
                .pp-label-row {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.4rem;
                }
                .pp-label {
                    font-size: 0.7rem;
                    font-weight: 600;
                    color: #475569;
                }
                .pp-req-tag {
                    font-size: 0.64rem;
                    font-weight: 600;
                    color: #dc2626;
                }
                .pp-input {
                    width: 100%;
                    height: 35px;
                    padding: 0 0.65rem;
                    border: 1px solid rgba(226, 232, 240, 0.6);
                    border-radius: 8px;
                    background: #f8fafc;
                    box-shadow: var(--pp-depth-inset);
                    color: #0f172a;
                    font-size: 0.79rem;
                    font-weight: 500;
                    outline: none;
                    transition: border-color 0.15s, background 0.15s, box-shadow 0.15s;
                    box-sizing: border-box;
                }
                .pp-input:focus {
                    border-color: #6366f1;
                    background: #ffffff;
                    box-shadow: var(--pp-depth-inset), 0 0 0 2px rgba(99, 102, 241, 0.14);
                }

                .pp-pass-wrap {
                    position: relative;
                    display: flex;
                    align-items: center;
                }
                .pp-pass-input {
                    padding-right: 2.2rem;
                }
                .pp-eye-btn {
                    position: absolute;
                    right: 0.5rem;
                    width: 24px;
                    height: 24px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    background: transparent;
                    border: none;
                    color: #94a3b8;
                    cursor: pointer;
                    border-radius: 5px;
                    transition: color 0.15s;
                }
                .pp-eye-btn:hover { color: #475569; }

                /* Smooth Custom Filter Dropdown UI */
                .pp-dropdown {
                    position: relative;
                    width: 100%;
                }
                .pp-dropdown-trigger {
                    width: 100%;
                    height: 35px;
                    padding: 0 0.55rem 0 0.65rem;
                    border: 1px solid rgba(226, 232, 240, 0.65);
                    border-radius: 8px;
                    background: #f8fafc;
                    box-shadow: var(--pp-depth-inset);
                    color: #0f172a;
                    font-size: 0.78rem;
                    font-weight: 500;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.35rem;
                    cursor: pointer;
                    transition: border-color 0.15s, background 0.15s, box-shadow 0.15s;
                    box-sizing: border-box;
                }
                .pp-dropdown-trigger:hover {
                    background: #ffffff;
                    border-color: rgba(99, 102, 241, 0.35);
                }
                .pp-dropdown.is-open .pp-dropdown-trigger {
                    border-color: #6366f1;
                    background: #ffffff;
                    box-shadow: var(--pp-depth-inset), 0 0 0 2px rgba(99, 102, 241, 0.14);
                }
                .pp-dropdown-value {
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    min-width: 0;
                    text-align: left;
                }
                .pp-dropdown-chevron {
                    color: #64748b;
                    flex-shrink: 0;
                    transition: transform 0.2s cubic-bezier(0.4, 0, 0.2, 1), color 0.15s;
                }
                .pp-dropdown.is-open .pp-dropdown-chevron {
                    transform: rotate(180deg);
                    color: #4f46e5;
                }
                .pp-dropdown-menu {
                    position: absolute;
                    top: calc(100% + 5px);
                    left: 0;
                    min-width: max(100%, 190px);
                    padding: 4px;
                    background: #ffffff;
                    border: 1px solid rgba(226, 232, 240, 0.9);
                    border-radius: 10px;
                    box-shadow: 0 12px 28px rgba(15, 23, 42, 0.12), 0 2px 6px rgba(15, 23, 42, 0.06);
                    z-index: 80;
                    display: flex;
                    flex-direction: column;
                    gap: 2px;
                    transform-origin: top center;
                    animation: ppDropReveal 0.16s cubic-bezier(0.16, 1, 0.3, 1);
                }
                @keyframes ppDropReveal {
                    from { opacity: 0; transform: translateY(-4px) scale(0.97); }
                    to { opacity: 1; transform: translateY(0) scale(1); }
                }
                .pp-dropdown-item {
                    width: 100%;
                    padding: 0.44rem 0.55rem;
                    border: none;
                    border-radius: 7px;
                    background: transparent;
                    color: #334155;
                    font-size: 0.76rem;
                    font-weight: 500;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.4rem;
                    cursor: pointer;
                    text-align: left;
                    transition: background 0.12s, color 0.12s;
                }
                .pp-dropdown-item:hover { background: #f8fafc; color: #0f172a; }
                .pp-dropdown-item.is-selected {
                    background: #eef2ff;
                    color: #4338ca;
                    font-weight: 600;
                }
                .pp-dropdown-item-label {
                    flex: 1;
                    min-width: 0;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }
                .pp-dropdown-item-hint {
                    font-size: 0.65rem;
                    color: #94a3b8;
                    font-weight: 500;
                    flex-shrink: 0;
                }
                .pp-dropdown-item.is-selected .pp-dropdown-item-hint { color: #6366f1; }
                .pp-dropdown-check { color: #4f46e5; flex-shrink: 0; }

                /* Toggle Switch */
                .pp-toggle-row {
                    position: relative;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    background: #f8fafc;
                    border: 1px solid rgba(255, 255, 255, 0.9);
                    box-shadow: var(--pp-depth-raised-sm);
                    border-radius: 8px;
                    cursor: pointer;
                    font-size: 0.76rem;
                    font-weight: 600;
                    color: #0f172a;
                }
                .pp-toggle-row.is-compact {
                    height: 35px;
                    padding: 0 0.6rem;
                }
                .pp-switch-input {
                    position: absolute;
                    opacity: 0;
                    width: 0;
                    height: 0;
                }
                .pp-switch-track {
                    position: relative;
                    width: 32px;
                    height: 18px;
                    border-radius: 999px;
                    background: #cbd5e1;
                    box-shadow: inset 1px 1px 3px rgba(0, 0, 0, 0.15);
                    transition: background 0.2s;
                    flex-shrink: 0;
                }
                .pp-switch-track::after {
                    content: '';
                    position: absolute;
                    top: 2px;
                    left: 2px;
                    width: 14px;
                    height: 14px;
                    border-radius: 50%;
                    background: #ffffff;
                    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
                    transition: transform 0.2s;
                }
                .pp-switch-input:checked + .pp-switch-track { background: #4f46e5; }
                .pp-switch-input:checked + .pp-switch-track::after { transform: translateX(14px); }

                /* Output Section */
                .pp-output-section {
                    margin-top: 0.9rem;
                    padding-top: 0.9rem;
                    border-top: 1px solid rgba(226, 232, 240, 0.8);
                }
                .pp-suffix-group {
                    display: flex;
                    align-items: center;
                    height: 35px;
                    border: 1px solid rgba(226, 232, 240, 0.6);
                    border-radius: 8px;
                    background: #f8fafc;
                    box-shadow: var(--pp-depth-inset);
                    overflow: hidden;
                }
                .pp-suffix-group:focus-within {
                    border-color: #6366f1;
                    background: #ffffff;
                    box-shadow: var(--pp-depth-inset), 0 0 0 2px rgba(99, 102, 241, 0.14);
                }
                .pp-suffix-input {
                    border: none !important;
                    background: transparent !important;
                    box-shadow: none !important;
                    height: 100%;
                    border-radius: 0;
                }
                .pp-suffix-tag {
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

                .pp-primary-btn {
                    margin-top: 0.85rem;
                    width: 100%;
                    height: 40px;
                    border-radius: 10px;
                    border: none;
                    background: linear-gradient(135deg, #6366f1 0%, #4f46e5 100%);
                    color: #ffffff;
                    font-size: 0.82rem;
                    font-weight: 600;
                    box-shadow: 0 5px 15px rgba(79, 70, 229, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.25);
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    gap: 0.45rem;
                    cursor: pointer;
                    transition: all 0.2s ease;
                }
                .pp-primary-btn:hover:not(:disabled) {
                    background: linear-gradient(135deg, #4f46e5 0%, #4338ca 100%);
                    box-shadow: 0 8px 22px rgba(79, 70, 229, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.3);
                    transform: translateY(-1px);
                }
                .pp-primary-btn:disabled {
                    background: #cbd5e1;
                    color: #64748b;
                    box-shadow: none;
                    cursor: not-allowed;
                }

                /* Creative Upload Progress Modal */
                .pp-modal-overlay {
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
                    animation: ppFadeIn 0.18s ease-out;
                }
                @keyframes ppFadeIn {
                    from { opacity: 0; }
                    to { opacity: 1; }
                }
                .pp-upload-card {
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

                .pp-upload-visual {
                    position: relative;
                    width: 104px;
                    height: 104px;
                    margin: 0 auto 1.1rem;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                }
                .pp-progress-ring {
                    position: absolute;
                    inset: 0;
                    width: 100%;
                    height: 100%;
                    transform: rotate(-90deg);
                }
                .pp-ring-bg {
                    fill: none;
                    stroke: #e2e8f0;
                    stroke-width: 5;
                }
                .pp-ring-fill {
                    fill: none;
                    stroke-width: 5;
                    stroke-linecap: round;
                    transition: stroke-dashoffset 0.25s ease;
                    filter: drop-shadow(0 0 6px rgba(99, 102, 241, 0.35));
                }

                .pp-scan-doc {
                    position: relative;
                    width: 48px;
                    height: 60px;
                    background: #ffffff;
                    border: 1px solid rgba(99, 102, 241, 0.22);
                    border-radius: 7px;
                    box-shadow: 4px 4px 10px rgba(163, 177, 198, 0.35),
                                -3px -3px 8px rgba(255, 255, 255, 0.95);
                    padding: 10px 8px;
                    display: flex;
                    flex-direction: column;
                    justify-content: space-between;
                    overflow: hidden;
                }
                .pp-scan-lines {
                    display: flex;
                    flex-direction: column;
                    gap: 4px;
                }
                .pp-scan-lines span {
                    display: block;
                    height: 3px;
                    width: 100%;
                    background: #e2e8f0;
                    border-radius: 2px;
                }
                .pp-scan-lines span.short { width: 68%; }
                .pp-scan-seal {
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
                .pp-scan-seal.is-stamped {
                    color: #4f46e5;
                    background: #eef2ff;
                    border: 1px solid rgba(99, 102, 241, 0.45);
                    transform: scale(1.06);
                }
                .pp-scan-beam {
                    position: absolute;
                    left: 0;
                    right: 0;
                    height: 3px;
                    background: linear-gradient(90deg, transparent, #6366f1, transparent);
                    box-shadow: 0 0 10px rgba(99, 102, 241, 0.75);
                    animation: ppScanSweep 1.35s ease-in-out infinite;
                }
                @keyframes ppScanSweep {
                    0% { top: 4px; opacity: 0.4; }
                    50% { top: calc(100% - 7px); opacity: 1; }
                    100% { top: 4px; opacity: 0.4; }
                }

                .pp-upload-badge-row {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 0.45rem;
                    margin-bottom: 0.55rem;
                }
                .pp-upload-count,
                .pp-upload-size {
                    font-size: 0.68rem;
                    font-weight: 700;
                    padding: 0.18rem 0.55rem;
                    border-radius: 999px;
                }
                .pp-upload-count { background: #eef2ff; color: #4f46e5; }
                .pp-upload-size { background: #f1f5f9; color: #475569; }
                .pp-upload-title {
                    font-size: 1.02rem;
                    font-weight: 700;
                    color: #0f172a;
                    margin: 0 0 0.25rem 0;
                }
                .pp-upload-status {
                    font-size: 0.78rem;
                    color: #64748b;
                    margin: 0 0 1.15rem 0;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }

                .pp-depth-progress-wrap {
                    display: flex;
                    align-items: center;
                    gap: 0.65rem;
                }
                .pp-depth-progress-track {
                    flex: 1;
                    height: 10px;
                    background: #eef2f6;
                    border-radius: 999px;
                    box-shadow: inset 2px 2px 4px rgba(163, 177, 198, 0.35),
                                inset -2px -2px 4px rgba(255, 255, 255, 0.9);
                    overflow: hidden;
                    padding: 1.5px;
                }
                .pp-depth-progress-fill {
                    position: relative;
                    height: 100%;
                    border-radius: 999px;
                    background: linear-gradient(90deg, #6366f1 0%, #4f46e5 100%);
                    transition: width 0.2s ease;
                    overflow: hidden;
                }
                .pp-depth-progress-glow {
                    position: absolute;
                    top: 0;
                    right: 0;
                    width: 18px;
                    height: 100%;
                    background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.65));
                }
                .pp-depth-progress-pct {
                    font-size: 0.78rem;
                    font-weight: 700;
                    color: #4f46e5;
                    min-width: 36px;
                    text-align: right;
                    font-variant-numeric: tabular-nums;
                }

                .pp-upload-stages {
                    margin-top: 1.15rem;
                    padding-top: 0.9rem;
                    border-top: 1px solid rgba(226, 232, 240, 0.8);
                    display: grid;
                    grid-template-columns: repeat(3, 1fr);
                    gap: 0.45rem;
                }
                .pp-stage-pill {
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
                .pp-stage-dot {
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
                .pp-stage-pill.is-current { color: #4338ca; background: #eef2ff; }
                .pp-stage-pill.is-current .pp-stage-dot { background: #4f46e5; color: #ffffff; }
                .pp-stage-pill.is-done { color: #059669; background: #ecfdf5; }
                .pp-stage-pill.is-done .pp-stage-dot { background: #10b981; color: #ffffff; }

                .pp-modal-spinner {
                    width: 50px;
                    height: 50px;
                    margin: 0 auto 1rem;
                    border-radius: 14px;
                    background: #eef2ff;
                    color: #4f46e5;
                    box-shadow: 4px 4px 10px rgba(163, 177, 198, 0.3),
                                -4px -4px 10px rgba(255, 255, 255, 0.95);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                }

                .spin { animation: pp-spin 1s linear infinite; }
                @keyframes pp-spin {
                    from { transform: rotate(0deg); }
                    to { transform: rotate(360deg); }
                }

                /* Tablet & Mobile Responsiveness */
                @media (max-width: 768px) {
                    .pp-page {
                        padding: 0.5rem 0.75rem 3rem;
                    }
                    .pp-header {
                        position: sticky;
                        top: 0.5rem;
                        z-index: 50;
                        height: 44px;
                        margin-bottom: 0.75rem;
                    }
                    .pp-title { font-size: 0.9rem; }
                    .pp-clear-btn span { display: none; }
                    .pp-clear-btn {
                        width: 30px;
                        padding: 0;
                        justify-content: center;
                    }
                    .pp-dropzone { height: 185px; }
                    .pp-capabilities {
                        grid-template-columns: 1fr;
                        gap: 0.55rem;
                    }
                    .pp-file-list {
                        max-height: 150px;
                    }
                }
            `}</style>
        </main>
    );
};

export default PdfProtect;
