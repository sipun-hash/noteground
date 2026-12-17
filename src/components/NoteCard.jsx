import React, { useState } from 'react';
import { updateDoc, doc, increment, arrayUnion, runTransaction } from 'firebase/firestore';
import { db } from '../services/firebase';
import { Download, Clock, Star, Flame, Search } from 'lucide-react';
import { motion } from 'framer-motion';
import { useNavigate, Link } from 'react-router-dom';
import { useConfig } from '../context/ConfigContext';
import { useAuth } from '../context/AuthContext';
import { ConfirmModal, AlertModal } from './Feedback';
import VerifiedBadge from './VerifiedBadge';
import { downloadFile } from '../services/download';
import { buildPreDownloadSpecs } from '../utils/pdfMetadata';
import { isAdminUser } from '../utils/adminAuth';
import { createFastTouchNavProps } from '../utils/mobileNav';

const NoteCard = ({ note, compact = false, priority = false }) => {
    const navigate = useNavigate();
    const { currentUser, userProfile } = useAuth();
    const config = useConfig();
    const [showDownloadModal, setShowDownloadModal] = useState(false);
    const [showCreditsModal, setShowCreditsModal] = useState(false);
    const [downloadAlert, setDownloadAlert] = useState({ isOpen: false, title: '', message: '' });
    const [isDownloading, setIsDownloading] = useState(false);
    const [thumbLoaded, setThumbLoaded] = useState(false);

    const thumb = (url) => url
        ? url.replace('.pdf', '.jpg').replace('/upload/', '/upload/w_500,h_500,c_limit,pg_1,q_auto,f_auto/')
        : null;

    const specs = buildPreDownloadSpecs(note);
    const pageCount = Number(note?.pages) || 0;
    const secondaryMeta = [specs.clarityLabel, specs.sizeLabel].filter(Boolean).join(' · ');

    const ratingValues = note.ratings ? Object.values(note.ratings) : [];
    const avgRating = ratingValues.length ? (ratingValues.reduce((a, b) => a + b, 0) / ratingValues.length).toFixed(1) : 0;

    const handleConfirmDownload = async () => {
        if (!currentUser || isDownloading) return; // Guard: session expired or double-click in progress
        if (!currentUser.emailVerified) {
            setShowDownloadModal(false);
            navigate('/login?verify=1');
            return;
        }

        const isAdmin = isAdminUser(currentUser);
        const isAlreadyUnlocked = Boolean(
            isAdmin ||
            note.uploadedBy === currentUser.uid ||
            userProfile?.downloadHistory?.includes(note.id)
        );
        const cost = isAlreadyUnlocked ? 0 : (config?.downloadCost || 1);
        const credits = userProfile?.credits ?? 5;
        if (!isAlreadyUnlocked && credits < cost) {
            setShowDownloadModal(false);
            setShowCreditsModal(true);
            return;
        }

        setShowDownloadModal(false);
        setIsDownloading(true);
        try {
            if (!isAdmin) {
                const userRef = doc(db, 'users', currentUser.uid);
                await runTransaction(db, async (transaction) => {
                    const userSnap = await transaction.get(userRef);
                    if (!userSnap.exists()) {
                        throw new Error('PROFILE_NOT_READY');
                    }
                    const userData = userSnap.data();
                    const liveHistory = Array.isArray(userData.downloadHistory) ? userData.downloadHistory : [];
                    const alreadyPaid = note.uploadedBy === currentUser.uid || liveHistory.includes(note.id);
                    const liveCost = alreadyPaid ? 0 : (config?.downloadCost || 1);
                    const liveCredits = Number(userData.credits ?? 0);

                    if (!alreadyPaid && liveCredits < liveCost) {
                        throw new Error('INSUFFICIENT_CREDITS');
                    }

                    const userUpdates = {
                        downloadHistory: arrayUnion(note.id)
                    };
                    if (liveCost > 0) {
                        userUpdates.credits = increment(-liveCost);
                    }
                    transaction.update(userRef, userUpdates);
                });
            }

            await updateDoc(doc(db, 'notes', note.id), { downloadCount: increment(1) }).catch(() => {});
            downloadFile(note.fileURL, note.title);
        } catch (err) {
            if (err?.message === 'INSUFFICIENT_CREDITS') {
                setShowCreditsModal(true);
                return;
            }
            console.error('Download blocked because credit tracking failed:', err);
            setDownloadAlert({
                isOpen: true,
                title: 'Download Blocked',
                message: 'Could not verify your credit balance right now. Please check your connection and try again.'
            });
            return;
        } finally {
            setIsDownloading(false);
        }
    };

    const noteHref = note.slug ? `/notes/${note.slug}` : `/note/${note.id}`;

    return (
        <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ 
                duration: 0.25, 
                ease: [0.22, 1, 0.36, 1] 
            }}
            whileHover={{ y: -6, transition: { duration: 0.2 } }}
            whileTap={{ scale: 0.98 }}
            className="soft-card"
            style={{ overflow: 'hidden', display: 'flex', flexDirection: 'column', minWidth: 0, width: '100%', boxSizing: 'border-box' }}
        >
            <Link
                to={noteHref}
                {...createFastTouchNavProps(navigate, noteHref)}
                style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0, width: '100%', textDecoration: 'none', color: 'inherit' }}
            >
            {/* Thumbnail */}
            <div className="recessed-container" style={{
                height: compact ? '140px' : '176px',
                margin: compact ? '0.5rem 0.5rem 0' : '0.6rem 0.6rem 0',
                borderRadius: '14px',
                flexShrink: 0,
                padding: '0.5rem',
                position: 'relative',
                overflow: 'hidden',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
            }}>
                {!thumbLoaded && (
                    <motion.div 
                        exit={{ opacity: 0 }}
                        style={{ 
                            position: 'absolute', inset: '0.5rem', 
                            borderRadius: '10px',
                            background: 'linear-gradient(90deg, #f0f0f0 25%, #e0e0e0 50%, #f0f0f0 75%)',
                            backgroundSize: '200% 100%',
                            animation: 'shimmer 1.5s infinite linear',
                            zIndex: 1
                        }} 
                    />
                )}
                {pageCount > 0 && (
                    <span
                        className="note-card-page-badge"
                        title={`${pageCount} ${pageCount === 1 ? 'Page' : 'Pages'}`}
                        aria-label={`${pageCount} ${pageCount === 1 ? 'Page' : 'Pages'}`}
                        style={{
                            position: 'absolute',
                            top: compact ? '0.42rem' : '0.48rem',
                            right: compact ? '0.42rem' : '0.48rem',
                            zIndex: 2,
                            padding: compact ? '0.12rem 0.42rem' : '0.14rem 0.48rem',
                            borderRadius: '999px',
                            background: 'rgba(255, 255, 255, 0.92)',
                            border: '1px solid rgba(99, 102, 241, 0.16)',
                            boxShadow: '0 2px 6px rgba(15, 23, 42, 0.08)',
                            color: '#334155',
                            fontSize: compact ? '0.58rem' : '0.62rem',
                            fontWeight: 700,
                            letterSpacing: '0.02em',
                            lineHeight: 1.25,
                            pointerEvents: 'none',
                            fontVariantNumeric: 'tabular-nums'
                        }}
                    >
                        {pageCount}p
                    </span>
                )}
                <div className="paper-depth" style={{ position: 'relative', display: 'inline-block', transform: 'none', borderRadius: '2px', overflow: 'hidden' }}>
                    <motion.img 
                        initial={priority ? false : { opacity: 0 }}
                        animate={{ opacity: thumbLoaded || priority ? 1 : 0 }}
                        transition={{ duration: 0.4 }}
                        src={thumb(note.fileURL)} 
                        alt={note.title}
                        width={compact ? 98 : 132}
                        height={compact ? 124 : 160}
                        decoding="async"
                        fetchPriority={priority ? 'high' : undefined}
                        onLoad={() => setThumbLoaded(true)}
                        style={{
                            maxWidth: '100%', maxHeight: compact ? '124px' : '160px',
                            width: 'auto', height: 'auto',
                            display: 'block', objectFit: 'contain'
                        }} loading={priority ? 'eager' : 'lazy'} />
                </div>
            </div>

            {/* Content Area */}
            <div style={{
                padding: compact ? '0.45rem 0.6rem 0.35rem' : '0.55rem 0.75rem 0.4rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.28rem',
                flex: 1,
                minWidth: 0
            }}>
                {/* Single-line Meta Header: Subject Left, Icon-Only Status Badges Right */}
                <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center', justifyContent: 'space-between', minWidth: 0 }}>
                    <span
                        title={note.subject}
                        style={{
                            background: 'var(--primary)', color: '#fff',
                            padding: '0.16rem 0.5rem', borderRadius: '50px',
                            fontSize: '0.52rem', fontWeight: '700', letterSpacing: '0.45px',
                            whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                            minWidth: 0, flexShrink: 1, display: 'inline-block'
                        }}
                    >
                        {note.subject?.toUpperCase()}
                    </span>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', flexShrink: 0 }}>
                        <VerifiedBadge verified={Boolean(note.verified)} size={11} />
                        {note.downloadCount > 9 && (
                            <div style={{ 
                                display: 'flex', alignItems: 'center', justifyContent: 'center', 
                                width: '21px', height: '21px', borderRadius: '50%', 
                                background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.2)',
                                flexShrink: 0
                            }} title="Trending note">
                                <Flame size={11} fill="#f59e0b" color="#f59e0b" />
                            </div>
                        )}
                    </div>
                </div>

                {/* Title: Tight 1-2 lines without blank vertical void */}
                <h3 style={{
                    fontSize: compact ? '0.76rem' : '0.86rem',
                    fontWeight: '650', lineHeight: 1.25,
                    display: '-webkit-box', WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical', overflow: 'hidden',
                    overflowWrap: 'anywhere',
                    margin: 0
                }}>
                    {note.title}
                </h3>
            </div>
            </Link>

                {/* Compact Footer: Metadata strip + Get button on one tight row */}
                <div style={{
                    marginTop: 'auto',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '0.35rem',
                    minWidth: 0,
                    padding: compact ? '0.4rem 0.6rem 0.5rem' : '0.48rem 0.75rem 0.6rem',
                    borderTop: '1px solid rgba(0,0,0,0.04)'
                }}>
                    <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center', minWidth: 0, flex: 1, overflow: 'hidden', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '0.64rem', color: 'var(--text-muted)', fontWeight: '500', display: 'inline-flex', alignItems: 'center', gap: '3px', whiteSpace: 'nowrap' }}>
                            <Clock size={10} /> {note.createdAt?.toDate ? note.createdAt.toDate().toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : 'Just now'}
                        </span>
                        {secondaryMeta && (
                            <span
                                title={secondaryMeta}
                                style={{
                                    fontSize: '0.62rem',
                                    fontWeight: 700,
                                    color: specs.clarityMode === 'searchable' ? '#047857' : specs.clarityMode === 'scanned' ? '#b45309' : 'var(--text-muted)',
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    maxWidth: '95px'
                                }}
                            >
                                • {secondaryMeta}
                            </span>
                        )}
                        {avgRating > 0 && (
                            <span style={{ fontSize: '0.64rem', color: '#f59e0b', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '2px', whiteSpace: 'nowrap' }} title="Average Rating">
                                <Star size={10} fill="currentColor" /> {avgRating}
                            </span>
                        )}
                    </div>
                    <button
                        type="button"
                        onClick={() => setShowDownloadModal(true)}
                        className="btn-pill btn-dark"
                        style={{ padding: '0.28rem 0.65rem', fontSize: '0.64rem', gap: '3px', flexShrink: 0 }}
                    >
                        <Download size={11} /> Get
                    </button>
                </div>

            {currentUser ? (
                <ConfirmModal
                    isOpen={showDownloadModal}
                    title="Download PDF?"
                    message={`Ready to download "${note.title}"?`}
                    confirmText="Download Now"
                    onConfirm={handleConfirmDownload}
                    onCancel={() => setShowDownloadModal(false)}
                    type="success"
                />
            ) : (
                <ConfirmModal
                    isOpen={showDownloadModal}
                    title="Authentication Required"
                    message="👉 Login to download this file"
                    confirmText="Login Now"
                    cancelText="Cancel"
                    onConfirm={() => navigate('/login')}
                    onCancel={() => setShowDownloadModal(false)}
                    type="warning"
                />
            )}
            <ConfirmModal
                isOpen={showCreditsModal}
                title="Community Reciprocity"
                message="You're out of download credits! Share your knowledge to unlock premium access. Each upload grants +5 free downloads!"
                confirmText="Upload Notes"
                cancelText="Not right now"
                onConfirm={() => navigate('/upload')}
                onCancel={() => setShowCreditsModal(false)}
                type="warning"
            />
            <AlertModal
                isOpen={downloadAlert.isOpen}
                title={downloadAlert.title}
                message={downloadAlert.message}
                type="error"
                onConfirm={() => setDownloadAlert({ isOpen: false, title: '', message: '' })}
            />
        </motion.div>
    );
};

export default NoteCard;
