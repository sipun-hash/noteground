import SEO from '../components/SEO';
import React, { useState, useRef, useEffect } from 'react';

import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { uploadToCloudinary } from '../services/cloudinary';
import { collection, addDoc, serverTimestamp, doc, updateDoc, increment, query, where, getDocs, arrayUnion, limit } from 'firebase/firestore';
import { db } from '../services/firebase';
import { FileUp, CheckCircle2, ChevronLeft, Type, Book, PenTool, FileText, X, UploadCloud, ShieldCheck, Check, Award, Send } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useConfig } from '../context/ConfigContext';
import { UniqueLoader, ConfirmModal, ButtonLoader } from '../components/Feedback';
import { usePersistentState } from '../hooks/usePersistentState';
import { generateSlug } from '../utils/slugify';

const Upload = () => {
    
    const { currentUser, userProfile } = useAuth();
    const config = useConfig();
    const { creditsPerUpload, autoVerifyNotes, maxUploadMB } = config;
    const navigate = useNavigate();
    const [loading, setLoading] = useState(false);
    const [success, setSuccess] = useState(false);
    const [error, setError] = useState('');
    
    const [form, setForm, clearDraft] = usePersistentState('draft_upload_note', { 
        title: '', subject: '', description: '', file: null 
    });

    // Reset success state if form changes
    useEffect(() => {
        if (success) setSuccess(false);
    }, [form.title, form.subject, form.description]);

    // Prevent accidental refresh only if a file is selected or upload is in progress
    useEffect(() => {
        const handleBeforeUnload = (e) => {
            // We only warn if there's a file (which can't be saved) or if we are currently uploading
            const hasFile = !!form.file;
            const isUploading = loading && !success;
            
            if ((hasFile || isUploading) && !success) {
                e.preventDefault();
                e.returnValue = '';
            }
        };
        window.addEventListener('beforeunload', handleBeforeUnload);
        return () => window.removeEventListener('beforeunload', handleBeforeUnload);
    }, [form.file, loading, success]);
    const [searchParams, setSearchParams] = useSearchParams();
    const showPublishModal = searchParams.get('modal') === 'publish';
    const setShowPublishModal = (val) => setSearchParams(val ? { modal: 'publish' } : {});
    const [isDragging, setIsDragging] = useState(false);
    const fileInputRef = useRef(null);

    const formatFileSize = (bytes) => {
        if (!bytes) return '0 Bytes';
        const kb = bytes / 1024;
        if (kb < 1000) return `${Math.round(kb)} KB`;
        return `${(kb / 1024).toFixed(2)} MB`;
    };

    const handlePublish = async () => {
        const titleTrimmed = form.title.trim();
        const descTrimmed = form.description.trim();

        if (!form.file || !form.title || !form.subject) {
            setError('Please fill in all required fields.');
            return;
        }

        // Spam Prevention checks
        if (titleTrimmed.length < 5) {
            setError('Title is too short. Please provide a clear, descriptive title.');
            return;
        }
        if (descTrimmed.length < 15) {
            setError('Description is too short. Please provide at least 15 characters describing the contents to prevent spam farming.');
            return;
        }

        setLoading(true);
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
        setLoading(false);

        setShowPublishModal(true);
    };

    const handleConfirmPublish = async () => {
        setShowPublishModal(false);
        setLoading(true);
        setError('');
        try {
            // Generate unique slug
            let baseSlug = generateSlug(form.title);
            let finalSlug = baseSlug;
            let slugExists = true;
            let counter = 1;
            while(slugExists) {
                const slugQuery = query(collection(db, 'notes'), where('slug', '==', finalSlug), limit(1));
                const slugSnap = await getDocs(slugQuery);
                if(slugSnap.empty) {
                    slugExists = false;
                } else {
                    finalSlug = `${baseSlug}-${counter}`;
                    counter++;
                }
            }

            const { url, publicId, pages } = await uploadToCloudinary(form.file);
            await addDoc(collection(db, 'notes'), {
                title: form.title, subject: form.subject.trim().toLowerCase(),
                slug: finalSlug,
                description: form.description,
                fileURL: url, publicId,
                pages: pages || 1,
                uploadedBy: currentUser.uid,
                userName: currentUser.displayName,
                userPhoto: currentUser.photoURL || userProfile?.photoURL || '',
                downloadCount: 0,
                viewCount: 0,
                verified: !!autoVerifyNotes,
                createdAt: serverTimestamp()
            });
            const currentUploads = userProfile?.uploadCount || 0;
            const newCount = currentUploads + 1;
            const reward = creditsPerUpload || 5;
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
            clearDraft();
            setSuccess(true);
            setTimeout(() => navigate('/'), 2000);
        } catch { setError('Upload failed.'); }
        finally { setLoading(false); }
    };

    const handleChange = (e) => {
        const { name, value, files } = e.target;
        if (name === 'file') {
            const limitMB = maxUploadMB || 5;
            const f = files[0];
            if (f && f.type !== 'application/pdf') { 
                setError('Only PDF files allowed.'); 
                if (fileInputRef.current) fileInputRef.current.value = '';
                return; 
            }
            if (f && f.size > limitMB * 1024 * 1024) { 
                setError(`Max file size is ${limitMB}MB.`); 
                if (fileInputRef.current) fileInputRef.current.value = '';
                return; 
            }
            setError('');
            setForm(p => ({ ...p, file: f }));
        } else {
            setForm(p => ({ ...p, [name]: value }));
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
        if (files.length) {
            handleChange({ target: { name: 'file', files } });
        }
    };






    return (
        <div className="upload-page-wrapper">
            <SEO title="Upload Notes – Share & Earn Credits" description="Share your academic notes on Noteground and earn free download credits. Upload PDF study materials and help fellow students while unlocking unlimited access for yourself." />
            <style>{`
                .upload-page-wrapper {
                    max-width: 1100px;
                    margin: 0 auto;
                    padding: 2.5rem 1.5rem 6rem;
                }
                .upload-form-grid {
                    display: grid;
                    grid-template-columns: 1.15fr 0.85fr;
                    gap: 2rem;
                    align-items: stretch;
                }
                .upload-left-card, .upload-right-card {
                    background: white;
                    border-radius: 24px;
                    padding: 2rem;
                    display: flex;
                    flex-direction: column;
                    gap: 1.5rem;
                    box-shadow: 8px 8px 24px rgba(163, 177, 198, 0.25), -8px -8px 24px rgba(255, 255, 255, 0.9);
                    border: 1px solid rgba(255, 255, 255, 0.8);
                    height: 100%;
                }
                .upload-header-icon-circle {
                    width: 48px;
                    height: 48px;
                    border-radius: 50%;
                    background: #f8fafc;
                    box-shadow: inset 2px 2px 5px rgba(163, 177, 198, 0.35), inset -2px -2px 5px rgba(255, 255, 255, 0.8);
                    border: 1px solid rgba(255, 255, 255, 0.5);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    flex-shrink: 0;
                }
                .upload-input-row {
                    display: grid;
                    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
                    gap: 1.25rem;
                }
                .upload-input-group {
                    display: flex;
                    flex-direction: column;
                }
                .upload-input-group.flex-grow {
                    flex: 1;
                }
                .upload-label {
                    display: flex;
                    align-items: center;
                    gap: 0.6rem;
                    margin-bottom: 0.6rem;
                    font-weight: 800;
                    font-size: 0.82rem;
                    color: var(--text-main);
                }
                .upload-label-icon-wrapper {
                    width: 28px;
                    height: 28px;
                    border-radius: 50%;
                    background: #f8fafc;
                    box-shadow: inset 1.5px 1.5px 3px rgba(163, 177, 198, 0.35), inset -1.5px -1.5px 3px rgba(255, 255, 255, 0.8);
                    border: 1px solid rgba(255, 255, 255, 0.5);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                }
                .upload-input-field, .upload-textarea-field {
                    padding: 0.8rem 1.15rem;
                    border-radius: 16px;
                    font-size: 0.85rem;
                    background: #f8fafc;
                    border: 1px solid rgba(0, 0, 0, 0.03);
                    box-shadow: inset 2px 2px 5px rgba(163, 177, 198, 0.35), inset -2px -2px 5px rgba(255, 255, 255, 0.8);
                    width: 100%;
                    outline: none;
                    transition: all 0.25s ease;
                    color: var(--text-main);
                    font-weight: 600;
                }
                .upload-textarea-field {
                    flex: 1;
                    min-height: 120px;
                    resize: vertical;
                    font-family: inherit;
                    line-height: 1.5;
                }
                .upload-input-field:focus, .upload-textarea-field:focus {
                    box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.15), inset 2px 2px 5px rgba(163, 177, 198, 0.1);
                    border-color: var(--primary-accent);
                    background: white;
                }
                .upload-banner-card {
                    background: linear-gradient(135deg, rgba(16, 185, 129, 0.04) 0%, rgba(52, 211, 153, 0.04) 100%);
                    border-left: 4px solid #10b981;
                    border-top: 1px solid rgba(16, 185, 129, 0.12);
                    border-right: 1px solid rgba(16, 185, 129, 0.12);
                    border-bottom: 1px solid rgba(16, 185, 129, 0.12);
                    border-radius: 16px;
                    padding: 1rem 1.25rem;
                    display: flex;
                    gap: 1rem;
                    align-items: center;
                    margin-top: auto;
                    box-shadow: 2px 2px 6px rgba(16, 185, 129, 0.02);
                }
                .upload-banner-icon-wrapper {
                    width: 32px;
                    height: 32px;
                    border-radius: 50%;
                    background: rgba(16, 185, 129, 0.1);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    flex-shrink: 0;
                }
                .upload-banner-title {
                    font-size: 0.76rem;
                    font-weight: 800;
                    color: var(--text-main);
                    margin: 0 0 0.1rem 0;
                    line-height: 1.3;
                }
                .upload-banner-desc {
                    font-size: 0.7rem;
                    color: var(--text-muted);
                    font-weight: 600;
                    margin: 0;
                }
                .upload-requirements-card {
                    background: #f8fafc;
                    border-radius: 16px;
                    padding: 1.25rem;
                    box-shadow: inset 3px 3px 6px rgba(163, 177, 198, 0.4), inset -3px -3px 6px rgba(255, 255, 255, 0.8);
                    border: 1px solid rgba(255, 255, 255, 0.5);
                    margin-top: auto;
                }
                .upload-actions-row {
                    display: flex;
                    justify-content: flex-end;
                    gap: 1rem;
                    align-items: center;
                    padding-top: 0.25rem;
                }
                .upload-cancel-btn {
                    padding: 0.6rem 1.25rem;
                    border-radius: 20px;
                    background: white;
                    border: 1px solid rgba(28, 28, 29, 0.85);
                    color: #282829d5;
                    font-weight: 800;
                    font-size: 0.85rem;
                    cursor: pointer;
                    transition: all 0.2s ease;
                }
                .upload-cancel-btn:hover {
                    color: var(--text-main);
                    border-color: rgba(163, 177, 198, 0.6);
                }
                .upload-submit-btn {
                    padding: 0.6rem 1.5rem;
                    border-radius: 20px;
                    background: #282829ff;
                    color: #fff;
                    font-size: 0.85rem;
                    font-weight: 600;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 0.4rem;
                    box-shadow: 0 8px 16px rgba(99, 102, 241, 0.2);
                    border: none;
                    cursor: pointer;
                    transition: all 0.3s ease;
                }
                .upload-submit-btn:hover {
                    background: #1d1d1eff;
                    box-shadow: 0 10px 20px rgba(99, 102, 241, 0.3);
                }
                .upload-submit-btn:disabled {
                    cursor: wait;
                    opacity: 0.7;
                }
                .upload-dropzone {
                    flex: 1;
                    display: flex;
                    flex-direction: column;
                    justify-content: center;
                    align-items: center;
                    position: relative;
                    border-radius: 16px;
                    text-align: center;
                    cursor: pointer;
                    transition: all 0.3s ease;
                }

                @media (max-width: 991px) {
                    .upload-form-grid {
                        grid-template-columns: 1fr;
                        gap: 1.5rem;
                    }
                    .upload-page-wrapper {
                        padding: 1.5rem 1rem 6rem;
                    }
                    .upload-left-card, .upload-right-card {
                        padding: 1.5rem;
                        gap: 1.25rem;
                    }
                }
            `}</style>

            <button onClick={() => navigate(-1)}
                className="hide-mobile"
                style={{
                    display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--primary-accent)',
                    marginBottom: '1.5rem', fontWeight: '800', fontSize: '0.9rem', background: 'transparent',
                    padding: 0, border: 'none', cursor: 'pointer', transition: 'all 0.3s ease', width: 'fit-content'
                }}
                onMouseEnter={e => { e.currentTarget.style.transform = 'translateX(-5px)'; }}
                onMouseLeave={e => { e.currentTarget.style.transform = 'translateX(0)'; }}
            >
                <ChevronLeft size={16} strokeWidth={3} /> Back to dashboard
            </button>

            {success ? (
                <motion.div key="ok" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                    style={{ textAlign: 'center', padding: '3rem 0', position: 'relative' }}>
                    <motion.div 
                        initial={{ scale: 0, rotate: -20 }}
                        animate={{ scale: 1, rotate: 0 }}
                        transition={{ type: 'spring', damping: 12, stiffness: 200 }}
                        style={{
                            width: '120px', height: '120px', borderRadius: '40px',
                            background: 'linear-gradient(135deg, #10b981 0%, #34d399 100%)',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            margin: '0 auto 2.5rem', boxShadow: '0 30px 60px rgba(16, 185, 129, 0.25)',
                            position: 'relative'
                        }}
                    >
                        <CheckCircle2 size={60} color="#fff" strokeWidth={2.5} />
                        <motion.div 
                            animate={{ scale: [1, 1.2, 1], opacity: [0.3, 0.6, 0.3] }}
                            transition={{ duration: 2, repeat: Infinity }}
                            style={{ position: 'absolute', inset: '-15px', border: '2px solid #10b981', borderRadius: '50px', opacity: 0.3 }}
                        />
                    </motion.div>
                    <motion.h1 
                        initial={{ y: 20, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        transition={{ delay: 0.2 }}
                        style={{ fontSize: 'clamp(2rem, 8vw, 3rem)', fontWeight: '950', color: 'var(--text-main)', letterSpacing: '-2px', lineHeight: 1 }}
                    >
                        Success!
                    </motion.h1>
                    <motion.p 
                        initial={{ y: 20, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        transition={{ delay: 0.3 }}
                        style={{ color: 'var(--text-muted)', marginTop: '1rem', fontSize: '1.1rem', fontWeight: '600', maxWidth: '400px', margin: '1rem auto 0' }}
                    >
                        Your knowledge has been shared. We've credited <span style={{ color: '#10b981', fontWeight: '900' }}>+{creditsPerUpload || 5} downloads</span> to your profile.
                    </motion.p>
                    
                    <motion.div 
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ delay: 0.8 }}
                        style={{ marginTop: '3rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' }}
                    >
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: '800', letterSpacing: '1.5px', textTransform: 'uppercase' }}>Redirecting Home</span>
                        <div style={{ display: 'flex', gap: '4px' }}>
                            {[0, 1, 2].map(i => (
                                <motion.div 
                                    key={i}
                                    animate={{ opacity: [0.3, 1, 0.3] }}
                                    transition={{ duration: 1, repeat: Infinity, delay: i * 0.2 }}
                                    style={{ width: '4px', height: '4px', borderRadius: '50%', background: 'var(--primary-accent)' }}
                                />
                            ))}
                        </div>
                    </motion.div>
                </motion.div>
            ) : loading && !showPublishModal ? (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ display: 'flex', flex: 1, alignItems: 'center', justifyContent: 'center', padding: '4rem 0' }}>
                    <UniqueLoader label="Optimizing and uploading your PDF..." />
                </motion.div>
            ) : (
                <motion.div key="form" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                    {error && (
                        <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }}
                            style={{ background: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.2)', color: '#dc2626', padding: '0.75rem 1rem', borderRadius: '16px', marginBottom: '1.5rem', fontSize: '0.85rem', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                            <X size={16} strokeWidth={3} /> {error}
                        </motion.div>
                    )}

                    <form onSubmit={(e) => { e.preventDefault(); handlePublish(); }}>
                        <div className="upload-form-grid" style={{ marginBottom: '1.5rem' }}>
                            {/* Left Column */}
                            <div className="upload-left-card">
                                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '0.25rem' }}>
                                    <div>
                                        <h1 style={{ fontSize: 'clamp(1.5rem, 4vw, 2rem)', fontWeight: '950', marginBottom: '0.4rem', letterSpacing: '-0.5px', color: 'var(--text-main)', lineHeight: 1 }}>
                                            Contribute <span style={{ color: 'var(--primary-accent)' }}>Knowledge</span>
                                        </h1>
                                        <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', fontWeight: '600', maxWidth: '450px', lineHeight: 1.5 }}>
                                            Unlock premium access and help fellow students. Each upload earns you <span style={{ color: 'var(--primary-accent)', fontWeight: '800' }}>+{creditsPerUpload || 5} downloads</span>.
                                        </p>
                                    </div>
                                    <div className="upload-header-icon-circle hide-mobile">
                                        <FileUp size={24} color="var(--primary-accent)" />
                                    </div>
                                </div>
                                <div style={{ height: '1px', background: 'rgba(163, 177, 198, 0.15)', marginBottom: '0.25rem' }} />

                                <div className="upload-input-row">
                                    <div className="upload-input-group">
                                        <label className="upload-label">
                                            <div className="upload-label-icon-wrapper">
                                                <Type size={12} color="var(--primary-accent)" strokeWidth={2.5} />
                                            </div>
                                            Title
                                        </label>
                                        <input 
                                            name="title" 
                                            placeholder="e.g. Advanced Calculus Unit 1" 
                                            required
                                            value={form.title} 
                                            onChange={handleChange}
                                            className="upload-input-field"
                                        />
                                    </div>

                                    <div className="upload-input-group">
                                        <label className="upload-label">
                                            <div className="upload-label-icon-wrapper">
                                                <Book size={12} color="var(--primary-accent)" strokeWidth={2.5} />
                                            </div>
                                            Subject
                                        </label>
                                        <input 
                                            name="subject" 
                                            placeholder="e.g. Mathematics" 
                                            required
                                            value={form.subject} 
                                            onChange={handleChange}
                                            className="upload-input-field"
                                        />
                                    </div>
                                </div>

                                <div className="upload-input-group flex-grow">
                                    <label className="upload-label">
                                        <div className="upload-label-icon-wrapper">
                                            <PenTool size={12} color="var(--primary-accent)" strokeWidth={2.5} />
                                        </div>
                                        Description
                                    </label>
                                    <textarea 
                                        name="description" 
                                        placeholder="What's inside these notes? (e.g. Formulas...)"
                                        value={form.description} 
                                        onChange={handleChange}
                                        className="upload-textarea-field"
                                    />
                                </div>

                                <div className="upload-banner-card">
                                    <div className="upload-banner-icon-wrapper">
                                        <Award size={16} color="#10b981" />
                                    </div>
                                    <div className="upload-banner-text">
                                        <h4 className="upload-banner-title">Quality notes help more students learn and earn</h4>
                                        <p className="upload-banner-desc">Well-organized, clear notes get more downloads.</p>
                                    </div>
                                </div>
                            </div>

                            {/* Right Column */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', height: '100%' }}>
                                <div className="upload-right-card">
                                    <div
                                        onClick={() => !form.file && fileInputRef.current?.click()}
                                        onDragOver={onDragOver}
                                        onDragLeave={onDragLeave}
                                        onDrop={onDrop}
                                        className="upload-dropzone"
                                        style={{
                                            padding: form.file ? '1.25rem' : '2rem 1.25rem',
                                            background: isDragging ? 'rgba(99, 102, 241, 0.05)' : 'rgba(255, 255, 255, 1)',
                                            border: `2px dashed ${isDragging ? 'var(--primary-accent)' : 'rgba(163, 177, 198, 0.4)'}`,
                                            boxShadow: isDragging ? '0 8px 16px rgba(99, 102, 241, 0.1)' : 'var(--shadow-inset)',
                                        }}
                                    >
                                        <input id="file-upload" type="file" name="file" accept=".pdf"
                                            ref={fileInputRef} onChange={handleChange} style={{ display: 'none' }} />

                                        <AnimatePresence mode="wait">
                                            {!form.file ? (
                                                <motion.div key="empty" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                                                    <div style={{
                                                        width: '40px', height: '40px', borderRadius: '50%', background: 'rgba(255, 255, 255, 1)', border: '1px solid rgba(28, 28, 29, 0.49)',
                                                        display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1rem', color: '#1d1e1eff'
                                                    }}>
                                                        <motion.div>
                                                            <UploadCloud size={22} strokeWidth={2} />
                                                        </motion.div>
                                                    </div>
                                                    <h3 style={{ fontWeight: '900', fontSize: '1rem', color: 'var(--text-main)', marginBottom: '0.3rem', letterSpacing: '-0.2px' }}>Upload your PDF</h3>
                                                    <p style={{ color: 'var(--text-muted)', fontSize: '0.75rem', fontWeight: '600', marginBottom: '1.25rem' }}>
                                                        Max {maxUploadMB || 5}MB • Standard PDF Documents Only
                                                    </p>
                                                    <div style={{ background: 'var(--primary)', color: '#fff', padding: '0.6rem 1.25rem', borderRadius: '20px', fontWeight: '700', fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem', boxShadow: '0 6px 12px rgba(99, 102, 241, 0.2)' }}>
                                                        <FileUp size={14} /> Choose PDF File
                                                    </div>
                                                    <p style={{ color: 'var(--text-muted)', fontSize: '0.7rem', fontWeight: '600', marginTop: '1.25rem' }}>or drag and drop your file here</p>
                                                </motion.div>
                                            ) : (
                                                <motion.div key="selected" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', background: '#fff', padding: '0.85rem', borderRadius: '16px', boxShadow: '0 8px 6px rgba(0,0,0,0.04)', textAlign: 'left', border: '1px solid rgba(0, 169, 113, 1)' }}>
                                                        <div style={{ width: '40px', height: '40px', background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                                            <FileText size={20} color="#00a56eff" />
                                                        </div>
                                                        <div style={{ flex: 1, minWidth: 0 }}>
                                                            <p style={{ fontWeight: '600', color: 'var(--text-main)', fontSize: '0.75rem', marginBottom: '0.1rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                                {form.file.name}
                                                            </p>
                                                            <p style={{ color: 'var(--text-muted)', fontSize: '0.7rem', fontWeight: '700' }}>
                                                                {formatFileSize(form.file.size)} • PDF Document
                                                            </p>
                                                        </div>
                                                        <button type="button" onClick={(e) => { 
                                                            e.stopPropagation(); setForm(p => ({ ...p, file: null })); 
                                                            if (fileInputRef.current) fileInputRef.current.value = '';
                                                        }}
                                                            style={{ padding: '0.5rem', borderRadius: '50%', color: '#ef4444', transition: 'all 0.2s', border: 'none', cursor: 'pointer' }}
                                                            onMouseEnter={e => e.currentTarget.style.background = 'rgba(239, 68, 68, 0.15)'}
                                                            onMouseLeave={e => e.currentTarget.style.background = 'rgba(239, 68, 68, 0.08)'}
                                                        >
                                                            <X size={16} strokeWidth={3} />
                                                        </button>
                                                    </div>
                                                </motion.div>
                                            )}
                                        </AnimatePresence>
                                    </div>

                                    <div className="upload-actions-row">
                                        <button type="button" onClick={() => navigate(-1)} className="upload-cancel-btn">
                                            Cancel
                                        </button>
                                        <motion.button type="submit" disabled={loading} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} className="upload-submit-btn">
                                            {loading ? <ButtonLoader /> : <><Send size={16} strokeWidth={2.5} /> Publish Notes</>}
                                        </motion.button>
                                    </div>

                                    <div className="upload-requirements-card">
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem', color: 'var(--text-main)', fontWeight: '850', fontSize: '0.85rem' }}>
                                            <ShieldCheck size={16} color="var(--primary-accent)" /> File requirements
                                        </div>
                                        <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                            {[
                                                'PDF format only',
                                                `Maximum file size: ${maxUploadMB || 5}MB`,
                                                'Ensure content is original and educational',
                                                'No spam or promotional content'
                                            ].map((req, i) => (
                                                <li key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', color: 'var(--text-muted)', fontSize: '0.75rem', fontWeight: '600', lineHeight: 1.4 }}>
                                                    <Check size={14} color="var(--primary-accent)" strokeWidth={3} style={{ flexShrink: 0, marginTop: '2px' }} />
                                                    {req}
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </form>
                </motion.div>
            )}

            <ConfirmModal
                isOpen={showPublishModal}
                title="Confirm Publication"
                message={`Your notes for "${form.title}" will be shared with the community. You'll receive ${creditsPerUpload || 5} download credits immediately.`}
                confirmText="Yes, Publish Now"
                onConfirm={handleConfirmPublish}
                onCancel={() => setShowPublishModal(false)}
                type="success"
            />
        </div>
    );
};

export default Upload;
