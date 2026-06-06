import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useConfig } from '../context/ConfigContext';
import { Zap, Upload, Download, ArrowLeft, Trophy, Star, Clock, MessageSquare } from 'lucide-react';
import { motion } from 'framer-motion';
import { collection, query, where, getDocs, documentId } from 'firebase/firestore';
import { db } from '../services/firebase';

const ManageCredits = () => {
    const { userProfile, currentUser } = useAuth();
    const navigate = useNavigate();
    const { siteName } = useConfig();
    const [animateValue, setAnimateValue] = useState(0);
    const [history, setHistory] = useState([]);
    const [loadingHistory, setLoadingHistory] = useState(true);
    const [activityFilter, setActivityFilter] = useState('all');

    const currentCredits = userProfile?.credits ?? 0;

    useEffect(() => {
        let start = 0;
        const duration = 900;
        const end = currentCredits;
        if (start === end) { setAnimateValue(end); return; }

        let startTimestamp = null;
        let animationFrameId;

        const step = (timestamp) => {
            if (!startTimestamp) startTimestamp = timestamp;
            const progress = Math.min((timestamp - startTimestamp) / duration, 1);
            setAnimateValue(Math.floor(progress * (end - start) + start));
            if (progress < 1) {
                animationFrameId = window.requestAnimationFrame(step);
            }
        };
        animationFrameId = window.requestAnimationFrame(step);

        return () => window.cancelAnimationFrame(animationFrameId);
    }, [currentCredits]);

    useEffect(() => {
        let isMounted = true;
        const fetchHistory = async () => {
            if (!currentUser?.uid) return;
            if (isMounted) setLoadingHistory(true);

            try {
                let tempHistory = [];

                // 1. Initial Signup Bonus
                if (userProfile?.createdAt) {
                    tempHistory.push({
                        id: 'signup',
                        type: 'signup',
                        title: 'Welcome Bonus',
                        amount: '+5',
                        color: '#10b981',
                        icon: <Trophy size={16} color="#10b981" />,
                        date: userProfile.createdAt.toDate ? userProfile.createdAt.toDate() : new Date(userProfile.createdAt)
                    });
                }

                // 2. Fetch Uploads
                const qUploads = query(collection(db, 'notes'), where('uploadedBy', '==', currentUser.uid));
                const snapUploads = await getDocs(qUploads);
                snapUploads.docs.forEach(doc => {
                    const data = doc.data();
                    if (data.createdAt) {
                        tempHistory.push({
                            id: `up_${doc.id}`,
                            type: 'upload',
                            title: `Uploaded: ${data.title}`,
                            amount: '+5',
                            color: '#10b981',
                            icon: <Upload size={16} color="#10b981" />,
                            date: data.createdAt.toDate ? data.createdAt.toDate() : new Date(data.createdAt)
                        });
                    }
                });

                // 3. Fetch Downloads
                const dlHistory = userProfile?.downloadHistory || [];
                if (dlHistory.length > 0) {
                    // chunk into 10s (Firestore 'in' limit)
                    const downloadPromises = [];
                    for (let i = 0; i < dlHistory.length; i += 10) {
                        const chunk = dlHistory.slice(i, i + 10);
                        const qDownloads = query(collection(db, 'notes'), where(documentId(), 'in', chunk));
                        downloadPromises.push(getDocs(qDownloads));
                    }
                    const downloadSnaps = await Promise.all(downloadPromises);
                    downloadSnaps.forEach(snap => {
                        snap.docs.forEach(doc => {
                            const data = doc.data();
                            tempHistory.push({
                                id: `dl_${doc.id}`,
                                type: 'download',
                                title: `Downloaded: ${data.title}`,
                                amount: '-1',
                                color: '#ef4444',
                                icon: <Download size={16} color="#ef4444" />,
                                date: data.createdAt ? (data.createdAt.toDate ? data.createdAt.toDate() : new Date(data.createdAt)) : new Date(0)
                            });
                        });
                    });
                }

                // Sort by date descending
                tempHistory.sort((a, b) => b.date - a.date);
                if (isMounted) setHistory(tempHistory);
            } catch (err) {
                console.error("Failed to fetch history", err);
            } finally {
                if (isMounted) setLoadingHistory(false);
            }
        };

        fetchHistory();
        return () => { isMounted = false; };
    }, [currentUser, userProfile]);

    const filteredHistory = history.filter(item => {
        if (activityFilter === 'earn') return item.amount.startsWith('+');
        if (activityFilter === 'spend') return item.amount.startsWith('-');
        return true;
    });

    return (
        <div className="manage-credits-wrapper">
            <style>{`
                .manage-credits-wrapper {
                    max-width: 100%;
                    margin: 0 auto;
                    padding: 0 2.5rem 4rem;
                }
                .sticky-credits-header {
                    position: sticky;
                    top: 0;
                    background: rgba(255, 255, 255, 0.85);
                    backdrop-filter: blur(18px);
                    -webkit-backdrop-filter: blur(18px);
                    z-index: 100;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    border-bottom: 1px solid rgba(0, 0, 0, 0.06);
                    padding-top: 1.5rem;
                    padding-bottom: 0.75rem;
                    margin-bottom: 1.5rem;
                    margin-left: -2.5rem;
                    margin-right: -2.5rem;
                    padding-left: 2.5rem;
                    padding-right: 2.5rem;
                }
                .header-left-group {
                    display: flex;
                    align-items: center;
                    gap: 1rem;
                }
                .credit-header-back-btn {
                    width: 36px;
                    height: 36px;
                    border-radius: 50%;
                    background: white;
                    border: 1px solid rgba(255,255,255,0.9);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    color: var(--text-main);
                    transition: all 0.2s ease;
                    box-shadow: 2px 2px 6px rgba(163, 177, 198, 0.25), -2px -2px 6px rgba(255, 255, 255, 0.9);
                }
                .credit-header-back-btn:hover {
                    transform: translateX(-2px);
                    box-shadow: 3px 3px 8px rgba(163, 177, 198, 0.35), -3px -3px 8px rgba(255, 255, 255, 0.9);
                }
                .credit-header-back-btn:active {
                    box-shadow: inset 2px 2px 5px rgba(163, 177, 198, 0.3), inset -2px -2px 5px rgba(255, 255, 255, 0.9);
                }
                .credit-header-title {
                    font-size: 1.15rem;
                    font-weight: 900;
                    letter-spacing: -0.4px;
                    color: var(--text-main);
                    margin: 0;
                    line-height: 1.2;
                }
                .credits-hero-card {
                    background: linear-gradient(135deg, #18181b 0%, #27272a 50%, #09090b 100%);
                    border-radius: 24px;
                    padding: 2rem 2.5rem;
                    color: white;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    box-shadow: 8px 8px 24px rgba(163, 177, 198, 0.3), -8px -8px 24px rgba(255, 255, 255, 0.9);
                    border: 1px solid rgba(251, 191, 36, 0.15);
                    position: relative;
                    overflow: hidden;
                    margin-bottom: 2.5rem;
                }
                .credits-hero-card::before {
                    content: '';
                    position: absolute;
                    top: -50%;
                    left: -10%;
                    width: 300px;
                    height: 300px;
                    background: radial-gradient(circle, rgba(251, 191, 36, 0.12) 0%, transparent 70%);
                    pointer-events: none;
                }
                .credits-hero-card::after {
                    content: '';
                    position: absolute;
                    bottom: -50%;
                    right: -10%;
                    width: 300px;
                    height: 300px;
                    background: radial-gradient(circle, rgba(245, 158, 11, 0.08) 0%, transparent 70%);
                    pointer-events: none;
                }
                .hero-balance-section {
                    display: flex;
                    align-items: center;
                    gap: 1.5rem;
                    z-index: 2;
                }
                .zap-glow-container {
                    background: linear-gradient(135deg, #fffbeb 0%, #fef3c7 50%, #f59e0b 100%);
                    border: 2px solid #fbbf24;
                    width: 52px;
                    height: 52px;
                    border-radius: 50%;
                    box-shadow: 0 0 20px rgba(245, 158, 11, 0.4), inset 2px 2px 6px rgba(255, 255, 255, 0.8);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    animation: pulseGlow 2.5s infinite ease-in-out;
                    flex-shrink: 0;
                }
                @keyframes pulseGlow {
                    0%, 100% {
                        box-shadow: 0 0 15px rgba(245, 158, 11, 0.4);
                        transform: scale(1);
                    }
                    50% {
                        box-shadow: 0 0 28px rgba(245, 158, 11, 0.65);
                        transform: scale(1.05);
                    }
                }
                .balance-info {
                    display: flex;
                    flex-direction: column;
                }
                .balance-number {
                    font-size: 3.5rem;
                    font-weight: 900;
                    line-height: 1;
                    letter-spacing: -1px;
                    background: linear-gradient(to right, #ffe082, #f59e0b);
                    -webkit-background-clip: text;
                    -webkit-text-fill-color: transparent;
                }
                .balance-label {
                    font-size: 0.85rem;
                    color: #d1d5db;
                    font-weight: 700;
                    letter-spacing: 0.8px;
                    text-transform: uppercase;
                    margin-top: 0.4rem;
                }
                .hero-stats-section {
                    display: flex;
                    gap: 1.5rem;
                    z-index: 2;
                }
                .stat-pill {
                    background: rgba(0, 0, 0, 0.25);
                    border: 1px solid rgba(255, 255, 255, 0.05);
                    border-radius: 18px;
                    padding: 0.85rem 1.5rem;
                    text-align: center;
                    min-width: 125px;
                    box-shadow: inset 3px 3px 6px rgba(0,0,0,0.3), inset -3px -3px 6px rgba(255,255,255,0.05);
                    transition: all 0.3s ease;
                }
                .stat-pill:hover {
                    background: rgba(0, 0, 0, 0.35);
                    transform: translateY(-2px);
                }
                .earn-pill .stat-val {
                    color: #34d399;
                }
                .spend-pill .stat-val {
                    color: #a5b4fc;
                }
                .stat-val {
                    font-size: 1.75rem;
                    font-weight: 900;
                    line-height: 1;
                }
                .stat-lbl {
                    font-size: 0.72rem;
                    color: #d1d5db;
                    font-weight: 600;
                    margin-top: 0.25rem;
                    letter-spacing: 0.2px;
                }
                .manage-credits-grid {
                    display: grid;
                    grid-template-columns: 1.15fr 0.85fr;
                    gap: 2.5rem;
                    align-items: start;
                }
                .guide-card {
                    background: #f8fafc;
                    border-radius: 24px;
                    box-shadow: inset 6px 6px 14px rgba(163, 177, 198, 0.4), inset -6px -6px 14px rgba(255, 255, 255, 0.8);
                    border: 1px solid rgba(255,255,255,0.6);
                    padding: 1.75rem;
                    display: flex;
                    flex-direction: column;
                    gap: 1.25rem;
                }
                .guide-card-header {
                    display: flex;
                    align-items: center;
                    gap: 0.75rem;
                    padding-bottom: 0.75rem;
                }
                .guide-icon-wrapper {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    width: 36px;
                    height: 36px;
                    border-radius: 12px;
                    background: white;
                    box-shadow: 2px 2px 6px rgba(163, 177, 198, 0.2), -2px -2px 6px rgba(255, 255, 255, 0.9);
                    border: 1px solid rgba(255,255,255,0.8);
                }
                .guide-card-title {
                    font-size: 1rem;
                    font-weight: 800;
                    color: var(--text-main);
                    margin: 0;
                }
                .guide-list {
                    list-style: none;
                    padding: 0;
                    margin: 0;
                    display: flex;
                    flex-direction: column;
                    gap: 0.85rem;
                }
                .guide-item {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    padding: 0.85rem 1.15rem;
                    background: white;
                    border-radius: 16px;
                    box-shadow: 4px 4px 10px rgba(163, 177, 198, 0.25), -4px -4px 10px rgba(255, 255, 255, 0.9);
                    border: 1px solid rgba(255,255,255,0.8);
                    transition: all 0.25s ease;
                }
                .guide-item:hover {
                    transform: translateY(-2px);
                    box-shadow: 6px 6px 14px rgba(163, 177, 198, 0.35), -6px -6px 14px rgba(255, 255, 255, 0.9);
                }
                .guide-item-left {
                    display: flex;
                    align-items: center;
                    gap: 0.75rem;
                }
                .item-icon-circle {
                    width: 32px;
                    height: 32px;
                    border-radius: 50%;
                    background: #f8fafc;
                    box-shadow: inset 2px 2px 5px rgba(163, 177, 198, 0.35), inset -2px -2px 5px rgba(255, 255, 255, 0.8);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    flex-shrink: 0;
                }
                .item-text {
                    display: flex;
                    flex-direction: column;
                }
                .item-title {
                    font-weight: 800;
                    font-size: 0.85rem;
                    color: var(--text-main);
                    margin: 0;
                }
                .item-desc {
                    font-size: 0.72rem;
                    color: var(--text-muted);
                    margin: 0;
                    margin-top: 0.1rem;
                }
                .reward-badge {
                    padding: 0.35rem 0.7rem;
                    border-radius: 8px;
                    font-weight: 900;
                    font-size: 0.75rem;
                    flex-shrink: 0;
                    border: 1px solid rgba(255,255,255,0.8);
                }
                .activity-tabs {
                    display: flex;
                    gap: 0.35rem;
                    background: #e2e8f0;
                    padding: 0.3rem;
                    border-radius: 12px;
                    margin-bottom: 0.25rem;
                    box-shadow: inset 3px 3px 6px rgba(163, 177, 198, 0.4), inset -3px -3px 6px rgba(255, 255, 255, 0.8);
                }
                .activity-tab-btn {
                    flex: 1;
                    padding: 0.5rem 0.75rem;
                    border: none;
                    background: transparent;
                    font-size: 0.75rem;
                    font-weight: 800;
                    color: var(--text-muted);
                    border-radius: 8px;
                    cursor: pointer;
                    transition: all 0.2s ease;
                }
                .activity-tab-btn:hover {
                    color: var(--text-main);
                }
                .activity-tab-btn.active {
                    background: white;
                    color: var(--primary-accent);
                    box-shadow: 2px 2px 6px rgba(163, 177, 198, 0.25), -2px -2px 6px rgba(255, 255, 255, 0.9);
                }
                .activity-list-container {
                    flex: 1;
                    overflow-y: auto;
                    max-height: 400px;
                    padding-right: 0.25rem;
                }
                .credits-cost-box {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    background: #f8fafc;
                    padding: 0.65rem 1rem;
                    border-radius: 12px;
                    box-shadow: inset 3px 3px 6px rgba(163, 177, 198, 0.4), inset -3px -3px 6px rgba(255, 255, 255, 0.8);
                    border: 1px solid rgba(255, 255, 255, 0.5);
                }
                .activity-loading {
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    padding: 3rem 1rem;
                    gap: 0.75rem;
                    color: var(--text-muted);
                    font-size: 0.85rem;
                    font-weight: 600;
                }
                .spinner-ring {
                    width: 24px;
                    height: 24px;
                    border: 2px solid rgba(16, 185, 129, 0.15);
                    border-top-color: #10b981;
                    border-radius: 50%;
                    animation: spin 1s linear infinite;
                }
                .activity-empty {
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    text-align: center;
                    padding: 3rem 1.5rem;
                    background: white;
                    border-radius: 16px;
                    border: 1px solid rgba(0,0,0,0.02);
                    box-shadow: 4px 4px 10px rgba(163, 177, 198, 0.25), -4px -4px 10px rgba(255, 255, 255, 0.9);
                }
                .activity-empty h4 {
                    font-weight: 800;
                    font-size: 0.88rem;
                    color: var(--text-main);
                    margin: 0.75rem 0 0.25rem;
                }
                .activity-empty p {
                    font-size: 0.75rem;
                    color: var(--text-muted);
                    margin: 0;
                    max-width: 200px;
                    line-height: 1.4;
                }

                @media (max-width: 991px) {
                    .manage-credits-grid {
                        grid-template-columns: 1fr;
                        gap: 1.5rem;
                    }
                    .credits-hero-card {
                        flex-direction: column;
                        gap: 1.5rem;
                        align-items: flex-start;
                        padding: 1.75rem;
                    }
                    .hero-stats-section {
                        width: 100%;
                        justify-content: flex-start;
                    }
                    .stat-pill {
                        flex: 1;
                        min-width: 0;
                    }
                    .sticky-credits-header {
                        position: sticky;
                        top: 0;
                        background: rgba(255, 255, 255, 0.85);
                        backdrop-filter: blur(18px);
                        -webkit-backdrop-filter: blur(18px);
                        z-index: 100;
                        margin-bottom: 0px;
                        padding-top: 0.75rem;
                        padding-bottom: 0.5rem;
                        border-bottom: 1px solid rgba(0, 0, 0, 0.06);
                        margin-left: -1rem;
                        margin-right: -1rem;
                        padding-left: 1rem;
                        padding-right: 1rem;
                    }
                    .credit-header-title {
                        font-size: 1rem;
                    }
                    .manage-credits-wrapper {
                        padding: 0px 1rem 4rem;
                    }
                }
            `}</style>

            {/* Sticky Header */}
            <div className="sticky-credits-header">
                <div className="header-left-group">
                    <button
                        onClick={() => navigate(-1)}
                        className="credit-header-back-btn"
                        title="Go back"
                    >
                        <ArrowLeft size={18} strokeWidth={2.5} />
                    </button>
                    <h1 className="credit-header-title">Credit Management</h1>
                </div>
            </div>

            {/* Compact Hero Card */}
            <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.35 }}
                className="credits-hero-card"
            >
                <div className="hero-balance-section">
                    <div className="zap-glow-container">
                        <Zap size={24} color="#d97706" fill="#d97706" style={{ filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.15))' }} />
                    </div>
                    <div className="balance-info">
                        <span className="balance-number">{animateValue}</span>
                        <span className="balance-label">Available Credits</span>
                    </div>
                </div>
                
                <div className="hero-stats-section">
                    <div className="stat-pill earn-pill">
                        <div className="stat-val">{userProfile?.uploadCount || 0}</div>
                        <div className="stat-lbl">Uploaded</div>
                    </div>
                    <div className="stat-pill spend-pill">
                        <div className="stat-val">{userProfile?.downloadHistory?.length || 0}</div>
                        <div className="stat-lbl">Downloads</div>
                    </div>
                </div>
            </motion.div>

            {/* Main Content Grid */}
            <div className="manage-credits-grid">
                {/* Left Column: Ways to Earn & Using Credits */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                    {/* Ways to Earn */}
                    <motion.div
                        initial={{ opacity: 0, y: 16 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.4, delay: 0.1 }}
                        className="guide-card"
                    >
                        <div className="guide-card-header">
                            <div className="guide-icon-wrapper" style={{ background: '#ecfdf5' }}>
                                <Trophy size={18} color="#10b981" />
                            </div>
                            <h3 className="guide-card-title">Ways to Earn</h3>
                        </div>

                        <ul className="guide-list">
                            {[
                                { icon: <Upload size={15} color="#10b981" />, title: 'Upload Quality Notes', desc: 'Share your material with the community.', reward: '+5' },
                                { icon: <Star size={15} color="#f59e0b" />, title: 'Consistent Quality', desc: 'Earn when your notes are highly rated.', reward: 'Bonus' },
                            ].map((item, idx) => (
                                <li key={idx} className="guide-item">
                                    <div className="guide-item-left">
                                        <div className="item-icon-circle">
                                            {item.icon}
                                        </div>
                                        <div className="item-text">
                                            <h4 className="item-title">{item.title}</h4>
                                            <span className="item-desc">{item.desc}</span>
                                        </div>
                                    </div>
                                    <div 
                                        className="reward-badge"
                                        style={{ 
                                            background: '#ecfdf5', 
                                            color: '#10b981',
                                            boxShadow: '0 2px 4px rgba(16,185,129,0.1)'
                                        }}
                                    >
                                        {item.reward}
                                    </div>
                                </li>
                            ))}
                        </ul>
                    </motion.div>

                    {/* Using Credits */}
                    <motion.div
                        initial={{ opacity: 0, y: 16 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.4, delay: 0.2 }}
                        className="guide-card"
                    >
                        <div className="guide-card-header">
                            <div className="guide-icon-wrapper" style={{ background: '#eef2ff' }}>
                                <Download size={18} color="#6366f1" />
                            </div>
                            <h3 className="guide-card-title">Using Credits</h3>
                        </div>

                        <div className="guide-item" style={{ flexDirection: 'column', gap: '1rem', alignItems: 'stretch' }}>
                            <div className="guide-item-left" style={{ alignItems: 'flex-start' }}>
                                <div className="item-icon-circle" style={{ marginTop: '0.15rem' }}>
                                    <Download size={16} color="#6366f1" />
                                </div>
                                <div className="item-text">
                                    <h4 className="item-title" style={{ fontSize: '0.9rem' }}>Download Premium Notes</h4>
                                    <span className="item-desc" style={{ fontSize: '0.75rem', lineHeight: 1.5, marginTop: '0.2rem' }}>
                                        Spend credits to unlock high-quality academic materials shared by top students.
                                    </span>
                                </div>
                            </div>

                            <div className="credits-cost-box">
                                <span style={{ fontWeight: '700', color: 'var(--text-muted)', fontSize: '0.8rem' }}>Cost per download</span>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#ef4444', fontWeight: '900', fontSize: '0.88rem' }}>
                                    <Zap size={14} fill="currentColor" /> -1 Credit
                                </div>
                            </div>
                        </div>
                    </motion.div>
                </div>

                {/* Right Column: Credit History */}
                <motion.div
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4, delay: 0.3 }}
                >
                    <div className="guide-card" style={{ height: '100%', minHeight: '450px' }}>
                        <div className="guide-card-header" style={{ justifyContent: 'space-between', borderBottom: 'none', paddingBottom: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                <div className="guide-icon-wrapper" style={{ background: '#f1f5f9' }}>
                                    <Clock size={18} color="#475569" />
                                </div>
                                <h3 className="guide-card-title">Recent Activity</h3>
                            </div>
                        </div>

                        {/* Activity Filter Tabs */}
                        <div className="activity-tabs">
                            <button 
                                onClick={() => setActivityFilter('all')} 
                                className={`activity-tab-btn ${activityFilter === 'all' ? 'active' : ''}`}
                            >
                                All
                            </button>
                            <button 
                                onClick={() => setActivityFilter('earn')} 
                                className={`activity-tab-btn ${activityFilter === 'earn' ? 'active' : ''}`}
                            >
                                Earned
                            </button>
                            <button 
                                onClick={() => setActivityFilter('spend')} 
                                className={`activity-tab-btn ${activityFilter === 'spend' ? 'active' : ''}`}
                            >
                                Spent
                            </button>
                        </div>

                        {loadingHistory ? (
                            <div className="activity-loading">
                                <div className="spinner-ring" />
                                <span>Loading history...</span>
                            </div>
                        ) : filteredHistory.length === 0 ? (
                            <div className="activity-empty">
                                <MessageSquare size={32} color="var(--text-muted)" opacity={0.25} style={{ marginBottom: '0.5rem' }} />
                                <h4>No transactions found</h4>
                                <p>Transactions relating to your notes uploads or downloads will appear here.</p>
                            </div>
                        ) : (
                            <div className="activity-list-container custom-scrollbar">
                                <ul className="guide-list">
                                    {filteredHistory.map((item) => (
                                        <li key={item.id} className="guide-item">
                                            <div className="guide-item-left">
                                                <div className="item-icon-circle">
                                                    {item.icon}
                                                </div>
                                                <div className="item-text">
                                                    <h4 className="item-title">{item.title}</h4>
                                                    <span className="item-desc">
                                                        {item.date ? item.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Unknown Date'}
                                                    </span>
                                                </div>
                                            </div>
                                            <div 
                                                className="reward-badge" 
                                                style={{ 
                                                    background: item.amount.startsWith('+') ? '#ecfdf5' : '#fef2f2',
                                                    color: item.color,
                                                    boxShadow: `0 2px 6px ${item.color}15`
                                                }}
                                            >
                                                {item.amount}
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}
                    </div>
                </motion.div>
            </div>
        </div>
    );
};

export default ManageCredits;
