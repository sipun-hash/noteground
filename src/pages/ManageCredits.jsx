import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useConfig } from '../context/ConfigContext';
import { Zap, Upload, Download, ArrowLeft, Trophy, Award, Clock, MessageSquare, HelpCircle, ChevronRight } from 'lucide-react';
import { motion } from 'framer-motion';
import { collection, query, where, getDocs, documentId } from 'firebase/firestore';
import { db } from '../services/firebase';
import SEO from '../components/SEO';
import { getCreditSystemGuide } from '../utils/creditRules';

const ManageCredits = () => {
    const { userProfile, currentUser } = useAuth();
    const navigate = useNavigate();
    const { creditsPerUpload = 5, downloadCost = 1 } = useConfig();
    const creditGuide = getCreditSystemGuide({ creditsPerUpload, downloadCost });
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
                        icon: <Trophy size={15} color="#10b981" />,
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
                            amount: `+${data.rewardCredits ?? creditsPerUpload}`,
                            color: '#10b981',
                            icon: <Upload size={15} color="#10b981" />,
                            date: data.createdAt.toDate ? data.createdAt.toDate() : new Date(data.createdAt)
                        });
                    }
                });

                // 3. Fetch Downloads
                const dlHistory = userProfile?.downloadHistory || [];
                if (dlHistory.length > 0) {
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
                                amount: `-${downloadCost}`,
                                color: '#ef4444',
                                icon: <Download size={15} color="#ef4444" />,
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
    }, [currentUser, userProfile, creditsPerUpload, downloadCost]);

    const filteredHistory = history.filter(item => {
        if (activityFilter === 'earn') return item.amount.startsWith('+');
        if (activityFilter === 'spend') return item.amount.startsWith('-');
        return true;
    });

    return (
        <div className="manage-credits-wrapper">
            <SEO title="Manage Credits" description="Check your download credits balance, earn more credits by sharing academic resources, and review your transaction history." noindex={true} />
            <style>{`
                .manage-credits-wrapper {
                    width: 100%;
                    max-width: 100%;
                    margin: 0;
                    padding: 0 2rem 3rem;
                    box-sizing: border-box;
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
                    border-bottom: 1px solid rgba(0, 0, 0, 0.05);
                    padding: 0.85rem 2rem;
                    margin: 0 -2rem 1.35rem -2rem;
                }
                .header-left-group {
                    display: flex;
                    align-items: center;
                    gap: 0.75rem;
                }
                .credit-header-back-btn {
                    width: 32px;
                    height: 32px;
                    border-radius: 50%;
                    background: white;
                    border: 1px solid rgba(255, 255, 255, 0.9);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    color: var(--text-main);
                    transition: all 0.2s ease;
                    box-shadow: 2px 2px 5px rgba(163, 177, 198, 0.25), -2px -2px 5px rgba(255, 255, 255, 0.9);
                }
                .credit-header-back-btn:hover {
                    transform: translateX(-2px);
                }
                .credit-header-back-btn:active {
                    box-shadow: inset 2px 2px 4px rgba(163, 177, 198, 0.3), inset -2px -2px 4px rgba(255, 255, 255, 0.9);
                }
                .credit-header-title {
                    font-size: 1.05rem;
                    font-weight: 650;
                    letter-spacing: -0.3px;
                    color: var(--text-main);
                    margin: 0;
                    line-height: 1.2;
                }

                /* Compact Hero Card */
                .credits-hero-card {
                    background: linear-gradient(135deg, #18181b 0%, #27272a 50%, #09090b 100%);
                    border-radius: 20px;
                    padding: 1.25rem 2rem;
                    color: white;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    box-shadow: 6px 6px 18px rgba(163, 177, 198, 0.25), -6px -6px 18px rgba(255, 255, 255, 0.9);
                    border: 1px solid rgba(251, 191, 36, 0.15);
                    position: relative;
                    overflow: hidden;
                    margin-bottom: 1.5rem;
                    width: 100%;
                    box-sizing: border-box;
                }
                .credits-hero-card::before {
                    content: '';
                    position: absolute;
                    top: -50%;
                    left: -10%;
                    width: 250px;
                    height: 250px;
                    background: radial-gradient(circle, rgba(251, 191, 36, 0.1) 0%, transparent 70%);
                    pointer-events: none;
                }
                .hero-balance-section {
                    display: flex;
                    align-items: center;
                    gap: 1.1rem;
                    z-index: 2;
                }
                .zap-glow-container {
                    background: linear-gradient(135deg, #fffbeb 0%, #fef3c7 50%, #f59e0b 100%);
                    border: 1.5px solid #fbbf24;
                    width: 44px;
                    height: 44px;
                    border-radius: 50%;
                    box-shadow: 0 0 16px rgba(245, 158, 11, 0.35), inset 2px 2px 4px rgba(255, 255, 255, 0.8);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    flex-shrink: 0;
                }
                .balance-info {
                    display: flex;
                    flex-direction: column;
                }
                .balance-number {
                    font-size: 2.2rem;
                    font-weight: 700;
                    line-height: 1;
                    letter-spacing: -0.5px;
                    background: linear-gradient(to right, #ffe082, #f59e0b);
                    -webkit-background-clip: text;
                    -webkit-text-fill-color: transparent;
                }
                .balance-label {
                    font-size: 0.72rem;
                    color: #9ca3af;
                    font-weight: 500;
                    letter-spacing: 0.5px;
                    text-transform: uppercase;
                    margin-top: 0.25rem;
                }
                .hero-stats-section {
                    display: flex;
                    gap: 0.85rem;
                    z-index: 2;
                }
                .stat-pill {
                    background: rgba(0, 0, 0, 0.25);
                    border: 1px solid rgba(255, 255, 255, 0.05);
                    border-radius: 14px;
                    padding: 0.5rem 1.1rem;
                    text-align: center;
                    min-width: 90px;
                    box-shadow: inset 2px 2px 5px rgba(0,0,0,0.3), inset -2px -2px 5px rgba(255,255,255,0.05);
                    transition: all 0.25s ease;
                }
                .stat-pill:hover {
                    background: rgba(0, 0, 0, 0.35);
                }
                .earn-pill .stat-val {
                    color: #34d399;
                }
                .spend-pill .stat-val {
                    color: #a5b4fc;
                }
                .stat-val {
                    font-size: 1.35rem;
                    font-weight: 650;
                    line-height: 1;
                }
                .stat-lbl {
                    font-size: 0.66rem;
                    color: #9ca3af;
                    font-weight: 450;
                    margin-top: 0.2rem;
                    letter-spacing: 0.2px;
                }

                /* Balanced 2-Column Grid */
                .manage-credits-grid {
                    display: grid;
                    grid-template-columns: 1fr 1fr;
                    gap: 1.75rem;
                    align-items: start;
                    width: 100%;
                    box-sizing: border-box;
                }

                /* Inset Depth Cards (Signature Neumorphic Style Preserved) */
                .guide-card {
                    background: #f8fafc;
                    border-radius: 20px;
                    box-shadow: inset 5px 5px 12px rgba(163, 177, 198, 0.4), inset -5px -5px 12px rgba(255, 255, 255, 0.8);
                    border: 1px solid rgba(255, 255, 255, 0.6);
                    padding: 1.25rem;
                    display: flex;
                    flex-direction: column;
                    gap: 0.85rem;
                }
                .guide-card-header {
                    display: flex;
                    align-items: center;
                    gap: 0.6rem;
                    padding-bottom: 0.2rem;
                }
                .guide-icon-wrapper {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    width: 30px;
                    height: 30px;
                    border-radius: 10px;
                    background: white;
                    box-shadow: 2px 2px 5px rgba(163, 177, 198, 0.2), -2px -2px 5px rgba(255, 255, 255, 0.9);
                    border: 1px solid rgba(255, 255, 255, 0.8);
                }
                .guide-card-title {
                    font-size: 0.9rem;
                    font-weight: 650;
                    color: var(--text-main);
                    margin: 0;
                    letter-spacing: -0.2px;
                }
                .guide-list {
                    list-style: none;
                    padding: 0;
                    margin: 0;
                    display: flex;
                    flex-direction: column;
                    gap: 0.65rem;
                }
                .guide-item {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    padding: 0.65rem 0.9rem;
                    background: white;
                    border-radius: 14px;
                    box-shadow: 3px 3px 8px rgba(163, 177, 198, 0.22), -3px -3px 8px rgba(255, 255, 255, 0.9);
                    border: 1px solid rgba(255, 255, 255, 0.8);
                    transition: transform 0.2s ease;
                }
                .guide-item:hover {
                    transform: translateY(-1.5px);
                }
                .guide-item-left {
                    display: flex;
                    align-items: center;
                    gap: 0.65rem;
                }
                .item-icon-circle {
                    width: 28px;
                    height: 28px;
                    border-radius: 50%;
                    background: #f8fafc;
                    box-shadow: inset 2px 2px 4px rgba(163, 177, 198, 0.35), inset -2px -2px 4px rgba(255, 255, 255, 0.8);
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
                    font-weight: 600;
                    font-size: 0.8rem;
                    color: var(--text-main);
                    margin: 0;
                }
                .item-desc {
                    font-size: 0.68rem;
                    color: var(--text-muted);
                    font-weight: 400;
                    margin: 0;
                    margin-top: 0.1rem;
                }
                .reward-badge {
                    padding: 0.22rem 0.55rem;
                    border-radius: 6px;
                    font-weight: 650;
                    font-size: 0.72rem;
                    flex-shrink: 0;
                    border: 1px solid rgba(255, 255, 255, 0.8);
                }

                /* Inset Depth Activity Tabs */
                .activity-tabs {
                    display: flex;
                    gap: 0.25rem;
                    background: #e2e8f0;
                    padding: 0.22rem;
                    border-radius: 10px;
                    margin-bottom: 0.15rem;
                    box-shadow: inset 3px 3px 6px rgba(163, 177, 198, 0.4), inset -3px -3px 6px rgba(255, 255, 255, 0.8);
                }
                .activity-tab-btn {
                    flex: 1;
                    padding: 0.38rem 0.65rem;
                    border: none;
                    background: transparent;
                    font-size: 0.72rem;
                    font-weight: 600;
                    color: var(--text-muted);
                    border-radius: 7px;
                    cursor: pointer;
                    transition: all 0.2s ease;
                }
                .activity-tab-btn:hover {
                    color: var(--text-main);
                }
                .activity-tab-btn.active {
                    background: white;
                    color: var(--primary-accent);
                    box-shadow: 2px 2px 5px rgba(163, 177, 198, 0.25), -2px -2px 5px rgba(255, 255, 255, 0.9);
                }
                .activity-list-container {
                    flex: 1;
                    overflow-y: auto;
                    max-height: 290px;
                    padding-right: 0.2rem;
                }
                .activity-empty {
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    text-align: center;
                    padding: 2.25rem 1.25rem;
                    background: white;
                    border-radius: 14px;
                    border: 1px solid rgba(0, 0, 0, 0.02);
                    box-shadow: 3px 3px 8px rgba(163, 177, 198, 0.22), -3px -3px 8px rgba(255, 255, 255, 0.9);
                }
                .activity-empty h4 {
                    font-weight: 600;
                    font-size: 0.84rem;
                    color: var(--text-main);
                    margin: 0.5rem 0 0.15rem;
                }
                .activity-empty p {
                    font-size: 0.7rem;
                    color: var(--text-muted);
                    font-weight: 400;
                    margin: 0;
                    max-width: 220px;
                    line-height: 1.35;
                }

                @media (max-width: 860px) {
                    .manage-credits-wrapper {
                        padding: 0 1rem 3rem;
                    }
                    .sticky-credits-header {
                        padding: 0.75rem 1rem;
                        margin: 0 -1rem 1rem -1rem;
                    }
                    .manage-credits-grid {
                        grid-template-columns: 1fr;
                        gap: 1.25rem;
                    }
                    .credits-hero-card {
                        padding: 1.15rem;
                    }
                    .balance-number {
                        font-size: 2rem;
                    }
                    .hero-stats-section {
                        gap: 0.5rem;
                    }
                    .stat-pill {
                        min-width: 75px;
                        padding: 0.4rem 0.75rem;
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
                        <ArrowLeft size={16} strokeWidth={2.2} />
                    </button>
                    <h1 className="credit-header-title">Credit Management</h1>
                </div>
            </div>

            {/* Compact Hero Card */}
            <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.3 }}
                className="credits-hero-card"
            >
                <div className="hero-balance-section">
                    <div className="zap-glow-container">
                        <Zap size={20} color="#d97706" fill="#d97706" />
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

            {/* Main Content Grid: Balanced 2 Columns */}
            <div className="manage-credits-grid">
                {/* Left Column: Unified "How Credits Work" Container */}
                <motion.div
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.35, delay: 0.1 }}
                    className="guide-card"
                >
                    <div className="guide-card-header">
                        <div className="guide-icon-wrapper" style={{ background: '#ecfdf5' }}>
                            <Trophy size={16} color="#10b981" />
                        </div>
                        <h3 className="guide-card-title">How Credits Work</h3>
                    </div>

                    <ul className="guide-list">
                        {[
                            {
                                ...creditGuide.earning[0],
                                icon: <Trophy size={14} color="#10b981" />,
                                badgeBg: '#ecfdf5',
                                badgeColor: '#10b981'
                            },
                            {
                                ...creditGuide.earning[1],
                                icon: <Upload size={14} color="#10b981" />,
                                badgeBg: '#ecfdf5',
                                badgeColor: '#10b981'
                            },
                            {
                                ...creditGuide.earning[2],
                                icon: <Award size={14} color="#7c3aed" />,
                                badgeBg: '#f5f3ff',
                                badgeColor: '#6d28d9'
                            },
                            {
                                ...creditGuide.spending[0],
                                icon: <Download size={14} color="#ef4444" />,
                                badgeBg: '#fef2f2',
                                badgeColor: '#ef4444'
                            },
                            {
                                ...creditGuide.spending[1],
                                icon: <Zap size={14} color="#d97706" />,
                                badgeBg: '#fffbeb',
                                badgeColor: '#d97706'
                            }
                        ].map((item) => (
                            <li key={item.id} className="guide-item">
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
                                        background: item.badgeBg, 
                                        color: item.badgeColor
                                    }}
                                >
                                    {item.badge}
                                </div>
                            </li>
                        ))}
                    </ul>

                    <div
                        style={{
                            marginTop: '0.25rem',
                            padding: '0.8rem 0.9rem',
                            borderRadius: '14px',
                            background: '#f8fafc',
                            border: '1px solid rgba(15, 23, 42, 0.06)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.45rem'
                        }}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.74rem', fontWeight: '800', color: 'var(--text-main)' }}>
                            <HelpCircle size={14} color="#6366f1" />
                            Payout Timing &amp; Unfulfilled Bounties
                        </div>
                        <p style={{ margin: 0, fontSize: '0.69rem', color: 'var(--text-muted)', lineHeight: 1.48 }}>
                            <strong style={{ color: 'var(--text-main)' }}>When rewards pay out:</strong> {creditGuide.payoutTiming}
                        </p>
                        <p style={{ margin: 0, fontSize: '0.69rem', color: 'var(--text-muted)', lineHeight: 1.48 }}>
                            <strong style={{ color: 'var(--text-main)' }}>If a request is not fulfilled:</strong> {creditGuide.unfulfilledPolicy}
                        </p>
                        <button
                            type="button"
                            onClick={() => navigate('/bounties')}
                            style={{
                                marginTop: '0.15rem',
                                alignSelf: 'flex-start',
                                background: 'transparent',
                                border: 'none',
                                padding: 0,
                                color: '#6d28d9',
                                fontSize: '0.7rem',
                                fontWeight: '800',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '3px',
                                cursor: 'pointer'
                            }}
                        >
                            Go to Note Bounties <ChevronRight size={13} />
                        </button>
                    </div>
                </motion.div>

                {/* Right Column: Recent Activity Container */}
                <motion.div
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.35, delay: 0.2 }}
                    className="guide-card"
                >
                    <div className="guide-card-header">
                        <div className="guide-icon-wrapper" style={{ background: '#f1f5f9' }}>
                            <Clock size={16} color="#475569" />
                        </div>
                        <h3 className="guide-card-title">Recent Activity</h3>
                    </div>

                    {/* Activity Filter Tabs with Inset Depth */}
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
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                            {[...Array(3)].map((_, i) => (
                                <div key={i} className="guide-item" style={{ cursor: 'default' }}>
                                    <div className="guide-item-left">
                                        <div className="item-icon-circle">
                                            <div className="skeleton skeleton-circle" style={{ width: '16px', height: '16px' }} />
                                        </div>
                                        <div className="item-text" style={{ gap: '4px' }}>
                                            <div className="skeleton skeleton-text" style={{ width: i === 0 ? '110px' : i === 1 ? '145px' : '130px', height: '13px', margin: 0 }} />
                                            <div className="skeleton skeleton-text" style={{ width: '75px', height: '9px', margin: 0 }} />
                                        </div>
                                    </div>
                                    <div className="skeleton skeleton-pill" style={{ width: '36px', height: '22px' }} />
                                </div>
                            ))}
                        </div>
                    ) : filteredHistory.length === 0 ? (
                        <div className="activity-empty">
                            <MessageSquare size={26} color="var(--text-muted)" opacity={0.3} style={{ marginBottom: '0.25rem' }} />
                            <h4>No transactions found</h4>
                            <p>Upload or download notes to see your transaction activity here.</p>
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
                                                color: item.color
                                            }}
                                        >
                                            {item.amount}
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </motion.div>
            </div>
        </div>
    );
};

export default ManageCredits;
