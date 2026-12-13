import SEO from '../components/SEO';
import React, { useState, useRef, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { uploadToCloudinary } from '../services/cloudinary';
import { collection, addDoc, serverTimestamp, doc, updateDoc, increment, query, where, getDocs, arrayUnion, limit } from 'firebase/firestore';
import { db } from '../services/firebase';
import { 
    FileUp, CheckCircle2, ChevronLeft, Type, Book, PenTool, FileText, X, 
    UploadCloud, ShieldCheck, Check, Send, Sparkles, AlertCircle,
    FileCheck2
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useConfig } from '../context/ConfigContext';
import { ButtonLoader } from '../components/Feedback';
import { usePersistentState } from '../hooks/usePersistentState';
import { generateSlug } from '../utils/slugify';
import { cacheService } from '../services/cacheService';
import { useNotesCache } from '../context/NotesContext';
import { inspectPdfForUpload } from '../services/pdfUploadAnalyzer';

const POPULAR_SUBJECTS = [
    'Computer Science',
    'Mathematics',
    'Physics',
    'Chemistry',
    'Biology',
    'Engineering',
    'Economics'
];

const Upload = () => {
    const { currentUser, userProfile } = useAuth();
    const config = useConfig();
    const notesCache = useNotesCache();
    const { creditsPerUpload, autoVerifyNotes, maxUploadMB } = config;
    const navigate = useNavigate();
    const [loading, setLoading] = useState(false);
    const [success, setSuccess] = useState(false);
    const [error, setError] = useState('');
    const [uploadProgress, setUploadProgress] = useState(0);
    const [uploadStatusText, setUploadStatusText] = useState('');
    
    // In-memory File state (File objects cannot be serialized to JSON in localStorage)
    const [file, setFile] = useState(null);

    // Text form state is persisted
    const [draft, setDraft, clearDraft] = usePersistentState('draft_upload_note', { 
        title: '', subject: '', description: '' 
    });

    // Clean up any legacy corrupted file objects from localStorage
    useEffect(() => {
        try {
            const saved = localStorage.getItem('draft_upload_note');
            if (saved) {
                const parsed = JSON.parse(saved);
                if (parsed && 'file' in parsed) {
                    delete parsed.file;
                    localStorage.setItem('draft_upload_note', JSON.stringify(parsed));
                }
            }
        } catch (e) {
            // ignore
        }
    }, []);

    const form = {
        title: draft?.title || '',
        subject: draft?.subject || '',
        description: draft?.description || '',
        file
    };


    // Prevent accidental refresh only if a file is selected or upload is in progress
    useEffect(() => {
        const handleBeforeUnload = (e) => {
            const hasFile = !!file;
            const isUploading = loading && !success;
            
            if ((hasFile || isUploading) && !success) {
                e.preventDefault();
                e.returnValue = '';
            }
        };
        window.addEventListener('beforeunload', handleBeforeUnload);
        return () => window.removeEventListener('beforeunload', handleBeforeUnload);
    }, [file, loading, success]);

    const [publishedNote, setPublishedNote] = useState(null);
    const [pdfAnalysis, setPdfAnalysis] = useState(null);
    const [analyzingPdf, setAnalyzingPdf] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    const fileInputRef = useRef(null);

    const formatFileSize = (bytes) => {
        if (!bytes) return '0 Bytes';
        const kb = bytes / 1024;
        if (kb < 1000) return `${Math.round(kb)} KB`;
        return `${(kb / 1024).toFixed(2)} MB`;
    };

    const handlePublish = async () => {
        const titleTrimmed = (form.title || '').trim();
        const descTrimmed = (form.description || '').trim();

        if (!file || !titleTrimmed || !form.subject) {
            setError('Please fill in all required fields and select a PDF file.');
            return;
        }

        // Spam Prevention checks
        if (titleTrimmed.length < 5) {
            setError('Title must be at least 5 characters long.');
            return;
        }
        if (descTrimmed.length < 15) {
            setError('Description must be at least 15 characters long.');
            return;
        }

        setLoading(true);
        setError('');
        setUploadProgress(10);
        setUploadStatusText('Verifying note details...');

        // Duplicate Title Block
        try {
            const q = query(collection(db, 'notes'), where('uploadedBy', '==', currentUser.uid), where('title', '==', titleTrimmed));
            const snap = await getDocs(q);
            if (!snap.empty) {
                setError('You have already uploaded a file with this exact title. Duplicate files are not allowed.');
                setLoading(false);
                return;
            }
        } catch (err) { 
            console.warn("Duplicate check error:", err);
        }

        // Direct publishing without confirmation popup
        try {
            setUploadProgress(15);
            setUploadStatusText('Extracting PDF headings & clarity metadata...');

            const analysis = pdfAnalysis || await inspectPdfForUpload(file);

            // Generate unique slug
            let baseSlug = generateSlug(titleTrimmed);
            let finalSlug = baseSlug;
            let slugExists = true;
            let counter = 1;
            while (slugExists) {
                const slugQuery = query(collection(db, 'notes'), where('slug', '==', finalSlug), limit(1));
                const slugSnap = await getDocs(slugQuery);
                if (slugSnap.empty) {
                    slugExists = false;
                } else {
                    finalSlug = `${baseSlug}-${counter}`;
                    counter++;
                }
            }

            setUploadProgress(20);
            setUploadStatusText('Uploading PDF document (0%)...');

            const { url, publicId, pages } = await uploadToCloudinary(file, (percent) => {
                const scaled = 20 + Math.round((percent * 65) / 100); // 20% to 85%
                setUploadProgress(scaled);
                setUploadStatusText(`Uploading PDF document (${percent}%)...`);
            });

            setUploadProgress(87);
            setUploadStatusText('Saving note details...');
            const reward = creditsPerUpload || 5;

            await addDoc(collection(db, 'notes'), {
                title: titleTrimmed, 
                subject: form.subject.trim().toLowerCase(),
                slug: finalSlug,
                description: descTrimmed,
                fileURL: url, 
                publicId,
                pages: analysis?.detectedPages || pages || 1,
                fileSizeBytes: file.size || 0,
                clarityMode: analysis?.clarityMode || 'unknown',
                clarityLabel: analysis?.clarityLabel || 'PDF Document',
                headings: analysis?.headings || [],
                keywords: analysis?.keywords || [],
                searchIndexText: analysis?.searchIndexText || '',
                uploadedBy: currentUser.uid,
                userName: currentUser.displayName,
                userPhoto: currentUser.photoURL || userProfile?.photoURL || '',
                downloadCount: 0,
                viewCount: 0,
                verified: !!autoVerifyNotes,
                rewardCredits: reward,
                createdAt: serverTimestamp()
            });

            setUploadProgress(94);
            setUploadStatusText('Crediting download tokens to your wallet...');

            const currentUploads = userProfile?.uploadCount || 0;
            const newCount = currentUploads + 1;
            const notifs = [{
                id: 'cr_' + Date.now().toString() + Math.random().toString(36).substr(2, 5),
                type: 'credit',
                title: 'Deposit Confirmed',
                message: `Network Contribution: We've credited ${reward} downloads to your account for your contribution.`,
                time: new Date().toISOString(),
                read: false
            }];

            if (newCount === 4) notifs.push({ id: 'aw_' + Date.now().toString() + 'm', type: 'award', title: 'Milestone Reach', message: 'Stewardship Status: You are 1 upload away from being recognized as a Bronze Contributor.', time: new Date().toISOString(), read: false });
            else if (newCount === 9) notifs.push({ id: 'aw_' + Date.now().toString() + 'm', type: 'award', title: 'Milestone Reach', message: 'Stewardship Status: You are 1 upload away from being recognized as a Silver Contributor.', time: new Date().toISOString(), read: false });
            else if (newCount === 24) notifs.push({ id: 'aw_' + Date.now().toString() + 'm', type: 'award', title: 'Milestone Reach', message: 'Stewardship Status: You are 1 upload away from being recognized as a Gold Contributor.', time: new Date().toISOString(), read: false });
            else if (newCount === 49) notifs.push({ id: 'aw_' + Date.now().toString() + 'm', type: 'award', title: 'Milestone Reach', message: 'Stewardship Status: You are 1 upload away from being recognized as a Legend. Infinite access unlocked.', time: new Date().toISOString(), read: false });

            await updateDoc(doc(db, 'users', currentUser.uid), {
                uploadCount: increment(1),
                credits: increment(reward),
                notifications: arrayUnion(...notifs)
            });

            setUploadProgress(100);
            setUploadStatusText('Note published successfully!');

            // Invalidate stale caches so Home, Search, Profile and Activity refresh instantly
            cacheService.invalidatePrefix('notes:');
            cacheService.invalidatePrefix('search:');
            cacheService.invalidatePrefix('leaderboard:');
            if (currentUser?.uid) {
                cacheService.invalidate(`activity:${currentUser.uid}`);
                cacheService.invalidate(`profile:${currentUser.uid}`);
            }
            if (notesCache?.invalidateAll) {
                notesCache.invalidateAll();
            }

            await new Promise(r => setTimeout(r, 450));

            setPublishedNote({
                title: titleTrimmed,
                subject: form.subject.trim(),
                credits: reward,
                slug: finalSlug,
                pages: analysis?.detectedPages || pages || 1
            });
            clearDraft();
            setFile(null);
            setPdfAnalysis(null);
            if (fileInputRef.current) fileInputRef.current.value = '';
            setSuccess(true);
        } catch (err) {
            console.error("Upload failed:", err);
            setError(err?.message || 'Upload failed. Please check your network connection and file size.');
        } finally { 
            setLoading(false); 
        }
    };

    const handleChange = (e) => {
        const { name, value, files } = e.target;
        if (name === 'file') {
            const limitMB = maxUploadMB || 5;
            const f = files && files[0];
            if (!f) return;
            if (f.type !== 'application/pdf') { 
                setError('Only PDF files allowed.'); 
                if (fileInputRef.current) fileInputRef.current.value = '';
                return; 
            }
            if (f.size > limitMB * 1024 * 1024) { 
                setError(`Max file size is ${limitMB}MB.`); 
                if (fileInputRef.current) fileInputRef.current.value = '';
                return; 
            }
            setError('');
            setFile(f);
            setPdfAnalysis(null);
            setAnalyzingPdf(true);
            inspectPdfForUpload(f)
                .then((res) => {
                    setPdfAnalysis(res);
                })
                .catch(() => {})
                .finally(() => {
                    setAnalyzingPdf(false);
                });
        } else {
            setDraft(p => ({ ...p, [name]: value }));
        }
    };

    const onDragOver = (e) => {
        e.preventDefault();
        setIsDragging(true);
    };

    const onDragLeave = () => {
        setIsDragging(false);
    };

    const onDrop = (e) => {
        e.preventDefault();
        setIsDragging(false);
        const files = e.dataTransfer.files;
        if (files && files.length) {
            handleChange({ target: { name: 'file', files } });
        }
    };

    const titleLength = (form.title || '').trim().length;
    const descLength = (form.description || '').trim().length;

    return (
        <div className="upload-page-root">
            <SEO 
                title="Upload Notes – Share & Earn Credits" 
                description="Share your academic notes on Noteground and earn free download credits. Upload PDF study materials and help fellow students while unlocking unlimited access for yourself." 
            />

            <style>{`
                .upload-page-root {
                    width: 100%;
                    max-width: 100%;
                    min-height: 100%;
                    background: var(--bg-gradient, var(--bg-main, #f0f3f8));
                    display: flex;
                    flex-direction: column;
                    margin: 0;
                    padding: 0;
                    font-family: var(--font-main, 'Outfit', -apple-system, BlinkMacSystemFont, sans-serif);
                    box-sizing: border-box;
                    color: #1e293b;
                    position: relative;
                }

                /* ── Full-Width Edge-to-Edge 3D Header ── */
                .upload-full-header {
                    width: 100%;
                    max-width: 100%;
                    background: rgba(240, 243, 248, 0.95);
                    backdrop-filter: blur(16px);
                    -webkit-backdrop-filter: blur(16px);
                    border-bottom: 1px solid rgba(255, 255, 255, 0.9);
                    box-shadow: 0 3px 12px rgba(163, 177, 198, 0.15);
                    padding: 0.75rem 2rem;
                    flex-shrink: 0;
                    position: sticky;
                    top: 0;
                    z-index: 100;
                    box-sizing: border-box;
                }

                .upload-header-row {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    width: 100%;
                    max-width: 100%;
                    gap: 0.75rem;
                }

                .upload-header-left {
                    display: flex;
                    align-items: center;
                    gap: 0.75rem;
                    min-width: 0;
                    flex: 1;
                    overflow: hidden;
                }

                .upload-back-btn {
                    background: transparent;
                    border: none;
                    padding: 4px 2px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    color: #1e293b;
                    transition: transform 0.15s ease, color 0.15s ease;
                    flex-shrink: 0;
                }

                .upload-back-btn:hover {
                    color: var(--primary-accent, #6366f1);
                    transform: translateX(-2px);
                }

                .upload-title-group {
                    display: flex;
                    align-items: center;
                    gap: 0.6rem;
                    min-width: 0;
                    flex-wrap: nowrap;
                    overflow: hidden;
                }

                .upload-main-heading {
                    font-size: 1.08rem;
                    font-weight: 600;
                    letter-spacing: -0.01em;
                    color: #0f172a;
                    margin: 0;
                    line-height: 1.2;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    min-width: 0;
                }

                .upload-reward-chip {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.35rem;
                    padding: 3px 9px;
                    border-radius: 50px;
                    font-size: 0.72rem;
                    font-weight: 550;
                    background: #dcfce7;
                    color: #15803d;
                    border: 1px solid rgba(21, 128, 61, 0.18);
                    box-shadow: 2px 2px 5px rgba(163, 177, 198, 0.2), -1px -1px 3px #ffffff;
                    white-space: nowrap;
                    flex-shrink: 0;
                }

                .upload-autosave-badge {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.35rem;
                    font-size: 0.7rem;
                    color: #64748b;
                    font-weight: 450;
                    padding: 2px 7px;
                    border-radius: 6px;
                    background: rgba(255, 255, 255, 0.85);
                    border: 1px solid rgba(163, 177, 198, 0.25);
                    white-space: nowrap;
                    flex-shrink: 0;
                }

                .upload-pulse-dot {
                    width: 5px;
                    height: 5px;
                    border-radius: 50%;
                    background: #10b981;
                    flex-shrink: 0;
                }

                /* Header Actions */
                .upload-header-actions {
                    display: flex;
                    align-items: center;
                    gap: 0.65rem;
                    flex-shrink: 0;
                }

                .upload-header-btn-cancel {
                    padding: 0.45rem 1.15rem;
                    border-radius: 50px;
                    background: linear-gradient(135deg, #ffffff 0%, #edf2f7 100%);
                    border: 1px solid rgba(255, 255, 255, 0.85);
                    color: #475569;
                    font-size: 0.82rem;
                    font-weight: 500;
                    cursor: pointer;
                    box-shadow: 2px 2px 6px rgba(163, 177, 198, 0.3), -2px -2px 6px #ffffff;
                    transition: all 0.15s ease;
                }

                .upload-header-btn-cancel:hover {
                    color: #0f172a;
                    transform: translateY(-1px);
                    box-shadow: 3px 3px 8px rgba(163, 177, 198, 0.4), -3px -3px 8px #ffffff;
                }

                .upload-header-btn-publish {
                    padding: 0.48rem 1.35rem;
                    border-radius: 50px;
                    background: linear-gradient(135deg, #6366f1 0%, #4f46e5 100%);
                    color: #ffffff;
                    font-size: 0.82rem;
                    font-weight: 500;
                    display: inline-flex;
                    align-items: center;
                    gap: 0.45rem;
                    border: none;
                    cursor: pointer;
                    box-shadow: 0 4px 12px rgba(99, 102, 241, 0.35), inset 0 1px 1px rgba(255, 255, 255, 0.3);
                    transition: all 0.15s ease;
                    white-space: nowrap;
                }

                .upload-header-btn-publish:hover:not(:disabled) {
                    transform: translateY(-1px);
                    box-shadow: 0 6px 16px rgba(99, 102, 241, 0.45);
                }

                .upload-header-btn-publish:disabled {
                    opacity: 0.65;
                    cursor: not-allowed;
                }

                /* ── Main Container (Managed Above/Below Space) ── */
                .upload-main-area {
                    width: 100%;
                    max-width: 1240px;
                    margin: 0 auto;
                    padding: 1.5rem 2rem 2.5rem;
                    box-sizing: border-box;
                    min-width: 0;
                }

                .upload-3d-grid {
                    display: grid;
                    grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
                    gap: 1.5rem;
                    align-items: start;
                    width: 100%;
                    min-width: 0;
                }

                /* ── 3D Neumorphic Card ── */
                .upload-3d-card {
                    background: linear-gradient(135deg, #ffffff 0%, #f4f6fa 100%);
                    border-radius: 18px;
                    padding: 1.4rem 1.6rem;
                    border-top: 1px solid rgba(255, 255, 255, 0.95);
                    border-left: 1px solid rgba(255, 255, 255, 0.85);
                    border-right: 1px solid rgba(255, 255, 255, 0.85);
                    border-bottom: 1px solid rgba(163, 177, 198, 0.28);
                    box-shadow: 6px 6px 18px rgba(163, 177, 198, 0.28), -6px -6px 18px #ffffff, inset 0 1px 1px rgba(255, 255, 255, 0.9);
                    display: flex;
                    flex-direction: column;
                    gap: 1.15rem;
                    box-sizing: border-box;
                    width: 100%;
                    max-width: 100%;
                    min-width: 0;
                    overflow: hidden;
                }

                .upload-card-header {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    border-bottom: 1px solid rgba(163, 177, 198, 0.2);
                    padding-bottom: 0.75rem;
                    width: 100%;
                }

                .upload-card-title {
                    font-size: 1.05rem;
                    font-weight: 600;
                    color: #0f172a;
                    margin: 0;
                    letter-spacing: -0.01em;
                }

                .upload-card-badge {
                    width: 30px;
                    height: 30px;
                    border-radius: 8px;
                    background: rgba(99, 102, 241, 0.08);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    color: var(--primary-accent, #6366f1);
                    flex-shrink: 0;
                    box-shadow: inset 1px 1px 2px rgba(255, 255, 255, 0.9);
                }

                /* Form Controls */
                .upload-input-group {
                    display: flex;
                    flex-direction: column;
                    gap: 0.35rem;
                    width: 100%;
                    min-width: 0;
                }

                .upload-input-header {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    width: 100%;
                }

                .upload-field-label {
                    display: flex;
                    align-items: center;
                    gap: 0.45rem;
                    font-size: 0.8rem;
                    font-weight: 500;
                    color: #334155;
                }

                .upload-char-counter {
                    font-size: 0.7rem;
                    font-weight: 400;
                    color: #94a3b8;
                }

                .upload-char-counter.valid {
                    color: #10b981;
                }

                .upload-char-counter.warn {
                    color: #f59e0b;
                }

                .upload-3d-input, .upload-3d-textarea {
                    width: 100%;
                    max-width: 100%;
                    padding: 0.65rem 0.95rem;
                    border-radius: 11px;
                    font-size: 0.84rem;
                    font-weight: 400;
                    color: #0f172a;
                    background: #f8fafc;
                    border: 1px solid rgba(163, 177, 198, 0.35);
                    box-shadow: inset 2px 2px 5px rgba(163, 177, 198, 0.25), inset -2px -2px 5px #ffffff;
                    outline: none;
                    transition: all 0.2s ease;
                    font-family: inherit;
                    box-sizing: border-box;
                }

                .upload-3d-input:focus, .upload-3d-textarea:focus {
                    background: #ffffff;
                    border-color: var(--primary-accent, #6366f1);
                    box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.15), inset 1px 1px 3px rgba(163, 177, 198, 0.15);
                }

                .upload-3d-textarea {
                    min-height: 105px;
                    resize: vertical;
                    line-height: 1.5;
                }

                /* 3D Topic Chips */
                .upload-subject-chips {
                    display: flex;
                    flex-wrap: wrap;
                    align-items: center;
                    gap: 0.35rem;
                    margin-top: 0.2rem;
                    width: 100%;
                    max-width: 100%;
                    box-sizing: border-box;
                }

                .upload-subj-chip {
                    background: linear-gradient(135deg, #ffffff 0%, #f1f5f9 100%);
                    border: 1px solid rgba(255, 255, 255, 0.8);
                    box-shadow: 2px 2px 5px rgba(163, 177, 198, 0.22), -2px -2px 5px #ffffff;
                    border-radius: 50px;
                    padding: 3px 10px;
                    font-size: 0.71rem;
                    font-weight: 450;
                    color: #475569;
                    cursor: pointer;
                    transition: all 0.15s ease;
                }

                .upload-subj-chip:hover {
                    border-color: var(--primary-accent, #6366f1);
                    color: var(--primary-accent, #6366f1);
                    transform: translateY(-1px);
                    box-shadow: 3px 3px 7px rgba(163, 177, 198, 0.3), -2px -2px 5px #ffffff;
                }

                .upload-subj-chip.active {
                    background: var(--primary-accent, #6366f1);
                    color: #ffffff;
                    border-color: var(--primary-accent, #6366f1);
                    box-shadow: 0 2px 8px rgba(99, 102, 241, 0.35);
                }

                /* 3D PDF Dropzone */
                .upload-3d-dropzone {
                    min-height: 135px;
                    display: flex;
                    flex-direction: column;
                    justify-content: center;
                    align-items: center;
                    border-radius: 14px;
                    border: 2px dashed rgba(163, 177, 198, 0.55);
                    background: linear-gradient(135deg, #f8fafc 0%, #eef2f8 100%);
                    box-shadow: inset 2px 2px 6px rgba(163, 177, 198, 0.24), inset -2px -2px 6px #ffffff;
                    padding: 1.15rem 1rem;
                    text-align: center;
                    cursor: pointer;
                    transition: all 0.2s ease;
                    box-sizing: border-box;
                    width: 100%;
                    max-width: 100%;
                    min-width: 0;
                    overflow: hidden;
                }

                .upload-3d-dropzone.dragging {
                    border-color: var(--primary-accent, #6366f1);
                    background: rgba(99, 102, 241, 0.05);
                    box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.15);
                }

                .upload-3d-dropzone.has-file {
                    padding: 0.85rem;
                    border-style: solid;
                    border-color: rgba(16, 185, 129, 0.35);
                    background: linear-gradient(135deg, #f0fdf4 0%, #f8fafc 100%);
                    cursor: pointer;
                }

                .upload-choose-file-btn {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.4rem;
                    background: linear-gradient(135deg, #1e293b 0%, #090d16 100%);
                    color: #ffffff;
                    padding: 0.48rem 1.2rem;
                    border-radius: 50px;
                    font-size: 0.78rem;
                    font-weight: 500;
                    border: none;
                    cursor: pointer;
                    box-shadow: 0 4px 12px rgba(15, 23, 42, 0.28), inset 0 1px 1px rgba(255, 255, 255, 0.25);
                    transition: all 0.2s ease;
                }

                .upload-choose-file-btn:hover {
                    transform: translateY(-1px);
                    box-shadow: 0 6px 16px rgba(15, 23, 42, 0.38);
                }

                /* 3D Selected File Preview Card (Responsive Layout) */
                .upload-selected-file-card {
                    display: flex;
                    flex-direction: column;
                    gap: 0.65rem;
                    background: #ffffff;
                    padding: 0.85rem 1rem;
                    border-radius: 12px;
                    border: 1px solid rgba(16, 185, 129, 0.35);
                    box-shadow: 3px 3px 10px rgba(16, 185, 129, 0.12), -2px -2px 6px #ffffff;
                    width: 100%;
                    max-width: 100%;
                    min-width: 0;
                    text-align: left;
                    box-sizing: border-box;
                    overflow: hidden;
                }

                .upload-file-card-main {
                    display: flex;
                    align-items: center;
                    gap: 0.75rem;
                    width: 100%;
                    min-width: 0;
                }

                .upload-pdf-icon-badge {
                    width: 38px;
                    height: 38px;
                    border-radius: 9px;
                    background: #fef2f2;
                    color: #dc2626;
                    border: 1px solid rgba(220, 38, 38, 0.2);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    flex-shrink: 0;
                    box-shadow: 0 2px 6px rgba(220, 38, 38, 0.12);
                }

                .upload-file-details {
                    flex: 1;
                    min-width: 0;
                    overflow: hidden;
                }

                .upload-file-name {
                    font-weight: 550;
                    color: #0f172a;
                    font-size: 0.82rem;
                    margin: 0 0 0.2rem;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    white-space: nowrap;
                    width: 100%;
                    max-width: 100%;
                    min-width: 0;
                    display: block;
                }

                .upload-file-meta {
                    color: #10b981;
                    font-size: 0.71rem;
                    font-weight: 500;
                    margin: 0;
                    display: flex;
                    align-items: center;
                    gap: 0.3rem;
                    white-space: nowrap;
                    overflow: hidden;
                    min-width: 0;
                    max-width: 100%;
                }

                .upload-file-meta span {
                    overflow: hidden;
                    text-overflow: ellipsis;
                    white-space: nowrap;
                    min-width: 0;
                }

                .upload-file-card-footer {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    border-top: 1px dashed rgba(163, 177, 198, 0.3);
                    padding-top: 0.5rem;
                    margin-top: 0.1rem;
                    width: 100%;
                    min-width: 0;
                    gap: 0.5rem;
                }

                .upload-file-replace-hint {
                    font-size: 0.69rem;
                    color: #64748b;
                    font-weight: 450;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    min-width: 0;
                }

                .upload-change-file-btn {
                    padding: 0.3rem 0.75rem;
                    border-radius: 50px;
                    background: linear-gradient(135deg, #ffffff 0%, #f1f5f9 100%);
                    border: 1px solid rgba(163, 177, 198, 0.4);
                    color: #334155;
                    font-size: 0.72rem;
                    font-weight: 500;
                    cursor: pointer;
                    box-shadow: 1px 1px 3px rgba(163, 177, 198, 0.2), -1px -1px 3px #ffffff;
                    transition: all 0.15s ease;
                    flex-shrink: 0;
                    display: inline-flex;
                    align-items: center;
                    gap: 0.3rem;
                }

                .upload-change-file-btn:hover {
                    color: var(--primary-accent, #6366f1);
                    border-color: var(--primary-accent, #6366f1);
                    transform: translateY(-1px);
                }

                .upload-remove-file-btn {
                    width: 30px;
                    height: 30px;
                    border-radius: 50%;
                    color: #ef4444;
                    border: none;
                    background: #fee2e2;
                    cursor: pointer;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    transition: all 0.15s ease;
                    flex-shrink: 0;
                }

                .upload-remove-file-btn:hover {
                    background: #fecaca;
                    transform: scale(1.05);
                }

                /* 3D Guidelines Box */
                .upload-req-box {
                    background: rgba(255, 255, 255, 0.7);
                    border: 1px solid rgba(163, 177, 198, 0.22);
                    border-radius: 12px;
                    padding: 0.85rem 1rem;
                    box-shadow: inset 1px 1px 3px rgba(255, 255, 255, 0.9);
                    width: 100%;
                    min-width: 0;
                    box-sizing: border-box;
                }

                .upload-req-title {
                    display: flex;
                    align-items: center;
                    gap: 0.45rem;
                    font-size: 0.76rem;
                    font-weight: 550;
                    color: #1e293b;
                    margin-bottom: 0.5rem;
                }

                .upload-req-list {
                    list-style: none;
                    padding: 0;
                    margin: 0;
                    display: grid;
                    grid-template-columns: 1fr 1fr;
                    gap: 0.4rem 0.85rem;
                    width: 100%;
                    min-width: 0;
                }

                .upload-req-item {
                    display: flex;
                    align-items: center;
                    gap: 0.45rem;
                    font-size: 0.72rem;
                    font-weight: 400;
                    color: #64748b;
                    white-space: normal;
                    word-break: break-word;
                    min-width: 0;
                }

                /* 3D Action Buttons in Right Card */
                .upload-card-actions {
                    display: flex;
                    align-items: center;
                    justify-content: flex-end;
                    gap: 0.65rem;
                    padding-top: 0.25rem;
                    width: 100%;
                    min-width: 0;
                }

                .upload-btn-cancel {
                    padding: 0.52rem 1.25rem;
                    border-radius: 50px;
                    background: linear-gradient(135deg, #ffffff 0%, #edf2f7 100%);
                    border: 1px solid rgba(255, 255, 255, 0.85);
                    color: #475569;
                    font-weight: 500;
                    font-size: 0.82rem;
                    cursor: pointer;
                    box-shadow: 2px 2px 6px rgba(163, 177, 198, 0.3), -2px -2px 6px #ffffff;
                    transition: all 0.15s ease;
                }

                .upload-btn-cancel:hover {
                    color: #0f172a;
                    transform: translateY(-1px);
                    box-shadow: 3px 3px 8px rgba(163, 177, 198, 0.4), -3px -3px 8px #ffffff;
                }

                .upload-btn-publish {
                    padding: 0.55rem 1.45rem;
                    border-radius: 50px;
                    background: linear-gradient(135deg, #6366f1 0%, #4f46e5 100%);
                    color: #ffffff;
                    font-size: 0.82rem;
                    font-weight: 500;
                    display: inline-flex;
                    align-items: center;
                    gap: 0.45rem;
                    border: none;
                    cursor: pointer;
                    box-shadow: 0 4px 14px rgba(99, 102, 241, 0.38), inset 0 1px 1px rgba(255, 255, 255, 0.3);
                    transition: all 0.15s ease;
                    white-space: nowrap;
                }

                .upload-btn-publish:hover:not(:disabled) {
                    transform: translateY(-1px);
                    box-shadow: 0 6px 18px rgba(99, 102, 241, 0.48);
                }

                .upload-btn-publish:disabled {
                    opacity: 0.65;
                    cursor: not-allowed;
                }

                /* ── High-Precision Mobile & Tablet Responsive Breakpoints ── */
                @media (max-width: 860px) {
                    .upload-page-root {
                        min-height: 100%;
                        height: auto;
                        padding-bottom: 3.5rem;
                    }
                    .upload-full-header {
                        padding: 0.65rem 1.25rem;
                    }
                    .upload-main-area {
                        padding: 1.15rem 1rem 3.5rem;
                        max-width: 100%;
                        width: 100%;
                        box-sizing: border-box;
                    }
                    .upload-3d-grid {
                        grid-template-columns: minmax(0, 1fr);
                        gap: 1.25rem;
                        width: 100%;
                        max-width: 100%;
                    }
                    .upload-req-list {
                        grid-template-columns: 1fr;
                        gap: 0.4rem;
                    }
                }

                @media (max-width: 640px) {
                    .upload-full-header {
                        padding: 0.6rem 0.85rem;
                    }
                    .upload-header-row {
                        gap: 0.45rem;
                    }
                    .upload-header-left {
                        gap: 0.4rem;
                    }
                    .upload-title-group {
                        gap: 0.35rem;
                    }
                    .upload-main-heading {
                        font-size: 0.95rem;
                    }
                    .upload-reward-chip {
                        padding: 2px 7px;
                        font-size: 0.65rem;
                    }
                    .upload-autosave-badge {
                        display: none;
                    }
                    .upload-header-btn-cancel {
                        display: none;
                    }
                    .upload-header-btn-publish {
                        padding: 0.42rem 0.85rem;
                        font-size: 0.76rem;
                        gap: 0.35rem;
                    }
                    .upload-main-area {
                        padding: 0.85rem 0.75rem 3.5rem;
                        width: 100%;
                        box-sizing: border-box;
                    }
                    .upload-3d-card {
                        padding: 1.15rem 0.9rem;
                        border-radius: 16px;
                        gap: 1rem;
                        width: 100%;
                        max-width: 100%;
                        box-sizing: border-box;
                    }
                    .upload-card-title {
                        font-size: 0.98rem;
                    }
                    /* iOS input zoom prevention */
                    .upload-3d-input, .upload-3d-textarea {
                        font-size: 16px;
                        padding: 0.6rem 0.85rem;
                    }
                    /* Smooth touch subject pills */
                    .upload-subject-chips {
                        display: flex;
                        flex-wrap: nowrap;
                        overflow-x: auto;
                        -webkit-overflow-scrolling: touch;
                        scrollbar-width: none;
                        padding: 2px 0 4px;
                        gap: 0.35rem;
                        width: 100%;
                    }
                    .upload-subject-chips::-webkit-scrollbar {
                        display: none;
                    }
                    .upload-subj-chip {
                        flex-shrink: 0;
                    }
                    .upload-3d-dropzone {
                        min-height: 115px;
                        padding: 0.85rem 0.65rem;
                    }
                    .upload-3d-dropzone.has-file {
                        padding: 0.6rem;
                        min-height: unset;
                    }
                    .upload-selected-file-card {
                        padding: 0.75rem 0.8rem;
                        gap: 0.55rem;
                    }
                    .upload-file-card-main {
                        gap: 0.6rem;
                    }
                    .upload-file-name {
                        font-size: 0.8rem;
                    }
                    .upload-file-meta {
                        font-size: 0.69rem;
                    }
                    .upload-file-card-footer {
                        padding-top: 0.45rem;
                    }
                    .upload-file-replace-hint {
                        font-size: 0.67rem;
                    }
                    /* Full-width touch-friendly actions in right card */
                    .upload-card-actions {
                        width: 100%;
                        gap: 0.6rem;
                    }
                    .upload-btn-cancel {
                        flex: 1;
                        min-height: 44px;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        text-align: center;
                        padding: 0.6rem;
                        box-sizing: border-box;
                    }
                    .upload-btn-publish {
                        flex: 2;
                        min-height: 44px;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        text-align: center;
                        padding: 0.6rem;
                        box-sizing: border-box;
                    }
                }

                @media (max-width: 420px) {
                    .upload-reward-chip {
                        display: none;
                    }
                }

                @media (max-width: 380px) {
                    .upload-main-heading {
                        font-size: 0.88rem;
                    }
                    .upload-header-btn-publish {
                        padding: 0.38rem 0.7rem;
                        font-size: 0.74rem;
                    }
                    .upload-header-publish-text {
                        display: none;
                    }
                }
            `}</style>

            {/* ── Full-Width Edge-to-Edge 3D Header (Fully Responsive) ── */}
            <header className="upload-full-header">
                <div className="upload-header-row">
                    <div className="upload-header-left">
                        <button 
                            onClick={() => navigate(-1)} 
                            className="upload-back-btn"
                            aria-label="Go back"
                        >
                            <ChevronLeft size={22} strokeWidth={2} />
                        </button>
                        <div className="upload-title-group">
                            <h1 className="upload-main-heading">Contribute Knowledge</h1>
                            <span className="upload-reward-chip">
                                <Sparkles size={10} strokeWidth={2.2} />
                                +{creditsPerUpload || 5} Downloads
                            </span>
                            <span className="upload-autosave-badge" title="Draft auto-saved">
                                <span className="upload-pulse-dot" />
                                <span className="upload-autosave-text">Auto-saved</span>
                            </span>
                        </div>
                    </div>

                    {/* Top 3D Action Buttons (Responsive) */}
                    <div className="upload-header-actions">
                        <button 
                            type="button" 
                            onClick={() => navigate(-1)} 
                            className="upload-header-btn-cancel"
                        >
                            {success ? 'Done' : 'Cancel'}
                        </button>
                        <button 
                            type="button" 
                            onClick={handlePublish}
                            disabled={loading || success}
                            className="upload-header-btn-publish"
                        >
                            {loading ? <ButtonLoader /> : success ? (
                                <>
                                    <CheckCircle2 size={13} strokeWidth={2} />
                                    <span className="upload-header-publish-text">Published</span>
                                </>
                            ) : (
                                <>
                                    <Send size={13} strokeWidth={2} /> 
                                    <span className="upload-header-publish-text">Publish Notes</span>
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </header>

            {/* ── Main Container (Managed Above/Below Space & Responsive) ── */}
            <main className="upload-main-area">
                {/* ── Form States ── */}
                {success && publishedNote ? (
                    <motion.div 
                        key="ok" 
                        initial={{ opacity: 0, y: 12 }} 
                        animate={{ opacity: 1, y: 0 }} 
                        exit={{ opacity: 0 }}
                        style={{ width: '100%', maxWidth: '580px', margin: '1.5rem auto' }}
                    >
                        <div className="upload-3d-card" style={{ textAlign: 'center', padding: '2.4rem 1.8rem', alignItems: 'center', gap: '1.25rem' }}>
                            <motion.div 
                                initial={{ scale: 0, rotate: -20 }}
                                animate={{ scale: 1, rotate: 0 }}
                                transition={{ type: 'spring', damping: 12, stiffness: 200 }}
                                style={{
                                    width: '76px', height: '76px', borderRadius: '22px',
                                    background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    boxShadow: '0 12px 28px rgba(16, 185, 129, 0.35)',
                                    color: 'white'
                                }}
                            >
                                <CheckCircle2 size={40} strokeWidth={2.2} />
                            </motion.div>

                            <div>
                                <span style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.4rem',
                                    padding: '4px 12px',
                                    borderRadius: '50px',
                                    fontSize: '0.78rem',
                                    fontWeight: '600',
                                    background: '#dcfce7',
                                    color: '#15803d',
                                    border: '1px solid rgba(21, 128, 61, 0.2)',
                                    marginBottom: '0.75rem',
                                    boxShadow: '2px 2px 6px rgba(163, 177, 198, 0.2), -1px -1px 3px #ffffff'
                                }}>
                                    <Sparkles size={13} strokeWidth={2.2} />
                                    +{publishedNote.credits} Download Credits Added
                                </span>
                                <h2 style={{ fontSize: 'clamp(1.25rem, 3.5vw, 1.55rem)', fontWeight: '600', color: '#0f172a', margin: '0 0 0.4rem' }}>
                                    Note Published Successfully!
                                </h2>
                                <p style={{ color: '#64748b', fontSize: '0.85rem', fontWeight: '400', maxWidth: '420px', margin: '0 auto', lineHeight: 1.5 }}>
                                    Your study material is now live. We've credited <strong style={{ color: '#10b981' }}>+{publishedNote.credits} download credits</strong> to your account balance.
                                </p>
                            </div>

                            <div style={{
                                background: '#f8fafc',
                                border: '1px solid rgba(163, 177, 198, 0.3)',
                                borderRadius: '14px',
                                padding: '0.9rem 1.25rem',
                                width: '100%',
                                maxWidth: '440px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                boxShadow: 'inset 1px 1px 3px rgba(163, 177, 198, 0.15)',
                                boxSizing: 'border-box'
                            }}>
                                <div style={{ textAlign: 'left', minWidth: 0, flex: 1, paddingRight: '0.75rem' }}>
                                    <div style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: '500' }}>Note Title</div>
                                    <div style={{ fontSize: '0.84rem', fontWeight: '600', color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {publishedNote.title}
                                    </div>
                                    <div style={{ fontSize: '0.72rem', color: '#6366f1', fontWeight: '500', marginTop: '2px', textTransform: 'capitalize' }}>
                                        {publishedNote.subject}
                                    </div>
                                </div>
                                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                                    <div style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: '500' }}>Pages</div>
                                    <div style={{ fontSize: '0.84rem', fontWeight: '600', color: '#0f172a' }}>
                                        {publishedNote.pages} {publishedNote.pages === 1 ? 'page' : 'pages'}
                                    </div>
                                </div>
                            </div>

                            <div style={{ display: 'flex', gap: '0.75rem', width: '100%', maxWidth: '440px', flexWrap: 'wrap', justifyContent: 'center', marginTop: '0.4rem' }}>
                                <button
                                    type="button"
                                    onClick={() => navigate('/profile')}
                                    style={{
                                        flex: '1 1 140px',
                                        padding: '0.65rem 1.25rem',
                                        borderRadius: '50px',
                                        background: 'linear-gradient(135deg, #ffffff 0%, #edf2f7 100%)',
                                        border: '1px solid rgba(163, 177, 198, 0.35)',
                                        color: '#334155',
                                        fontSize: '0.82rem',
                                        fontWeight: '550',
                                        cursor: 'pointer',
                                        boxShadow: '2px 2px 6px rgba(163, 177, 198, 0.25), -2px -2px 6px #ffffff',
                                        transition: 'all 0.15s ease'
                                    }}
                                >
                                    View in Profile
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSuccess(false);
                                        setPublishedNote(null);
                                        setUploadProgress(0);
                                        setUploadStatusText('');
                                    }}
                                    style={{
                                        flex: '1 1 140px',
                                        padding: '0.65rem 1.25rem',
                                        borderRadius: '50px',
                                        background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
                                        border: 'none',
                                        color: '#ffffff',
                                        fontSize: '0.82rem',
                                        fontWeight: '550',
                                        cursor: 'pointer',
                                        boxShadow: '0 4px 12px rgba(99, 102, 241, 0.35)',
                                        transition: 'all 0.15s ease'
                                    }}
                                >
                                    Upload Another Note
                                </button>
                            </div>
                        </div>
                    </motion.div>
                ) : loading ? (
                    <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} style={{ display: 'flex', flex: 1, alignItems: 'center', justifyContent: 'center', padding: '3rem 0' }}>
                        <div className="upload-3d-card" style={{ maxWidth: '400px', width: '100%', padding: '2.2rem 1.8rem', textAlign: 'center', alignItems: 'center', gap: '1.25rem' }}>
                            <div style={{ 
                                width: '56px', 
                                height: '56px', 
                                borderRadius: '16px', 
                                background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)', 
                                display: 'flex', 
                                alignItems: 'center', 
                                justifyContent: 'center', 
                                color: 'white', 
                                boxShadow: '0 8px 20px rgba(99, 102, 241, 0.35)' 
                            }}>
                                <UploadCloud size={28} />
                            </div>
                            <div style={{ width: '100%' }}>
                                <h3 style={{ fontSize: '1.1rem', fontWeight: '600', color: '#0f172a', marginBottom: '0.35rem' }}>
                                    Publishing Your Notes
                                </h3>
                                <p style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: '450', margin: '0 0 1.2rem', minHeight: '1.2rem' }}>
                                    {uploadStatusText || 'Uploading and crediting download tokens...'}
                                </p>
                                
                                {/* 3D Active Progress Bar */}
                                <div style={{ 
                                    width: '100%', 
                                    height: '8px', 
                                    borderRadius: '50px', 
                                    background: 'rgba(99, 102, 241, 0.1)', 
                                    overflow: 'hidden',
                                    boxShadow: 'inset 1px 1px 3px rgba(0,0,0,0.08)',
                                    marginBottom: '0.55rem'
                                }}>
                                    <div 
                                        style={{ 
                                            width: `${uploadProgress}%`, 
                                            height: '100%', 
                                            borderRadius: '50px',
                                            background: 'linear-gradient(90deg, #6366f1 0%, #8b5cf6 50%, #10b981 100%)',
                                            boxShadow: '0 0 10px rgba(99, 102, 241, 0.4)',
                                            transition: 'width 0.3s cubic-bezier(0.4, 0, 0.2, 1)'
                                        }} 
                                    />
                                </div>
                                
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.74rem', color: '#64748b' }}>
                                    <span>Progress</span>
                                    <span style={{ fontWeight: '700', color: '#6366f1' }}>{uploadProgress}%</span>
                                </div>
                            </div>
                        </div>
                    </motion.div>
                ) : (
                    <motion.div key="form" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                        {error && (
                            <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}
                                style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#dc2626', padding: '0.65rem 1rem', borderRadius: '12px', marginBottom: '1.25rem', fontSize: '0.8rem', fontWeight: '500', display: 'flex', alignItems: 'center', gap: '0.6rem', boxShadow: '2px 2px 6px rgba(220, 38, 38, 0.08)' }}>
                                <AlertCircle size={15} strokeWidth={2} style={{ flexShrink: 0 }} /> 
                                <span style={{ flex: 1 }}>{error}</span>
                                <button type="button" onClick={() => setError('')} style={{ background: 'none', border: 'none', color: '#dc2626', cursor: 'pointer', padding: '2px' }}>
                                    <X size={14} strokeWidth={2} />
                                </button>
                            </motion.div>
                        )}

                        <form onSubmit={(e) => { e.preventDefault(); handlePublish(); }}>
                            <div className="upload-3d-grid">
                                {/* Left Column: Note Details */}
                                <div className="upload-3d-card">
                                    <div className="upload-card-header">
                                        <h2 className="upload-card-title">Study Material Info</h2>
                                        <div className="upload-card-badge">
                                            <FileUp size={15} strokeWidth={2} />
                                        </div>
                                    </div>

                                    {/* Note Title */}
                                    <div className="upload-input-group">
                                        <div className="upload-input-header">
                                            <label className="upload-field-label">
                                                <Type size={13} color="var(--primary-accent, #6366f1)" strokeWidth={2} />
                                                Note Title <span style={{ color: '#ef4444' }}>*</span>
                                            </label>
                                            <span className={`upload-char-counter ${titleLength >= 5 ? 'valid' : titleLength > 0 ? 'warn' : ''}`}>
                                                {titleLength} chars {titleLength < 5 && '(min 5)'}
                                            </span>
                                        </div>
                                        <input 
                                            name="title" 
                                            placeholder="e.g. Advanced Calculus - Unit 1 Formulas & Solved Problems" 
                                            required
                                            value={form.title} 
                                            onChange={handleChange}
                                            className="upload-3d-input"
                                        />
                                    </div>

                                    {/* Subject / Course */}
                                    <div className="upload-input-group">
                                        <div className="upload-input-header">
                                            <label className="upload-field-label">
                                                <Book size={13} color="var(--primary-accent, #6366f1)" strokeWidth={2} />
                                                Subject / Course <span style={{ color: '#ef4444' }}>*</span>
                                            </label>
                                        </div>
                                        <input 
                                            name="subject" 
                                            placeholder="e.g. Mathematics, Computer Science, Mechanical Eng" 
                                            required
                                            value={form.subject} 
                                            onChange={handleChange}
                                            className="upload-3d-input"
                                        />
                                        {/* 3D Quick Subject Selection Chips (Horizontal Swipe on Mobile) */}
                                        <div className="upload-subject-chips">
                                            {POPULAR_SUBJECTS.map((subj) => (
                                                <button
                                                    type="button"
                                                    key={subj}
                                                    className={`upload-subj-chip ${form.subject.toLowerCase() === subj.toLowerCase() ? 'active' : ''}`}
                                                    onClick={() => setDraft(p => ({ ...p, subject: subj }))}
                                                >
                                                    {subj}
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    {/* Description & Syllabus Topics */}
                                    <div className="upload-input-group">
                                        <div className="upload-input-header">
                                            <label className="upload-field-label">
                                                <PenTool size={13} color="var(--primary-accent, #6366f1)" strokeWidth={2} />
                                                Description & Topics <span style={{ color: '#ef4444' }}>*</span>
                                            </label>
                                            <span className={`upload-char-counter ${descLength >= 15 ? 'valid' : descLength > 0 ? 'warn' : ''}`}>
                                                {descLength} chars {descLength < 15 && '(min 15)'}
                                            </span>
                                        </div>
                                        <textarea 
                                            name="description" 
                                            placeholder="What key formulas, definitions, chapter summaries, or exam topics are covered?"
                                            value={form.description} 
                                            onChange={handleChange}
                                            className="upload-3d-textarea"
                                        />
                                    </div>
                                </div>

                                {/* Right Column: PDF File Dropzone & Rules */}
                                <div className="upload-3d-card">
                                    <div className="upload-card-header">
                                        <h2 className="upload-card-title">Upload Document</h2>
                                        <div className="upload-card-badge">
                                            <UploadCloud size={15} strokeWidth={2} />
                                        </div>
                                    </div>

                                    {/* 3D PDF Dropzone */}
                                    <div
                                        onClick={() => fileInputRef.current?.click()}
                                        onDragOver={onDragOver}
                                        onDragLeave={onDragLeave}
                                        onDrop={onDrop}
                                        className={`upload-3d-dropzone ${isDragging ? 'dragging' : ''} ${file ? 'has-file' : ''}`}
                                    >
                                        <input 
                                            id="file-upload" 
                                            type="file" 
                                            name="file" 
                                            accept=".pdf"
                                            ref={fileInputRef} 
                                            onChange={handleChange} 
                                            style={{ display: 'none' }} 
                                        />

                                        <AnimatePresence mode="wait">
                                            {!file ? (
                                                <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%' }}>
                                                    <div style={{
                                                        width: '38px', height: '38px', borderRadius: '50%', background: '#ffffff',
                                                        display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 0.6rem', 
                                                        color: 'var(--primary-accent, #6366f1)', boxShadow: '0 3px 10px rgba(99, 102, 241, 0.15)'
                                                    }}>
                                                        <UploadCloud size={19} strokeWidth={2.2} />
                                                    </div>
                                                    <div className="upload-choose-file-btn">
                                                        <FileUp size={13} strokeWidth={2} /> Choose PDF File
                                                    </div>
                                                    <p style={{ color: '#64748b', fontSize: '0.72rem', fontWeight: '400', margin: '0.45rem 0 0' }}>
                                                        PDF up to {maxUploadMB || 5}MB • Drag & drop supported
                                                    </p>
                                                </motion.div>
                                            ) : (
                                                <motion.div key="selected" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} style={{ width: '100%', minWidth: 0 }}>
                                                    <div className="upload-selected-file-card">
                                                        <div className="upload-file-card-main">
                                                            <div className="upload-pdf-icon-badge">
                                                                <FileText size={19} strokeWidth={2} />
                                                            </div>
                                                            <div className="upload-file-details">
                                                                <p className="upload-file-name" title={file.name}>
                                                                    {file.name}
                                                                </p>
                                                                <div className="upload-file-meta">
                                                                    <FileCheck2 size={12} strokeWidth={2.2} style={{ flexShrink: 0 }} />
                                                                    <span>
                                                                        {formatFileSize(file.size)}
                                                                        {analyzingPdf ? ' • Scanning PDF...' : pdfAnalysis ? ` • ${pdfAnalysis.detectedPages} Pages • ${pdfAnalysis.clarityLabel}` : ' • PDF Ready'}
                                                                    </span>
                                                                </div>
                                                                {pdfAnalysis && (pdfAnalysis.headings?.length > 0 || pdfAnalysis.keywords?.length > 0) && (
                                                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.28rem', marginTop: '0.35rem' }}>
                                                                        {(pdfAnalysis.headings.length ? pdfAnalysis.headings : pdfAnalysis.keywords).slice(0, 4).map((topic, idx) => (
                                                                            <span
                                                                                key={idx}
                                                                                style={{
                                                                                    fontSize: '0.6rem',
                                                                                    fontWeight: 700,
                                                                                    background: '#eef2ff',
                                                                                    color: '#4338ca',
                                                                                    padding: '1px 6px',
                                                                                    borderRadius: '999px',
                                                                                    maxWidth: '140px',
                                                                                    whiteSpace: 'nowrap',
                                                                                    overflow: 'hidden',
                                                                                    textOverflow: 'ellipsis'
                                                                                }}
                                                                            >
                                                                                {topic}
                                                                            </span>
                                                                        ))}
                                                                    </div>
                                                                )}
                                                            </div>
                                                            <button 
                                                                type="button" 
                                                                onClick={(e) => { 
                                                                    e.stopPropagation(); 
                                                                    setFile(null); 
                                                                    setPdfAnalysis(null);
                                                                    if (fileInputRef.current) fileInputRef.current.value = '';
                                                                }}
                                                                className="upload-remove-file-btn"
                                                                title="Remove file"
                                                                aria-label="Remove selected PDF"
                                                            >
                                                                <X size={14} strokeWidth={2.5} />
                                                            </button>
                                                        </div>
                                                        <div className="upload-file-card-footer">
                                                            <span className="upload-file-replace-hint">
                                                                Tap to replace file
                                                            </span>
                                                            <button 
                                                                type="button" 
                                                                onClick={(e) => { 
                                                                    e.stopPropagation(); 
                                                                    fileInputRef.current?.click(); 
                                                                }}
                                                                className="upload-change-file-btn"
                                                                title="Choose another PDF"
                                                            >
                                                                <FileUp size={11} strokeWidth={2} />
                                                                <span>Change PDF</span>
                                                            </button>
                                                        </div>
                                                    </div>
                                                </motion.div>
                                            )}
                                        </AnimatePresence>
                                    </div>

                                    {/* 3D Guidelines Checklist */}
                                    <div className="upload-req-box">
                                        <div className="upload-req-title">
                                            <ShieldCheck size={14} color="var(--primary-accent, #6366f1)" /> Submission Guidelines
                                        </div>
                                        <ul className="upload-req-list">
                                            {[
                                                'PDF format (max ' + (maxUploadMB || 5) + 'MB)',
                                                'Original study materials',
                                                'Clear & readable pages',
                                                'No spam or duplicates'
                                            ].map((req, i) => (
                                                <li key={i} className="upload-req-item">
                                                    <Check size={12} color="#10b981" strokeWidth={2.5} style={{ flexShrink: 0 }} />
                                                    <span>{req}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    </div>

                                    {/* 3D Action Buttons in Right Card (Touch-friendly on mobile) */}
                                    <div className="upload-card-actions">
                                        <button 
                                            type="button" 
                                            onClick={() => navigate(-1)} 
                                            className="upload-btn-cancel"
                                        >
                                            Cancel
                                        </button>
                                        <motion.button 
                                            type="submit" 
                                            disabled={loading} 
                                            whileTap={{ scale: 0.98 }} 
                                            className="upload-btn-publish"
                                        >
                                            {loading ? <ButtonLoader /> : <><Send size={13} strokeWidth={2} /> Publish Notes</>}
                                        </motion.button>
                                    </div>
                                </div>
                            </div>
                        </form>
                    </motion.div>
                )}
            </main>
        </div>
    );
};

export default Upload;
