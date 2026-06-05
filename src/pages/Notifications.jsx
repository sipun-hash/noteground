import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../context/AuthContext';
import {
    Download, Zap, AlertTriangle, Bell, ArrowLeft, Trash2, CheckCircle2, Inbox,
    Info, Shield, Star, Heart, Flag, AlertOctagon, Sparkles, Smile, Rocket, Award, Gift, MessageSquare, ChevronRight, ChevronLeft
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { db } from '../services/firebase';
import { updateDoc, doc, writeBatch } from 'firebase/firestore';
import { Layers, X } from 'lucide-react';
import { ConfirmModal } from '../components/Feedback';

const ICON_MAP = {
    Bell, Info, Shield, Zap, Star, Heart, Flag, AlertOctagon, Sparkles, Smile, Rocket, Award, Gift, AlertTriangle, MessageSquare, Download, success: CheckCircle2
};

const THEMES = {
    midnight: { primary: '#1e40af', bg: 'rgba(30,64,175,0.03)', border: 'rgba(30,64,175,0.08)' },
    indigo: { primary: '#4f46e5', bg: 'rgba(79,70,229,0.03)', border: 'rgba(79,70,229,0.08)' },
    emerald: { primary: '#059669', bg: 'rgba(5,150,105,0.03)', border: 'rgba(5,150,105,0.08)' },
    rose: { primary: '#dc2626', bg: 'rgba(220,38,38,0.03)', border: 'rgba(220,38,38,0.08)' },
    amber: { primary: '#d97706', bg: 'rgba(217,119,6,0.03)', border: 'rgba(217,119,6,0.08)' },
    dark: { primary: '#111827', bg: 'rgba(17,24,39,0.03)', border: 'rgba(17,24,39,0.08)' }
};

const SOFT_UI = {
    bg: '#f1f5f9',
    card: '#ffffff',
    shadowDark: '0 8px 24px rgba(163, 177, 198, 0.12)',
    shadowLight: 'inset 0 1px 0 rgba(255, 255, 255, 1)',
    inset: 'inset 2px 2px 5px rgba(163, 177, 198, 0.35), inset -2px -2px 5px rgba(255, 255, 255, 0.8)',
    pressed: 'inset 4px 4px 8px rgba(163, 177, 198, 0.5), inset -4px -4px 8px rgba(255, 255, 255, 0.8)',
};

const getProfessionalMetadata = (n) => {
    const type = n.type || 'message';
    switch (type) {
        case 'report':
            return { title: 'Compliance Alert', icon: AlertTriangle, theme: THEMES.rose };
        case 'download':
            return { title: 'Note Activity', icon: Download, theme: THEMES.emerald };
        case 'credit':
            return { title: 'Deposit Confirmed', icon: Zap, theme: THEMES.amber };
        case 'update':
            return { title: 'System Update', icon: Rocket, theme: THEMES.indigo };
        case 'alert':
            return { title: 'Security Audit', icon: Shield, theme: THEMES.rose };
        case 'message':
            return { title: 'Administrative Msg', icon: Inbox, theme: THEMES.dark };
        case 'award':
            return { title: 'Milestone Reach', icon: Award, theme: THEMES.amber };
        default:
            return { title: n.title || 'Notification', icon: Bell, theme: THEMES.indigo };
    }
};

const getNotifId = (n) => {
    if (!n) return null;
    const rawId = n.id || n.time;
    if (typeof rawId === 'object' && rawId !== null) {
        return rawId.toMillis ? rawId.toMillis() : (rawId.seconds || JSON.stringify(rawId));
    }
    return rawId;
};

const getNotifLink = (n) => {
    if (n.link) return n.link;
    switch (n.type) {
        case 'report': return '/profile#reports';
        case 'credit': return '/credits';
        case 'download': return '/profile#history';
        case 'award': return '/profile';
        case 'update': return '/';
        case 'alert': return '/profile';
        default: return null;
    }
};

const Notifications = () => {
    const { userProfile, currentUser } = useAuth();
    const navigate = useNavigate();
    const [deleting, setDeleting] = useState(null);
    const [showClearModal, setShowClearModal] = useState(false);
    const [hiddenIds, setHiddenIds] = useState(new Set());
    const [undoNotif, setUndoNotif] = useState(null);
    const undoTimerRef = useRef(null);
    const [selectedNotifs, setSelectedNotifs] = useState([]);
    const [showMultiDeleteConfirm, setShowMultiDeleteConfirm] = useState(false);
    const wasLongPressed = useRef(false);
    const longPressTimer = useRef(null);
    const [filter, setFilter] = useState('all');

    const notifications = userProfile?.notifications?.length
        ? [...userProfile.notifications]
            .filter(n => !hiddenIds.has(getNotifId(n)))
            .sort((a, b) => new Date(b.time || b.createdAt?.toMillis?.() || Date.now()) - new Date(a.time || a.createdAt?.toMillis?.() || Date.now()))
        : [];

    const totalCount = notifications.length;
    const criticalCount = notifications.filter(n => n.priority === 'critical' || n.type === 'alert' || n.type === 'report').length;
    const updatesCount = notifications.filter(n => n.type === 'update').length;
    const activityCount = notifications.filter(n => n.type === 'download').length;
    const accountCount = notifications.filter(n => n.type === 'credit' || n.type === 'award').length;
    const messagesCount = notifications.filter(n => n.type === 'message').length;

    const filteredNotifications = notifications.filter(n => {
        if (filter === 'all') return true;
        if (filter === 'critical') return n.priority === 'critical' || n.type === 'alert' || n.type === 'report';
        if (filter === 'updates') return n.type === 'update';
        if (filter === 'activity') return n.type === 'download';
        if (filter === 'account') return n.type === 'credit' || n.type === 'award';
        if (filter === 'messages') return n.type === 'message';
        return true;
    });

    // Cleanup timer on unmount
    useEffect(() => {
        return () => {
            if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
        };
    }, []);

    // Mark notifications as read when viewing this page
    useEffect(() => {
        const markAsRead = async () => {
            if (currentUser && userProfile?.notifications?.some(n => !n.read)) {
                try {
                    const updated = userProfile.notifications.map(n => ({ ...n, read: true }));
                    await updateDoc(doc(db, 'users', currentUser.uid), { notifications: updated });
                } catch (error) {
                    console.error("Error marking notifications as read:", error);
                }
            }
        };

        // Delay slightly to ensure user actually "sees" the page
        const timer = setTimeout(markAsRead, 1500);
        return () => clearTimeout(timer);
    }, [currentUser, userProfile?.notifications]);

    const finalizeDelete = async (notif) => {
        if (!currentUser || !userProfile) return;
        const notifId = getNotifId(notif);
        setDeleting(notifId);
        try {
            const updated = userProfile.notifications.filter(n => getNotifId(n) !== notifId);
            await updateDoc(doc(db, 'users', currentUser.uid), { notifications: updated });
            setHiddenIds(prev => {
                const next = new Set(prev);
                next.delete(notifId);
                return next;
            });
        } catch (error) {
            console.error("Error deleting notification:", error);
        } finally {
            setDeleting(null);
        }
    };

    const handleDelete = (notif) => {
        if (!currentUser || !userProfile) return;
        const notifId = getNotifId(notif);

        // If there's already an undo pending, finalize it immediately
        if (undoNotif) {
            if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
            finalizeDelete(undoNotif);
        }

        // Hide the current notification
        setHiddenIds(prev => new Set(prev).add(notifId));
        setUndoNotif(notif);

        // Set timer for final deletion
        undoTimerRef.current = setTimeout(() => {
            finalizeDelete(notif);
            setUndoNotif(null);
        }, 6000);
    };

    const handleUndo = (e) => {
        if (e) e.stopPropagation();
        if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
        if (undoNotif) {
            const notifId = getNotifId(undoNotif);
            setHiddenIds(prev => {
                const next = new Set(prev);
                next.delete(notifId);
                return next;
            });
            setUndoNotif(null);
        }
    };

    const handleClearAll = async () => {
        if (!currentUser || !userProfile) return;
        try {
            await updateDoc(doc(db, 'users', currentUser.uid), { notifications: [] });
            setShowClearModal(false);
        } catch (error) {
            console.error("Error clearing notifications:", error);
        }
    };

    const handleLongPress = (notif) => {
        if (selectedNotifs.length > 0) return;
        wasLongPressed.current = true;
        if (navigator.vibrate) navigator.vibrate(50);
        setSelectedNotifs([notif]);
    };

    const toggleSelection = (notif) => {
        if (navigator.vibrate) navigator.vibrate(10);
        const notifId = getNotifId(notif);
        if (selectedNotifs.find(n => getNotifId(n) === notifId)) {
            setSelectedNotifs(selectedNotifs.filter(n => getNotifId(n) !== notifId));
        } else {
            setSelectedNotifs([...selectedNotifs, notif]);
        }
    };

    const selectAllNotifs = () => {
        if (selectedNotifs.length === filteredNotifications.length) {
            setSelectedNotifs([]);
        } else {
            setSelectedNotifs(filteredNotifications);
        }
    };

    const handleDeleteMultiple = async () => {
        if (!currentUser || !userProfile || selectedNotifs.length === 0) return;
        try {
            const selectedIds = new Set(selectedNotifs.map(n => getNotifId(n)));
            const updated = userProfile.notifications.filter(n => !selectedIds.has(getNotifId(n)));
            await updateDoc(doc(db, 'users', currentUser.uid), { notifications: updated });
            setSelectedNotifs([]);
            setShowMultiDeleteConfirm(false);
        } catch (error) {
            console.error("Error deleting multiple notifications:", error);
        }
    };

    const startPress = (notif) => {
        wasLongPressed.current = false;
        longPressTimer.current = setTimeout(() => {
            handleLongPress(notif);
        }, 450);
    };

    const endPress = () => {
        if (longPressTimer.current) {
            clearTimeout(longPressTimer.current);
        }
    };

    // Grouping by Date
    const groupedNotifs = filteredNotifications.reduce((groups, notif) => {
        const notifDate = new Date(notif.time || notif.createdAt?.toMillis?.() || Date.now());
        const today = new Date();
        const yesterday = new Date(today);
        yesterday.setDate(yesterday.getDate() - 1);

        let groupTitle = "Earlier";
        if (notifDate.toDateString() === today.toDateString()) {
            groupTitle = "Today";
        } else if (notifDate.toDateString() === yesterday.toDateString()) {
            groupTitle = "Yesterday";
        }

        if (!groups[groupTitle]) {
            groups[groupTitle] = [];
        }
        groups[groupTitle].push(notif);
        return groups;
    }, {});

    const groupOrder = ['Today', 'Yesterday', 'Earlier'];

    const filters = [
        { id: 'all', label: 'All Alerts', count: totalCount, icon: Bell, theme: THEMES.indigo },
        { id: 'critical', label: 'Critical', count: criticalCount, icon: AlertTriangle, theme: THEMES.rose },
        { id: 'updates', label: 'Updates', count: updatesCount, icon: Rocket, theme: THEMES.indigo },
        { id: 'activity', label: 'Downloads', count: activityCount, icon: Download, theme: THEMES.emerald },
        { id: 'account', label: 'Account', count: accountCount, icon: Zap, theme: THEMES.amber },
        { id: 'messages', label: 'Messages', count: messagesCount, icon: Inbox, theme: THEMES.dark },
    ];

    return (
        <div className="notifications-wrapper">
            <style>{`
                .notifications-wrapper {
                    max-width: 100%;
                    padding: 0 2rem 5rem;
                    background: #f1f5f9;
                    min-height: 100vh;
                }
                .page-header-container {
                    position: sticky;
                    top: 0;
                    background: rgba(241, 245, 249, 0.85);
                    backdrop-filter: blur(12px);
                    -webkit-backdrop-filter: blur(12px);
                    z-index: 100;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    margin-bottom: 1.25rem;
                    border-bottom: 1px solid rgba(0,0,0,0.05);
                    padding-top: 1.5rem;
                    padding-bottom: 0.75rem;
                }
                .page-header-left {
                    display: flex;
                    align-items: center;
                    gap: 1rem;
                }
                .header-back-btn {
                    width: 36px;
                    height: 36px;
                    border-radius: 50%;
                    background: #ffffff;
                    border: 1px solid rgba(0,0,0,0.08);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    color: var(--text-main);
                    box-shadow: 0 2px 4px rgba(0,0,0,0.04), inset 0 1px 0 rgba(255,255,255,1);
                    transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
                }
                .header-back-btn:hover {
                    background: #f8fafc;
                    border-color: rgba(0,0,0,0.15);
                    box-shadow: 0 4px 8px rgba(0,0,0,0.06), inset 0 1px 0 rgba(255,255,255,1);
                    transform: translateY(-1px);
                }
                .header-back-btn:active {
                    background: #f1f5f9;
                    box-shadow: inset 0 2px 4px rgba(0,0,0,0.06);
                    transform: translateY(0);
                }
                .header-page-title {
                    font-size: 1.15rem;
                    font-weight: 800;
                    letter-spacing: -0.4px;
                    color: var(--text-main);
                    margin: 0;
                    line-height: 1.2;
                }
                .header-page-subtitle {
                    font-size: 0.78rem;
                    color: var(--text-muted);
                    margin: 2px 0 0 0;
                    font-weight: 500;
                }
                .page-header-right {
                    display: flex;
                    align-items: center;
                }
                .header-badge-capsule {
                    display: flex;
                    align-items: center;
                    gap: 0.5rem;
                    padding: 0.45rem 1.1rem;
                    background: ${SOFT_UI.card};
                    border-radius: 50px;
                    border: 1px solid rgba(0,0,0,0.04);
                    box-shadow: 0 4px 12px rgba(163, 177, 198, 0.15), inset 0 1px 0 rgba(255,255,255,1);
                    font-size: 0.75rem;
                    font-weight: 800;
                    color: var(--text-main);
                }
                .notifications-layout {
                    display: grid;
                    grid-template-columns: 290px 1fr;
                    gap: 2.5rem;
                    align-items: start;
                    margin-top: 1rem;
                    max-width: 1200px;
                    margin-left: auto;
                    margin-right: auto;
                    width: 100%;
                }
                .notifications-sidebar {
                    position: sticky;
                    top: 92px;
                    background: ${SOFT_UI.card};
                    border-radius: 20px;
                    padding: 1.5rem;
                    box-shadow: ${SOFT_UI.shadowDark}, ${SOFT_UI.shadowLight};
                    border: 1px solid rgba(0,0,0,0.04);
                }
                .sidebar-title {
                    font-size: 0.75rem;
                    font-weight: 900;
                    text-transform: uppercase;
                    letter-spacing: 1.8px;
                    color: var(--text-muted);
                    margin-bottom: 1.25rem;
                    padding-left: 0.5rem;
                    opacity: 0.8;
                }
                .filter-menu-list {
                    display: flex;
                    flex-direction: column;
                    gap: 0.5rem;
                }
                .filter-btn {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    padding: 0.8rem 1rem;
                    border-radius: 18px;
                    border: 1px solid transparent;
                    background: transparent;
                    cursor: pointer;
                    transition: all 0.25s ease;
                    text-align: left;
                    width: 100%;
                    color: #475569;
                    position: relative;
                }
                .filter-btn::before {
                    content: '';
                    position: absolute;
                    left: 0;
                    top: 25%;
                    height: 50%;
                    width: 4px;
                    background: var(--primary-accent, #6366f1);
                    border-radius: 0 4px 4px 0;
                    opacity: 0;
                    transition: all 0.25s ease;
                }
                .filter-btn:hover {
                    background: #ffffff;
                    border-color: rgba(0,0,0,0.02);
                    box-shadow: 0 4px 12px rgba(163, 177, 198, 0.08);
                    transform: translateX(4px);
                    color: var(--text-main);
                }
                .filter-btn.active {
                    background: #ffffff;
                    border-color: rgba(0,0,0,0.02);
                    box-shadow: ${SOFT_UI.inset};
                    color: var(--primary-accent, #6366f1);
                    font-weight: 850;
                }
                .filter-btn.active::before {
                    opacity: 1;
                }
                .filter-btn-left {
                    display: flex;
                    align-items: center;
                    gap: 0.85rem;
                    font-size: 0.88rem;
                    font-weight: 750;
                }
                .filter-count-badge {
                    font-size: 0.7rem;
                    font-weight: 900;
                    background: #f1f5f9;
                    color: #64748b;
                    padding: 2px 8px;
                    border-radius: 20px;
                    min-width: 24px;
                    text-align: center;
                    transition: all 0.2s;
                    box-shadow: inset 1px 1px 2px rgba(0,0,0,0.05);
                }
                .filter-btn.active .filter-count-badge {
                    background: var(--primary-accent, #6366f1);
                    color: white;
                    box-shadow: 0 2px 5px rgba(99, 102, 241, 0.25);
                }
                .sidebar-actions-divider {
                    height: 1px;
                    background: rgba(0,0,0,0.06);
                    margin: 1.5rem 0;
                }
                .sidebar-action-btn {
                    display: flex;
                    align-items: center;
                    gap: 0.75rem;
                    width: 100%;
                    padding: 0.8rem 1.1rem;
                    border-radius: 18px;
                    border: 1px solid rgba(0,0,0,0.04);
                    background: #ffffff;
                    font-size: 0.85rem;
                    font-weight: 800;
                    cursor: pointer;
                    transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
                    color: var(--text-main);
                    box-shadow: 0 2px 4px rgba(0,0,0,0.02), inset 0 1px 0 rgba(255,255,255,1);
                }
                .sidebar-action-btn.danger {
                    color: #ef4444;
                    background: #ffffff;
                    border-color: rgba(239, 68, 68, 0.08);
                }
                .sidebar-action-btn.danger:hover {
                    background: #fee2e2;
                    color: #ef4444;
                    border-color: rgba(239, 68, 68, 0.15);
                    transform: translateY(-1px);
                    box-shadow: 0 4px 8px rgba(239, 68, 68, 0.06);
                }
                .sidebar-action-btn.secondary {
                    color: #475569;
                    background: #ffffff;
                    border-color: rgba(0,0,0,0.04);
                }
                .sidebar-action-btn.secondary:hover {
                    background: #f8fafc;
                    border-color: rgba(0,0,0,0.08);
                    transform: translateY(-1px);
                    box-shadow: 0 4px 8px rgba(0,0,0,0.04);
                }
                .alert-notif-item {
                    transition: transform 0.25s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.25s ease, border-color 0.25s ease !important;
                }
                 .alert-notif-item:hover {
                    transform: translateY(-2px) !important;
                    box-shadow: 0 12px 28px rgba(163, 177, 198, 0.25), ${SOFT_UI.shadowLight} !important;
                }
                .alert-notif-item:hover .view-details-btn {
                    background: var(--primary-accent, #6366f1) !important;
                    color: #ffffff !important;
                    border-color: var(--primary-accent, #6366f1) !important;
                    box-shadow: 0 4px 10px rgba(99, 102, 241, 0.3) !important;
                }
                .alert-notif-item:active {
                    transform: translateY(0) !important;
                }
                .mobile-filter-chips {
                    display: none;
                }

                @media (max-width: 991px) {
                    .page-header-container {
                        position: sticky;
                        top: 0;
                        background: rgba(240, 242, 245, 0.85);
                        backdrop-filter: blur(12px);
                        -webkit-backdrop-filter: blur(12px);
                        z-index: 10;
                        margin-bottom: 0px;
                        padding-top: 0.75rem;
                        padding-bottom: 0.5rem;
                        border-bottom: none;
                    }
                    .header-page-title {
                        font-size: 1rem;
                    }
                    .notifications-wrapper {
                        padding: 0px 0.5rem 5rem;
                        max-width: 100%;
                    }
                    .notifications-layout {
                        grid-template-columns: 1fr;
                        gap: 1rem;
                        margin-top: 0.5rem;
                    }
                    .notifications-sidebar {
                        display: none;
                    }
                    .mobile-filter-chips {
                        display: flex;
                        position: sticky;
                        top: 48px;
                        background: rgba(241, 245, 249, 0.95);
                        backdrop-filter: blur(10px);
                        -webkit-backdrop-filter: blur(10px);
                        z-index: 9;
                        gap: 0.5rem;
                        overflow-x: auto;
                        padding: 0.6rem 0.75rem;
                        margin-bottom: 0.5rem;
                        border-bottom: 1px solid rgba(0,0,0,0.05);
                        scrollbar-width: none;
                        -ms-overflow-style: none;
                    }
                    .mobile-filter-chips::-webkit-scrollbar {
                        display: none;
                    }
                    .mobile-chip-btn {
                        display: flex;
                        align-items: center;
                        gap: 0.4rem;
                        padding: 0.5rem 1rem;
                        border-radius: 50px;
                        border: 1px solid rgba(0,0,0,0.06);
                        background: ${SOFT_UI.card};
                        font-size: 0.75rem;
                        font-weight: 700;
                        white-space: nowrap;
                        cursor: pointer;
                        color: #475569;
                        transition: all 0.2s ease;
                        box-shadow: 0 2px 6px rgba(163, 177, 198, 0.15), inset 0 1px 0 rgba(255,255,255,1);
                    }
                    .mobile-chip-btn.active {
                        background: var(--primary-accent, #6366f1);
                        color: white;
                        border-color: var(--primary-accent, #6366f1);
                        box-shadow: 0 4px 10px rgba(99, 102, 241, 0.2);
                    }
                    .mobile-chip-count {
                        font-size: 0.65rem;
                        font-weight: 900;
                        background: rgba(0,0,0,0.05);
                        padding: 1px 5px;
                        border-radius: 10px;
                    }
                    .mobile-chip-btn.active .mobile-chip-count {
                        background: rgba(255,255,255,0.25);
                        color: white;
                    }
                }

                @media (max-width: 768px) {
                    .notifications-card {
                        border-radius: 0;
                        box-shadow: none;
                        border: none;
                        padding: 0.75rem 0.5rem 7rem;
                        min-height: calc(100vh - 70px);
                    }
                    .alert-notif-item {
                        border-radius: 12px !important;
                        padding: 1rem 1.1rem !important;
                    }
                    .top-selection-bar {
                        display: none !important;
                    }
                }
                .mobile-selection-bar {
                    display: flex !important;
                }
                @media (min-width: 769px) {
                    .mobile-selection-bar {
                        display: none !important;
                    }
                }
            `}</style>
            <div className="page-header-container">
                <div className="page-header-left">
                    <button 
                        onClick={() => navigate(-1)}
                        className="header-back-btn"
                    >
                        <ChevronLeft size={22} strokeWidth={2.5} />
                    </button>
                    <h1 className="header-page-title">Alerts & Notifications</h1>
                </div>
                <div className="page-header-right">
                    <div className="header-badge-capsule">
                        <Bell size={15} color="var(--primary-accent, #6366f1)" />
                        <span>{totalCount} Total Alerts</span>
                    </div>
                </div>
            </div>

            <div className="notifications-layout">
                {notifications.length > 0 && (
                    <div className="notifications-sidebar">
                        <h4 className="sidebar-title">Alerts Control</h4>
                        <div className="filter-menu-list">
                            {filters.map(f => {
                                const Icon = f.icon;
                                return (
                                    <button
                                        key={f.id}
                                        onClick={() => {
                                            setFilter(f.id);
                                            setSelectedNotifs([]);
                                        }}
                                        className={`filter-btn ${filter === f.id ? 'active' : ''}`}
                                    >
                                        <div className="filter-btn-left">
                                            <Icon size={16} />
                                            <span>{f.label}</span>
                                        </div>
                                        <span className="filter-count-badge">{f.count}</span>
                                    </button>
                                );
                            })}
                        </div>
                        
                        <div className="sidebar-actions-divider" />
                        
                        <div className="filter-menu-list">
                            <button
                                onClick={selectAllNotifs}
                                disabled={filteredNotifications.length === 0}
                                className="sidebar-action-btn secondary"
                                style={{ opacity: filteredNotifications.length === 0 ? 0.5 : 1, cursor: filteredNotifications.length === 0 ? 'not-allowed' : 'pointer' }}
                            >
                                <Layers size={15} />
                                <span>{selectedNotifs.length === filteredNotifications.length && filteredNotifications.length > 0 ? 'Deselect All' : 'Select All'}</span>
                            </button>
                            
                            <button
                                onClick={() => setShowClearModal(true)}
                                className="sidebar-action-btn danger"
                            >
                                <Trash2 size={15} />
                                <span>Clear All Alerts</span>
                            </button>
                        </div>
                    </div>
                )}
                
                <div style={{ flex: 1, minWidth: 0 }}>
                    <motion.div
                        initial={{ opacity: 0, y: 16 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="notifications-card"
                    >


                {notifications.length > 0 && (
                    <div className="mobile-filter-chips">
                        {filters.map(f => {
                            const Icon = f.icon;
                            return (
                                <button
                                    key={f.id}
                                    onClick={() => {
                                        setFilter(f.id);
                                        setSelectedNotifs([]);
                                    }}
                                    className={`mobile-chip-btn ${filter === f.id ? 'active' : ''}`}
                                >
                                    <Icon size={13} />
                                    <span>{f.label}</span>
                                    <span className="mobile-chip-count">{f.count}</span>
                                </button>
                            );
                        })}
                    </div>
                )}

                <div className="top-selection-bar" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: selectedNotifs.length > 0 ? '0 0.5rem 0.5rem' : '0' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        {selectedNotifs.length > 0 && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                <div style={{ 
                                    background: 'var(--primary)', 
                                    color: 'white', 
                                    padding: '4px 12px', 
                                    borderRadius: '14px', 
                                    fontSize: '0.9rem', 
                                    fontWeight: '900',
                                    boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    minWidth: '40px'
                                }}>
                                    {selectedNotifs.length}
                                </div>
                                <button 
                                    onClick={selectAllNotifs}
                                    style={{ 
                                        background: 'rgba(var(--primary-rgb), 0.05)', 
                                        border: '1px solid rgba(var(--primary-rgb), 0.1)', 
                                        color: 'var(--primary)', 
                                        fontSize: '0.75rem', 
                                        fontWeight: '900', 
                                        cursor: 'pointer',
                                        padding: '8px 16px',
                                        borderRadius: '50px',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '8px',
                                        transition: 'all 0.2s ease',
                                        textTransform: 'uppercase',
                                        letterSpacing: '0.5px',
                                        boxShadow: 'var(--shadow-light)'
                                    }}
                                >
                                    <Layers size={14} />
                                    {selectedNotifs.length === filteredNotifications.length ? 'Deselect' : 'Select All'}
                                </button>
                            </div>
                        )}
                    </div>
                    {selectedNotifs.length > 0 && (
                        <motion.button
                            initial={{ opacity: 0, scale: 0.9 }}
                            animate={{ opacity: 1, scale: 1 }}
                            whileHover={{ 
                                scale: 1.05, 
                                backgroundColor: '#fee2e2',
                                color: '#dc2626',
                                boxShadow: `0 10px 20px rgba(220, 38, 38, 0.1), ${SOFT_UI.shadowDark}`
                            }}
                            whileTap={{ scale: 0.95, boxShadow: SOFT_UI.pressed }}
                            onClick={() => setShowMultiDeleteConfirm(true)}
                            style={{
                                background: SOFT_UI.card,
                                color: '#ef4444',
                                padding: '0.5rem 1.25rem',
                                borderRadius: '16px',
                                fontSize: '0.65rem',
                                fontWeight: '900',
                                textTransform: 'uppercase',
                                letterSpacing: '1px',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.6rem',
                                cursor: 'pointer',
                                transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                                boxShadow: `${SOFT_UI.shadowDark}, ${SOFT_UI.shadowLight}`,
                                border: '1px solid rgba(0,0,0,0.04)'
                            }}
                        >
                            <Trash2 size={13} strokeWidth={3} /> Delete ({selectedNotifs.length})
                        </motion.button>
                    )}
                </div>

                {notifications.length === 0 ? (
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
                        style={{ textAlign: 'center', padding: '5rem 2rem', background: '#ffffff', borderRadius: '24px', boxShadow: '0 4px 20px rgba(163, 177, 198, 0.08), inset 0 1px 0 rgba(255,255,255,1)', border: '1px solid rgba(0,0,0,0.04)' }}
                    >
                        <div style={{ background: '#f8fafc', width: '80px', height: '80px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.5rem', boxShadow: 'inset 2px 2px 5px rgba(163,177,198,0.25)' }}>
                            <Inbox size={32} color="var(--text-muted)" opacity={0.5} />
                        </div>
                        <h3 style={{ fontWeight: '900', fontSize: '1.25rem', color: 'var(--text-main)', marginBottom: '0.5rem' }}>No new alerts</h3>
                        <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', maxWidth: '280px', margin: '0 auto', lineHeight: 1.6 }}>When you get notifications about updates, downloads, or warnings, they'll show up here.</p>
                    </motion.div>
                ) : filteredNotifications.length === 0 ? (
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        style={{
                            textAlign: 'center',
                            padding: '5rem 2rem',
                            background: '#ffffff',
                            borderRadius: '24px',
                            boxShadow: '0 4px 20px rgba(163, 177, 198, 0.08), inset 0 1px 0 rgba(255,255,255,1)',
                            border: '1px solid rgba(0, 0, 0, 0.04)'
                        }}
                    >
                        <div style={{ background: '#f8fafc', width: '80px', height: '80px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.5rem', boxShadow: 'inset 2px 2px 5px rgba(163,177,198,0.25)' }}>
                            <Inbox size={32} color="var(--text-muted)" opacity={0.5} />
                        </div>
                        <h3 style={{ fontWeight: '900', fontSize: '1.25rem', color: 'var(--text-main)', marginBottom: '0.5rem' }}>No matching alerts</h3>
                        <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', maxWidth: '280px', margin: '0 auto', lineHeight: 1.6 }}>
                            There are no alerts in the "{filters.find(f => f.id === filter)?.label}" category right now.
                        </p>
                    </motion.div>
                ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', overflowX: 'hidden' }}>
                        {groupOrder.map(groupTitle => {
                            if (!groupedNotifs[groupTitle]) return null;
                            return (
                                <div key={groupTitle}>
                                    <h3 style={{ fontSize: '0.72rem', fontWeight: '900', textTransform: 'uppercase', letterSpacing: '1.5px', color: 'var(--text-muted)', marginBottom: '0.8rem', paddingLeft: '0.5rem', opacity: 0.7 }}>
                                        {groupTitle}
                                    </h3>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                        <AnimatePresence>
                                            {groupedNotifs[groupTitle].map((n, i) => {
                                                const meta = getProfessionalMetadata(n);
                                                const theme = THEMES[n.theme] || meta.theme;
                                                const Icon = ICON_MAP[n.icon] || meta.icon;
                                                const notifId = n.id || n.time;

                                                const isSelected = selectedNotifs.find(sn => getNotifId(sn) === notifId);

                                                return (
                                                    <motion.div
                                                        initial={{ opacity: 0, x: -10 }}
                                                        animate={{ 
                                                            opacity: 1, 
                                                            x: selectedNotifs.length > 0 ? 8 : 0,
                                                            scale: isSelected ? 0.98 : 1
                                                        }}
                                                        exit={{ opacity: 0, scale: 0.95, height: 0, padding: 0, margin: 0, overflow: 'hidden', transition: { duration: 0.25 } }}
                                                        transition={{ delay: i * 0.05 }}
                                                        key={notifId}
                                                        className="alert-notif-item"
                                                        onPointerDown={() => startPress(n)}
                                                        onPointerUp={() => {
                                                            endPress();
                                                            if (selectedNotifs.length > 0 && !wasLongPressed.current) {
                                                                toggleSelection(n);
                                                            }
                                                        }}
                                                        onPointerLeave={endPress}
                                                        onPointerMove={endPress}
                                                        onContextMenu={(e) => {
                                                            e.preventDefault();
                                                            handleLongPress(n);
                                                        }}
                                                        onClick={() => {
                                                            if (selectedNotifs.length > 0) return;
                                                            const link = getNotifLink(n);
                                                            if (link) navigate(link);
                                                        }}
                                                        style={{
                                                             display: 'flex', flexDirection: 'column', gap: '0.6rem', padding: '1.15rem 1.5rem 1.15rem 1.85rem', borderRadius: '16px',
                                                             background: isSelected ? 'rgba(99, 102, 241, 0.05)' : '#ffffff',
                                                             alignItems: 'stretch',
                                                             boxShadow: isSelected 
                                                                 ? 'inset 1.5px 2px 4px rgba(99, 102, 241, 0.08), 0 0 0 2.5px rgba(99, 102, 241, 0.15)' 
                                                                 : '0 8px 24px rgba(163, 177, 198, 0.1), 0 1px 2px rgba(163, 177, 198, 0.05), inset 0 1px 0 #ffffff',
                                                             overflow: 'hidden',
                                                             position: 'relative',
                                                             cursor: 'pointer',
                                                             border: isSelected 
                                                                 ? '1px solid var(--primary-accent, #6366f1)' 
                                                                 : (n.priority === 'critical' 
                                                                     ? '1px solid rgba(239, 68, 68, 0.12)' 
                                                                     : (n.type === 'message' 
                                                                         ? '1px solid rgba(99, 102, 241, 0.12)' 
                                                                         : '1px solid rgba(0, 0, 0, 0.04)')),
                                                             userSelect: 'none',
                                                             WebkitUserSelect: 'none',
                                                             transition: 'all 0.3s cubic-bezier(0.16, 1, 0.3, 1)'
                                                         }}
                                                     >
                                                         <div style={{
                                                             position: 'absolute',
                                                             left: 0,
                                                             top: 0,
                                                             bottom: 0,
                                                             width: '5px',
                                                             background: n.priority === 'critical' ? '#ef4444' : (n.type === 'message' ? '#6366f1' : (theme.primary || 'var(--primary-accent, #6366f1)'))
                                                         }} />
                                                         
                                                         <div style={{ display: 'flex', alignItems: 'flex-start', gap: '1.25rem', width: '100%' }}>
                                                             {isSelected && (
                                                                 <div style={{ position: 'absolute', top: '12px', right: '12px', color: 'var(--primary)', zIndex: 10 }}>
                                                                     <CheckCircle2 size={20} fill="var(--primary)" color="white" />
                                                                 </div>
                                                             )}
                                                             
                                                             <div style={{
                                                                 width: '44px', height: '44px', flexShrink: 0, borderRadius: '50%',
                                                                 background: n.priority === 'critical' ? 'rgba(239, 68, 68, 0.08)' : (n.type === 'message' ? 'rgba(99, 102, 241, 0.08)' : theme.bg || 'rgba(99, 102, 241, 0.05)'),
                                                                 boxShadow: 'inset 1.5px 2px 4px rgba(163, 177, 198, 0.15)',
                                                                 display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                                 marginTop: '2px'
                                                             }}>
                                                                 {React.createElement(Icon, { size: 18, color: n.priority === 'critical' ? '#ef4444' : (n.type === 'message' ? '#6366f1' : theme.primary) })}
                                                             </div>

                                                             <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                                                                 <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem', flexWrap: 'wrap' }}>
                                                                     <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                                                                         <p style={{
                                                                             fontSize: 'clamp(0.82rem, 3.8vw, 0.92rem)', fontWeight: '900', lineHeight: 1.2,
                                                                             color: 'var(--text-main)',
                                                                             margin: 0, letterSpacing: '-0.2px'
                                                                         }}>{n.title || meta.title}</p>
                                                                         {n.priority && n.priority !== 'standard' && (
                                                                             <span style={{ fontSize: '0.6rem', fontWeight: '900', background: n.priority === 'critical' ? '#ef4444' : '#f59e0b', color: '#fff', padding: '2px 8px', borderRadius: '10px', textTransform: 'uppercase', letterSpacing: '0.3px', boxShadow: n.priority === 'critical' ? '0 2px 5px rgba(239,68,68,0.25)' : '0 2px 5px rgba(245,158,11,0.25)' }}>{n.priority}</span>
                                                                         )}
                                                                     </div>
                                                                     <span style={{ fontSize: 'clamp(0.58rem, 2.8vw, 0.68rem)', color: '#64748b', fontWeight: '700', letterSpacing: '0.2px', marginTop: '2px' }}>
                                                                         {(() => {
                                                                             const d = new Date(n.time || n.createdAt?.toMillis?.() || Date.now());
                                                                             const dateStr = d.toLocaleDateString(undefined, { day: '2-digit', month: 'short' }).toUpperCase();
                                                                             const timeStr = d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: true });
                                                                             return `${dateStr} • ${timeStr}`;
                                                                         })()}
                                                                     </span>
                                                                 </div>

                                                                 <p style={{
                                                                     fontSize: 'clamp(0.68rem, 3.2vw, 0.8rem)',
                                                                     color: 'var(--text-muted)',
                                                                     fontWeight: '500', lineHeight: 1.5, margin: 0
                                                                 }}>{n.message}</p>

                                                                 {n.image && (
                                                                     <div style={{ width: '100%', borderRadius: '14px', overflow: 'hidden', marginTop: '0.4rem', border: '1px solid rgba(0,0,0,0.05)' }}>
                                                                         <img src={n.image} alt={n?.title ? `${n.title} notification image` : "Notification image"} style={{ width: '100%', height: 'auto', maxHeight: '250px', objectFit: 'cover' }} onError={e => e.target.style.display = 'none'} />
                                                                     </div>
                                                                 )}

                                                                 {getNotifLink(n) && (
                                                                     <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.4rem' }}>
                                                                         <div className="view-details-btn" style={{
                                                                             display: 'flex',
                                                                             alignItems: 'center',
                                                                             gap: '0.4rem',
                                                                             background: '#ffffff',
                                                                             border: '1px solid rgba(0, 0, 0, 0.06)',
                                                                             padding: '6px 14px',
                                                                             borderRadius: '50px',
                                                                             color: theme.primary,
                                                                             fontSize: 'clamp(0.55rem, 2.2vw, 0.62rem)',
                                                                             fontWeight: '900',
                                                                             letterSpacing: '0.8px',
                                                                             textTransform: 'uppercase',
                                                                             boxShadow: '0 2px 4px rgba(0,0,0,0.03), inset 0 1px 0 #ffffff',
                                                                             transition: 'all 0.2s ease'
                                                                         }}>
                                                                             <span>View Details</span>
                                                                             <ChevronRight size={12} strokeWidth={3} />
                                                                         </div>
                                                                     </div>
                                                                 )}
                                                             </div>
                                                         </div>
                                                     </motion.div>
                                                );
                                            })}
                                        </AnimatePresence>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </motion.div>
                </div>
            </div>

            {createPortal(
                <AnimatePresence>
                    {undoNotif && (
                        <motion.div
                            initial={{ opacity: 0, y: 50, scale: 0.9 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 50, scale: 0.9 }}
                            onClick={handleUndo}
                            style={{
                                position: 'fixed',
                                bottom: '100px',
                                left: '50%',
                                transform: 'translateX(-50%)',
                                zIndex: 10000,
                                background: '#111827',
                                color: 'white',
                                padding: '0.75rem 1.25rem',
                                borderRadius: '20px',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '1.5rem',
                                boxShadow: '0 20px 40px rgba(0,0,0,0.3), 0 0 0 1px rgba(255,255,255,0.1)',
                                minWidth: '280px',
                                justifyContent: 'space-between',
                                cursor: 'pointer'
                            }}
                        >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                <div style={{ position: 'relative', width: '24px', height: '24px' }}>
                                    <svg style={{ transform: 'rotate(-90deg)', width: '24px', height: '24px' }}>
                                        <circle
                                            cx="12"
                                            cy="12"
                                            r="10"
                                            stroke="rgba(255,255,255,0.2)"
                                            strokeWidth="2"
                                            fill="none"
                                        />
                                        <motion.circle
                                            cx="12"
                                            cy="12"
                                            r="10"
                                            stroke="#10b981"
                                            strokeWidth="2"
                                            fill="none"
                                            initial={{ pathLength: 1 }}
                                            animate={{ pathLength: 0 }}
                                            transition={{ duration: 6, ease: "linear" }}
                                        />
                                    </svg>
                                    <Trash2 size={12} style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', color: 'rgba(255,255,255,0.6)' }} />
                                </div>
                                <span style={{ fontSize: '0.85rem', fontWeight: '700' }}>Alert deleted</span>
                            </div>
                            <button
                                style={{
                                    background: 'rgba(255,255,255,0.1)',
                                    border: 'none',
                                    color: '#10b981',
                                    padding: '0.4rem 1rem',
                                    borderRadius: '12px',
                                    fontSize: '0.75rem',
                                    fontWeight: '900',
                                    textTransform: 'uppercase',
                                    letterSpacing: '0.5px',
                                    cursor: 'pointer',
                                    transition: 'all 0.2s'
                                }}
                                onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.2)'}
                                onMouseLeave={e => e.currentTarget.style.background = 'rgba(255,255,255,0.1)'}
                            >
                                Undo
                            </button>
                        </motion.div>
                    )}
                </AnimatePresence>,
                document.body
            )}

            <AnimatePresence>
                {selectedNotifs.length > 0 && (
                    <motion.div
                        initial={{ opacity: 0, y: 50, x: '-50%' }}
                        animate={{ opacity: 1, y: 0, x: '-50%' }}
                        exit={{ opacity: 0, y: 50, x: '-50%' }}
                        className="mobile-selection-bar"
                        style={{
                            position: 'fixed',
                            bottom: '24px',
                            left: '50%',
                            zIndex: 9999,
                            background: 'rgba(255, 255, 255, 0.96)',
                            backdropFilter: 'blur(10px)',
                            WebkitBackdropFilter: 'blur(10px)',
                            borderRadius: '50px',
                            padding: '10px 18px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '12px',
                            boxShadow: '0 20px 40px rgba(0, 0, 0, 0.18), var(--shadow-dark), var(--shadow-light)',
                            border: '2px solid var(--primary)',
                            width: 'calc(100% - 32px)',
                            maxWidth: '450px',
                            justifyContent: 'space-between'
                        }}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <div style={{
                                background: 'var(--primary)',
                                color: 'white',
                                fontSize: '0.8rem',
                                fontWeight: '900',
                                width: '24px',
                                height: '24px',
                                borderRadius: '50%',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center'
                            }}>
                                {selectedNotifs.length}
                            </div>
                            <span style={{ fontSize: '0.75rem', fontWeight: '800', color: 'var(--text-muted)' }}>Selected</span>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <button
                                onClick={selectAllNotifs}
                                style={{
                                    background: 'rgba(79, 70, 229, 0.05)',
                                    border: '1px solid rgba(79, 70, 229, 0.1)',
                                    color: 'var(--primary)',
                                    fontSize: '0.7rem',
                                    fontWeight: '900',
                                    cursor: 'pointer',
                                    padding: '8px 14px',
                                    borderRadius: '50px',
                                    textTransform: 'uppercase',
                                    letterSpacing: '0.5px'
                                }}
                            >
                                {selectedNotifs.length === filteredNotifications.length ? 'Deselect All' : 'Select All'}
                            </button>
                            <button
                                onClick={() => setShowMultiDeleteConfirm(true)}
                                style={{
                                    background: '#fee2e2',
                                    border: '1px solid rgba(239, 68, 68, 0.2)',
                                    color: '#ef4444',
                                    fontSize: '0.7rem',
                                    fontWeight: '900',
                                    cursor: 'pointer',
                                    padding: '8px 14px',
                                    borderRadius: '50px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                    textTransform: 'uppercase',
                                    letterSpacing: '0.5px'
                                }}
                            >
                                <Trash2 size={12} strokeWidth={2.5} /> Delete
                            </button>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            <ConfirmModal
                isOpen={showClearModal}
                title="Clear All Alerts?"
                message="Are you sure you want to permanently delete all your notifications? This action cannot be undone."
                confirmText="Clear All"
                onConfirm={handleClearAll}
                onCancel={() => setShowClearModal(false)}
            />

            <ConfirmModal
                isOpen={showMultiDeleteConfirm}
                title={`Delete ${selectedNotifs.length} Alerts?`}
                message={`Are you sure you want to delete these ${selectedNotifs.length} notifications? This action cannot be undone.`}
                confirmText="Delete All"
                onConfirm={handleDeleteMultiple}
                onCancel={() => setShowMultiDeleteConfirm(false)}
                type="warning"
            />
        </div>
    );
};

export default Notifications;
