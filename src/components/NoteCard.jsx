import React, { useState } from 'react';
import { updateDoc, doc, increment, setDoc, arrayUnion } from 'firebase/firestore';
import { db } from '../services/firebase';
import { Download, Clock, Star, Flame, Search } from 'lucide-react';
import { motion } from 'framer-motion';
import { useNavigate, Link } from 'react-router-dom';
import { useConfig } from '../context/ConfigContext';
import { useAuth } from '../context/AuthContext';
import { ConfirmModal } from './Feedback';
import VerifiedBadge from './VerifiedBadge';
import { downloadFile } from '../services/download';
import { buildPreDownloadSpecs } from '../utils/pdfMetadata';

const NoteCard = ({ note, compact = false }) => {
    const navigate = useNavigate();
    const { currentUser, userProfile } = useAuth();
    const config = useConfig();
    const [showDownloadModal, setShowDownloadModal] = useState(false);
    const [showCreditsModal, setShowCreditsModal] = useState(false);
    const [thumbLoaded, setThumbLoaded] = useState(false);

    const thumb = (url) => url
        ? url.replace('.pdf', '.jpg').replace('/upload/', '/upload/w_500,h_500,c_limit,pg_1,q_auto,f_auto/')
        : null;

    const specs = buildPreDownloadSpecs(note);

    const ratingValues = note.ratings ? Object.values(note.ratings) : [];
    const avgRating = ratingValues.length ? (ratingValues.reduce((a, b) => a + b, 0) / ratingValues.length).toFixed(1) : 0;

    const handleConfirmDownload = async () => {
        if (!currentUser) return; // Guard: session may have expired between modal open and confirm
        const cost = config?.downloadCost || 1;
        const credits = userProfile?.credits ?? 5;
        if (currentUser.email !== 'mrsipun476@gmail.com' && credits < cost) {
            setShowDownloadModal(false);
            setShowCreditsModal(true);
            return;
        }

        setShowDownloadModal(false);
        try {
            await updateDoc(doc(db, 'notes', note.id), { downloadCount: increment(1) });
            await setDoc(doc(db, 'users', currentUser.uid), {
                downloadHistory: arrayUnion(note.id),
                credits: increment(-cost)
            }, { merge: true });
        } catch { }
        downloadFile(note.fileURL, note.title);
    };

    const noteHref = note.slug ? `/notes/${note.slug}` : `/note/${note.id}`;

    return (
        <motion.a
            href={noteHref}
            onClick={(e) => { e.preventDefault(); navigate(noteHref); }}
            layout
            initial={{ opacity: 0, scale: 0.85, y: 30 }}
            whileInView={{ opacity: 1, scale: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ 
                duration: 0.5, 
                ease: [0.22, 1, 0.36, 1] 
            }}
            whileHover={{ y: -8, transition: { duration: 0.2 } }}
            whileTap={{ scale: 0.96 }}
            className="soft-card"
            style={{ cursor: 'pointer', overflow: 'hidden', display: 'flex', flexDirection: 'column', textDecoration: 'none', color: 'inherit' }}
        >
            {/* Thumbnail */}
            <div className="recessed-container" style={{
                height: compact ? '160px' : '230px',
                margin: '0.75rem 0.75rem 0',
                borderRadius: '18px',
                flexShrink: 0,
                padding: '0.75rem',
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
                            position: 'absolute', inset: '0.75rem', 
                            borderRadius: '12px',
                            background: 'linear-gradient(90deg, #f0f0f0 25%, #e0e0e0 50%, #f0f0f0 75%)',
                            backgroundSize: '200% 100%',
                            animation: 'shimmer 1.5s infinite linear',
                            zIndex: 1
                        }} 
                    />
                )}
                <div className="paper-depth" style={{ position: 'relative', display: 'inline-block', transform: 'none', borderRadius: '2px', overflow: 'hidden' }}>
                    <motion.img 
                        initial={{ opacity: 0 }}
                        animate={{ opacity: thumbLoaded ? 1 : 0 }}
                        transition={{ duration: 0.4 }}
                        src={thumb(note.fileURL)} 
                        alt={note.title}
                        onLoad={() => setThumbLoaded(true)}
                        style={{
                            maxWidth: '100%', maxHeight: compact ? '140px' : '210px',
                            display: 'block', objectFit: 'contain'
                        }} loading="lazy" />
                </div>
            </div>

            {/* Content Area */}
            <div style={{
                padding: compact ? '0.4rem 0.75rem 0.75rem' : '0.85rem 1rem 1rem',
                display: 'flex',
                flexDirection: 'column',
                flex: 1 // Takes up remaining space to push footer down
            }}>
                {/* Meta Row: Subject & Badges */}
                <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', marginBottom: '0.4rem' }}>
                    <span style={{
                        background: 'var(--primary)', color: '#fff',
                        padding: '0.2rem 0.6rem', borderRadius: '50px',
                        fontSize: '0.52rem', fontWeight: '700', letterSpacing: '0.5px',
                        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                        maxWidth: '120px', display: 'inline-block'
                    }}>
                        {note.subject?.toUpperCase()}
                    </span>
                    {note.verified && (
                        <div style={{ 
                            display: 'flex', alignItems: 'center', justifyContent: 'center', 
                            width: '22px', height: '22px', borderRadius: '50%', 
                            background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.2)',
                            flexShrink: 0
                        }}>
                            <VerifiedBadge size={12} />
                        </div>
                    )}
                    {note.downloadCount > 9 && (
                        <div style={{ 
                            display: 'flex', alignItems: 'center', justifyContent: 'center', 
                            width: '22px', height: '22px', borderRadius: '50%', 
                            background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.2)',
                            flexShrink: 0
                        }} title="🔥 Trending">
                            <Flame size={12} fill="#f59e0b" color="#f59e0b" />
                        </div>
                    )}

                </div>

                {/* Title: Pushes footer down but stays consistent */}
                <h3 style={{
                    fontSize: compact ? '0.8rem' : '0.9rem',
                    fontWeight: '600', lineHeight: 1.3,
                    minHeight: '2.6em', // Reserve space for 2 lines
                    display: '-webkit-box', WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical', overflow: 'hidden',
                    margin: '0.1rem 0'
                }}>
                    {note.title}
                </h3>

                {specs.summaryLine && (
                    <div style={{
                        fontSize: '0.62rem',
                        fontWeight: 700,
                        color: specs.clarityMode === 'searchable' ? '#047857' : specs.clarityMode === 'scanned' ? '#b45309' : 'var(--text-muted)',
                        marginTop: '0.2rem',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                    }}>
                        {specs.summaryLine}
                    </div>
                )}

                {/* Footer: Date & Download - Pinned to bottom */}
                <div style={{
                    marginTop: 'auto',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    paddingTop: '0.75rem',
                    borderTop: '1px solid rgba(0,0,0,0.03)' // Subtle separator for card balance
                }}>
                    <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
                        <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: '500', display: 'flex', alignItems: 'center', gap: '3px' }}>
                            <Clock size={11} /> {note.createdAt?.toDate ? note.createdAt.toDate().toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : 'Just now'}
                        </span>
                        {avgRating > 0 && (
                            <span style={{ fontSize: '0.65rem', color: '#f59e0b', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '3px' }} title="Average Rating">
                                <Star size={11} fill="currentColor" /> {avgRating}
                            </span>
                        )}
                    </div>
                    <button
                        onClick={(e) => { e.stopPropagation(); setShowDownloadModal(true); }}
                        className="btn-pill btn-dark"
                        style={{ padding: '0.3rem 0.7rem', fontSize: '0.65rem', gap: '3px' }}
                    >
                        <Download size={12} /> Get
                    </button>
                </div>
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
        </motion.a>
    );
};

export default NoteCard;
