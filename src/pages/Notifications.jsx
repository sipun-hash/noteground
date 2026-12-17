import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../context/AuthContext';
import {
    Download, Zap, AlertTriangle, Bell, Trash2, CheckCircle2, Inbox,
    Info, Shield, Star, Heart, Flag, AlertOctagon, Sparkles, Smile, Rocket, Award,
    Gift, MessageSquare, ChevronLeft, ChevronDown, Check, CheckCheck, X
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { db } from '../services/firebase';
import { updateDoc, deleteDoc, writeBatch, doc, runTransaction } from 'firebase/firestore';
import { ConfirmModal } from '../components/Feedback';
import SEO from '../components/SEO';

const ICON_MAP = {
    Bell, Info, Shield, Zap, Star, Heart, Flag, AlertOctagon, Sparkles, Smile, Rocket,
    Award, Gift, AlertTriangle, MessageSquare, Download, success: CheckCircle2
};

const CATEGORY_THEMES = {
    update: {
        label: 'Update',
        primary: '#4f46e5',
        bg: 'rgba(79, 70, 229, 0.08)',
        icon: Rocket
    },
    critical: {
        label: 'Critical',
        primary: '#dc2626',
        bg: 'rgba(220, 38, 38, 0.08)',
        icon: AlertTriangle
    },
    report: {
        label: 'Compliance',
        primary: '#e11d48',
        bg: 'rgba(225, 29, 72, 0.08)',
        icon: Flag
    },
    download: {
        label: 'Activity',
        primary: '#059669',
        bg: 'rgba(5, 150, 105, 0.08)',
        icon: Download
    },
    credit: {
        label: 'Credits',
        primary: '#d97706',
        bg: 'rgba(217, 119, 6, 0.08)',
        icon: Zap
    },
    award: {
        label: 'Reward',
        primary: '#b45309',
        bg: 'rgba(180, 83, 9, 0.08)',
        icon: Award
    },
    alert: {
        label: 'Security',
        primary: '#dc2626',
        bg: 'rgba(220, 38, 38, 0.08)',
        icon: Shield
    },
    message: {
        label: 'Message',
        primary: '#475569',
        bg: 'rgba(71, 85, 105, 0.08)',
        icon: MessageSquare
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

const getCategoryMetadata = (n) => {
    const type = n.type || 'message';
    if (n.priority === 'critical' || type === 'alert') {
        return CATEGORY_THEMES.critical;
    }
    return CATEGORY_THEMES[type] || {
        label: n.title || 'Notice',
        primary: '#4f46e5',
        bg: 'rgba(79, 70, 229, 0.08)',
        icon: Bell
    };
};

const formatTimeLabel = (timestamp) => {
    if (!timestamp) return 'Now';
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const timePart = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

    if (diffMins < 1) return 'Now';
    if (diffMins < 60) return `${diffMins}m`;
    if (diffHours < 24 && date.toDateString() === now.toDateString()) {
        return `Today · ${timePart}`;
    }
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    if (date.toDateString() === yesterday.toDateString()) {
        return `Yest · ${timePart}`;
    }
    return `${date.toLocaleDateString([], { month: 'short', day: 'numeric' })} · ${timePart}`;
};

const HOLD_DELAY_MS = 140;
const HOLD_DURATION_MS = 320;
const SWIPE_SNAP_X = -88;
const SWIPE_MIN_OPEN_X = -34;

const NotificationCard = ({
    notif,
    meta,
    timeString,
    showCheckbox,
    isSelected,
    isExpanded,
    isSwipedOpen,
    showSwipeHint,
    onSwipeOpenChange,
    onCancelSwipeHint,
    onToggleExpand,
    onToggleSelection,
    onMarkSingleAsRead,
    onDelete
}) => {
    const [dragX, setDragX] = useState(0);
    const [isDragging, setIsDragging] = useState(false);
    const [isHolding, setIsHolding] = useState(false);
    const [isOverflowing, setIsOverflowing] = useState(false);

    const subtitleRef = useRef(null);
    const pointerActiveRef = useRef(false);
    const pointerIdRef = useRef(null);
    const startXRef = useRef(0);
    const startYRef = useRef(0);
    const baseOffsetRef = useRef(0);
    const dragXRef = useRef(0);
    const swipeLockedRef = useRef(false);
    const suppressClickRef = useRef(false);
    const holdDelayTimerRef = useRef(null);
    const holdFinishTimerRef = useRef(null);

    const clearHoldTimers = () => {
        if (holdDelayTimerRef.current) {
            clearTimeout(holdDelayTimerRef.current);
            holdDelayTimerRef.current = null;
        }
        if (holdFinishTimerRef.current) {
            clearTimeout(holdFinishTimerRef.current);
            holdFinishTimerRef.current = null;
        }
        setIsHolding(false);
    };

    useEffect(() => {
        return () => {
            if (holdDelayTimerRef.current) clearTimeout(holdDelayTimerRef.current);
            if (holdFinishTimerRef.current) clearTimeout(holdFinishTimerRef.current);
        };
    }, []);

    useEffect(() => {
        if (isExpanded) return;
        const el = subtitleRef.current;
        if (!el) return;

        const measure = () => {
            setIsOverflowing(el.scrollWidth > el.clientWidth + 1);
        };

        const rafId = requestAnimationFrame(measure);
        let observer;
        if (typeof ResizeObserver !== 'undefined') {
            observer = new ResizeObserver(measure);
            observer.observe(el);
        }

        return () => {
            cancelAnimationFrame(rafId);
            if (observer) observer.disconnect();
        };
    }, [notif.message, isExpanded]);

    const canExpand = isOverflowing || Boolean(notif.image);
    const showArrow = canExpand || isExpanded;
    const MetaIcon = (notif.icon && ICON_MAP[notif.icon]) || meta.icon || Bell;

    const handlePointerDown = (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        if (e.target.closest('button, a, .notif-checkbox-box')) return;

        onCancelSwipeHint?.();

        pointerActiveRef.current = true;
        pointerIdRef.current = e.pointerId;
        startXRef.current = e.clientX;
        startYRef.current = e.clientY;
        baseOffsetRef.current = isSwipedOpen ? SWIPE_SNAP_X : 0;
        dragXRef.current = baseOffsetRef.current;
        swipeLockedRef.current = false;
        suppressClickRef.current = false;

        clearHoldTimers();

        if (!isSwipedOpen) {
            holdDelayTimerRef.current = setTimeout(() => {
                if (!pointerActiveRef.current || swipeLockedRef.current) return;
                setIsHolding(true);
                suppressClickRef.current = true;

                holdFinishTimerRef.current = setTimeout(() => {
                    pointerActiveRef.current = false;
                    clearHoldTimers();
                    if (typeof navigator !== 'undefined' && navigator.vibrate) {
                        navigator.vibrate(15);
                    }
                    onToggleSelection(notif);
                }, HOLD_DURATION_MS);
            }, HOLD_DELAY_MS);
        }
    };

    const handlePointerMove = (e) => {
        if (!pointerActiveRef.current || e.pointerId !== pointerIdRef.current) return;

        const dx = e.clientX - startXRef.current;
        const dy = e.clientY - startYRef.current;

        if (Math.hypot(dx, dy) > 8) {
            clearHoldTimers();
        }

        if (!swipeLockedRef.current) {
            if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
                pointerActiveRef.current = false;
                clearHoldTimers();
                return;
            }

            const wantsHorizontal = isSwipedOpen
                ? (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.1)
                : (dx < -10 && Math.abs(dx) > Math.abs(dy) * 1.15);

            if (wantsHorizontal) {
                swipeLockedRef.current = true;
                suppressClickRef.current = true;
                clearHoldTimers();
                setIsDragging(true);
                try {
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                } catch {
                    // Pointer capture optional
                }
            }
        }

        if (swipeLockedRef.current) {
            const nextX = Math.min(0, Math.max(-140, baseOffsetRef.current + dx));
            dragXRef.current = nextX;
            setDragX(nextX);
        }
    };

    const finishPointerGesture = (e) => {
        if (!pointerActiveRef.current || (e && e.pointerId !== pointerIdRef.current)) return;

        pointerActiveRef.current = false;
        clearHoldTimers();

        if (e) {
            try {
                if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                }
            } catch {
                // Ignore release error
            }
        }

        if (swipeLockedRef.current) {
            setIsDragging(false);
            const finalX = dragXRef.current;
            const shouldOpen = finalX <= SWIPE_MIN_OPEN_X;
            onSwipeOpenChange(shouldOpen);
            dragXRef.current = 0;
            setDragX(0);
        }
    };

    const handleCardClick = () => {
        if (suppressClickRef.current) {
            suppressClickRef.current = false;
            return;
        }
        onCancelSwipeHint?.();
        if (isSwipedOpen) {
            onSwipeOpenChange(false);
            return;
        }
        if (showCheckbox) {
            onToggleSelection(notif);
            return;
        }
        if (canExpand || isExpanded) {
            onToggleExpand(getNotifId(notif));
        }
    };

    const effectiveDragX = isDragging
        ? dragX
        : (showSwipeHint ? SWIPE_SNAP_X : (isSwipedOpen ? SWIPE_SNAP_X : 0));

    const revealProgress = Math.min(1, Math.abs(effectiveDragX) / Math.abs(SWIPE_SNAP_X));

    return (
        <div className={`notif-card-shell ${!notif.read ? 'unread' : ''} ${isSelected ? 'selected' : ''} ${isHolding ? 'is-holding' : ''}`}>
            {/* Swipe-left red danger reveal layer */}
            <div
                className="notif-swipe-danger"
                style={{ opacity: effectiveDragX < -3 ? 1 : 0, pointerEvents: effectiveDragX < -30 ? 'auto' : 'none' }}
            >
                <button
                    type="button"
                    className="notif-swipe-delete-btn"
                    onClick={(e) => {
                        e.stopPropagation();
                        onSwipeOpenChange(false);
                        onDelete(e, notif);
                    }}
                    style={{ transform: `scale(${0.86 + revealProgress * 0.14})` }}
                    aria-label="Delete notification"
                >
                    <Trash2 size={15} strokeWidth={2.3} />
                    <span>Delete</span>
                </button>
            </div>

            {/* Foreground Draggable / Press-and-Hold Card */}
            <div
                className={`notif-card-foreground ${!notif.read ? 'unread' : ''} ${isSelected ? 'selected' : ''} ${isDragging ? 'is-dragging' : ''} ${showSwipeHint ? 'is-hinting' : ''} ${isHolding ? 'is-holding' : ''}`}
                style={{ transform: `translate3d(${effectiveDragX}px, 0, 0)` }}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={finishPointerGesture}
                onPointerCancel={finishPointerGesture}
                onClick={handleCardClick}
                onContextMenu={(e) => {
                    e.preventDefault();
                    onCancelSwipeHint?.();
                    if (pointerActiveRef.current || isHolding) return;
                    if (isSwipedOpen) {
                        onSwipeOpenChange(false);
                        return;
                    }
                    onToggleSelection(notif);
                }}
            >
                <div className="notif-row-main">
                    {showCheckbox ? (
                        <div
                            className={`notif-checkbox-box ${isSelected ? 'checked' : ''}`}
                            onClick={(e) => {
                                e.stopPropagation();
                                onToggleSelection(notif);
                            }}
                            aria-label="Select notification"
                        >
                            {isSelected && <Check size={13} strokeWidth={3.5} />}
                        </div>
                    ) : (
                        <span className="notif-leading-icon" style={{ color: meta.primary }} aria-hidden="true">
                            <MetaIcon size={18} strokeWidth={2.2} />
                        </span>
                    )}

                    <div className="notif-row-content">
                        <div className="notif-row-title-line">
                            <span className="notif-row-title">
                                {notif.title || meta.label}
                            </span>
                            {!notif.read && <span className="notif-unread-dot" title="Unread" />}
                        </div>
                        {!isExpanded && (
                            <p ref={subtitleRef} className="notif-row-subtitle">
                                {notif.message}
                            </p>
                        )}
                    </div>

                    <div className="notif-row-aside">
                        {isHolding ? (
                            <span className="notif-hold-pill">
                                <Check size={11} strokeWidth={3} />
                                Selecting...
                            </span>
                        ) : showArrow ? (
                            <button
                                type="button"
                                className={`notif-row-chevron-btn ${isExpanded ? 'expanded' : ''}`}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onToggleExpand(getNotifId(notif));
                                }}
                                aria-label={isExpanded ? 'Collapse notification' : 'Expand notification'}
                            >
                                <ChevronDown size={17} strokeWidth={2.2} />
                            </button>
                        ) : null}
                        <span className="notif-time-aside">{timeString}</span>
                    </div>
                </div>

                {/* Press & Hold Selection Progress Bar */}
                {isHolding && (
                    <div className="notif-hold-track" aria-hidden="true">
                        <div className="notif-hold-fill" />
                    </div>
                )}

                {/* Accordion Expanded Details */}
                {isExpanded && (
                    <div className={`notif-expanded-body ${showCheckbox ? 'with-checkbox' : ''}`}>
                            <p className="notif-full-message">
                                {notif.message}
                            </p>

                            {notif.image && (
                                <div style={{ maxWidth: '360px', borderRadius: '8px', overflow: 'hidden', border: '1px solid #e2e8f0', marginTop: '0.2rem' }}>
                                    <img
                                        src={notif.image}
                                        alt={notif.title || "Notification"}
                                        style={{ width: '100%', maxHeight: '180px', objectFit: 'cover', display: 'block' }}
                                        onError={(e) => { e.target.style.display = 'none'; }}
                                    />
                                </div>
                            )}

                            {!notif.read && (
                                <div className="notif-expanded-actions">
                                    <button
                                        onClick={(e) => onMarkSingleAsRead(e, notif)}
                                        className="notif-action-btn-sm"
                                    >
                                        <Check size={12} strokeWidth={2.4} />
                                        <span>Mark Read</span>
                                    </button>
                                </div>
                            )}
                        </div>
                    )}
            </div>
        </div>
    );
};

const Notifications = () => {
    const { userProfile, currentUser } = useAuth();
    const navigate = useNavigate();
    const [showClearModal, setShowClearModal] = useState(false);
    const [hiddenIds, setHiddenIds] = useState(new Set());
    const [undoNotif, setUndoNotif] = useState(null);
    const undoTimerRef = useRef(null);
    const [selectedNotifs, setSelectedNotifs] = useState([]);
    const [showMultiDeleteConfirm, setShowMultiDeleteConfirm] = useState(false);
    const [expandedIds, setExpandedIds] = useState(new Set());
    const [filter, setFilter] = useState('all');
    const [swipedNotifId, setSwipedNotifId] = useState(null);
    const [swipeHintId, setSwipeHintId] = useState(null);
    const hasPlayedSwipeHintRef = useRef(false);
    const [renderNow] = useState(() => Date.now());

    const notifications = userProfile?.notifications?.length
        ? [...userProfile.notifications]
            .filter(n => !hiddenIds.has(getNotifId(n)))
            .sort((a, b) => new Date(b.time || b.createdAt?.toMillis?.() || renderNow) - new Date(a.time || a.createdAt?.toMillis?.() || renderNow))
        : [];

    const totalCount = notifications.length;
    const unreadCount = notifications.filter(n => !n.read).length;
    const criticalCount = notifications.filter(n => n.priority === 'critical' || n.type === 'alert' || n.type === 'report').length;
    const updatesCount = notifications.filter(n => n.type === 'update').length;
    const activityCount = notifications.filter(n => n.type === 'download').length;
    const accountCount = notifications.filter(n => n.type === 'credit' || n.type === 'award').length;
    const messagesCount = notifications.filter(n => n.type === 'message').length;

    const filteredNotifications = notifications.filter(n => {
        if (filter === 'all') return true;
        if (filter === 'unread') return !n.read;
        if (filter === 'critical') return n.priority === 'critical' || n.type === 'alert' || n.type === 'report';
        if (filter === 'updates') return n.type === 'update';
        if (filter === 'activity') return n.type === 'download';
        if (filter === 'account') return n.type === 'credit' || n.type === 'award';
        if (filter === 'messages') return n.type === 'message';
        return true;
    });

    const pendingUndoRef = useRef(null);
    const finalizeDeleteRef = useRef(null);

    // One-time smooth swipe-left hint animation on first card when entering page
    const firstNotifId = notifications.length > 0 ? getNotifId(notifications[0]) : null;
    useEffect(() => {
        if (!firstNotifId || hasPlayedSwipeHintRef.current) return;
        hasPlayedSwipeHintRef.current = true;

        let hideTimer;
        const showTimer = setTimeout(() => {
            setSwipeHintId(firstNotifId);
            hideTimer = setTimeout(() => {
                setSwipeHintId(null);
            }, 950);
        }, 420);

        return () => {
            clearTimeout(showTimer);
            if (hideTimer) clearTimeout(hideTimer);
        };
    }, [firstNotifId]);

    const mutateDocNotificationsTx = useCallback(async (uid, mutator) => {
        const userRef = doc(db, 'users', uid);
        await runTransaction(db, async (transaction) => {
            const snap = await transaction.get(userRef);
            if (!snap.exists()) return;
            const current = Array.isArray(snap.data()?.notifications) ? snap.data().notifications : [];
            const next = mutator(current);
            if (next) {
                transaction.update(userRef, { notifications: next });
            }
        });
    }, []);

    // Mark all as read (partitions legacy/self array vs subcollection inbox docs)
    const markAllAsRead = useCallback(async () => {
        if (!currentUser || !userProfile?.notifications?.some(n => !n.read)) return;
        try {
            const docNotifs = userProfile.notifications.filter(n => n._notifSource !== 'subcollection');
            const subUnread = userProfile.notifications.filter(n => n._notifSource === 'subcollection' && !n.read && n._docId);

            if (docNotifs.some(n => !n.read)) {
                await mutateDocNotificationsTx(currentUser.uid, (live) => {
                    if (!live.some(n => !n.read)) return null;
                    return live.map(n => ({ ...n, read: true }));
                });
            }
            if (subUnread.length > 0) {
                const batch = writeBatch(db);
                subUnread.forEach(n => {
                    batch.update(doc(db, 'users', currentUser.uid, 'notifications', n._docId), { read: true });
                });
                await batch.commit();
            }
        } catch (error) {
            console.error("Error marking all notifications as read:", error);
        }
    }, [currentUser, userProfile, mutateDocNotificationsTx]);

    const markSingleAsRead = async (e, notif) => {
        if (e) e.stopPropagation();
        if (!currentUser || !userProfile) return;
        const notifId = getNotifId(notif);
        try {
            if (notif._notifSource === 'subcollection' && notif._docId) {
                await updateDoc(doc(db, 'users', currentUser.uid, 'notifications', notif._docId), { read: true });
                return;
            }
            await mutateDocNotificationsTx(currentUser.uid, (live) =>
                live.map(n => (getNotifId(n) === notifId ? { ...n, read: true } : n))
            );
        } catch (error) {
            console.error("Error marking notification as read:", error);
        }
    };

    // Auto mark as read after 4 seconds of viewing the page
    useEffect(() => {
        const timer = setTimeout(() => {
            if (currentUser && userProfile?.notifications?.some(n => !n.read)) {
                markAllAsRead();
            }
        }, 4000);
        return () => clearTimeout(timer);
    }, [currentUser, userProfile?.notifications, markAllAsRead]);

    const finalizeDelete = useCallback(async (notif) => {
        if (!currentUser || !notif) return;
        const notifId = getNotifId(notif);
        try {
            if (notif._notifSource === 'subcollection' && notif._docId) {
                await deleteDoc(doc(db, 'users', currentUser.uid, 'notifications', notif._docId));
            } else {
                await mutateDocNotificationsTx(currentUser.uid, (live) =>
                    live.filter(n => getNotifId(n) !== notifId)
                );
            }
            setHiddenIds(prev => {
                const next = new Set(prev);
                next.delete(notifId);
                return next;
            });
        } catch (error) {
            console.error("Error deleting notification:", error);
        }
    }, [currentUser, mutateDocNotificationsTx]);

    useEffect(() => {
        finalizeDeleteRef.current = finalizeDelete;
    }, [finalizeDelete]);

    // Flush any pending undoable delete & cleanup timers on unmount
    useEffect(() => {
        return () => {
            if (undoTimerRef.current) {
                clearTimeout(undoTimerRef.current);
                undoTimerRef.current = null;
            }
            if (pendingUndoRef.current && finalizeDeleteRef.current) {
                const pending = pendingUndoRef.current;
                pendingUndoRef.current = null;
                finalizeDeleteRef.current(pending);
            }
        };
    }, []);

    const handleDelete = (e, notif) => {
        if (e) e.stopPropagation();
        if (!currentUser || !userProfile) return;
        const notifId = getNotifId(notif);

        if (pendingUndoRef.current) {
            if (undoTimerRef.current) {
                clearTimeout(undoTimerRef.current);
                undoTimerRef.current = null;
            }
            const previousPending = pendingUndoRef.current;
            pendingUndoRef.current = null;
            finalizeDelete(previousPending);
        }

        setHiddenIds(prev => new Set(prev).add(notifId));
        pendingUndoRef.current = notif;
        setUndoNotif(notif);

        undoTimerRef.current = setTimeout(() => {
            pendingUndoRef.current = null;
            undoTimerRef.current = null;
            finalizeDelete(notif);
            setUndoNotif(null);
        }, 6000);
    };

    const handleUndo = (e) => {
        if (e) e.stopPropagation();
        if (undoTimerRef.current) {
            clearTimeout(undoTimerRef.current);
            undoTimerRef.current = null;
        }
        const pending = pendingUndoRef.current || undoNotif;
        pendingUndoRef.current = null;
        if (pending) {
            const notifId = getNotifId(pending);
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
            const subNotifs = userProfile.notifications.filter(n => n._notifSource === 'subcollection' && n._docId);
            await updateDoc(doc(db, 'users', currentUser.uid), { notifications: [] });
            if (subNotifs.length > 0) {
                const batch = writeBatch(db);
                subNotifs.forEach(n => {
                    batch.delete(doc(db, 'users', currentUser.uid, 'notifications', n._docId));
                });
                await batch.commit();
            }
            setShowClearModal(false);
            setSelectedNotifs([]);
        } catch (error) {
            console.error("Error clearing notifications:", error);
        }
    };

    const toggleSelection = (notif) => {
        const notifId = getNotifId(notif);
        if (selectedNotifs.find(n => getNotifId(n) === notifId)) {
            const next = selectedNotifs.filter(n => getNotifId(n) !== notifId);
            setSelectedNotifs(next);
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

    const toggleExpand = (notifId) => {
        setExpandedIds(prev => {
            const next = new Set(prev);
            if (next.has(notifId)) next.delete(notifId);
            else next.add(notifId);
            return next;
        });
    };

    const handleDeleteMultiple = async () => {
        if (!currentUser || !userProfile || selectedNotifs.length === 0) return;
        try {
            const selectedIds = new Set(selectedNotifs.map(n => getNotifId(n)));
            const subToDelete = selectedNotifs.filter(n => n._notifSource === 'subcollection' && n._docId);
            const hasDocDelete = selectedNotifs.some(n => n._notifSource !== 'subcollection');
            if (hasDocDelete) {
                await mutateDocNotificationsTx(currentUser.uid, (live) =>
                    live.filter(n => !selectedIds.has(getNotifId(n)))
                );
            }
            if (subToDelete.length > 0) {
                const batch = writeBatch(db);
                subToDelete.forEach(n => {
                    batch.delete(doc(db, 'users', currentUser.uid, 'notifications', n._docId));
                });
                await batch.commit();
            }
            setSelectedNotifs([]);
            setShowMultiDeleteConfirm(false);
        } catch (error) {
            console.error("Error deleting multiple notifications:", error);
        }
    };

    const handleMarkMultipleRead = async () => {
        if (!currentUser || !userProfile || selectedNotifs.length === 0) return;
        try {
            const selectedIds = new Set(selectedNotifs.map(n => getNotifId(n)));
            const subToRead = selectedNotifs.filter(n => n._notifSource === 'subcollection' && n._docId && !n.read);
            const hasDocRead = selectedNotifs.some(n => n._notifSource !== 'subcollection');
            if (hasDocRead) {
                await mutateDocNotificationsTx(currentUser.uid, (live) =>
                    live.map(n => (selectedIds.has(getNotifId(n)) ? { ...n, read: true } : n))
                );
            }
            if (subToRead.length > 0) {
                const batch = writeBatch(db);
                subToRead.forEach(n => {
                    batch.update(doc(db, 'users', currentUser.uid, 'notifications', n._docId), { read: true });
                });
                await batch.commit();
            }
            setSelectedNotifs([]);
        } catch (error) {
            console.error("Error marking selected notifications as read:", error);
        }
    };

    // Date Grouping
    const groupedNotifs = filteredNotifications.reduce((groups, notif) => {
        const notifDate = new Date(notif.time || notif.createdAt?.toMillis?.() || renderNow);
        const today = new Date(renderNow);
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
        { id: 'all', label: 'All', count: totalCount },
        ...(unreadCount > 0 ? [{ id: 'unread', label: 'Unread', count: unreadCount, isUnread: true }] : []),
        { id: 'updates', label: 'Updates', count: updatesCount, icon: Rocket },
        { id: 'activity', label: 'Downloads', count: activityCount, icon: Download },
        { id: 'account', label: 'Credits', count: accountCount, icon: Zap },
        ...(criticalCount > 0 ? [{ id: 'critical', label: 'Critical', count: criticalCount, icon: AlertTriangle }] : []),
        ...(messagesCount > 0 ? [{ id: 'messages', label: 'Messages', count: messagesCount, icon: MessageSquare }] : [])
    ];

    return (
        <div className="notif-page-root">
            <SEO
                title="Notifications"
                description="View and manage your alerts, updates, compliance notifications, download activity, and earned credits on Noteground."
                noindex={true}
            />

            <style>{`
                .notif-page-root {
                    width: 100%;
                    background: radial-gradient(circle at 85% 0%, rgba(124, 58, 237, 0.05) 0%, transparent 45%), #f8fafc;
                    padding: 0 1.25rem 2.5rem;
                    font-family: var(--font-main, 'Outfit', sans-serif);
                    box-sizing: border-box;
                }

                /* ── Container ── */
                .notif-feed-container {
                    width: 100%;
                    max-width: 1180px;
                    margin: 0 auto;
                }

                /* ── Sticky Top Bar (Clean, No Hairline Border) ── */
                .notif-sticky-header {
                    position: sticky;
                    top: 0;
                    z-index: 100;
                    background: rgba(248, 250, 252, 0.88);
                    backdrop-filter: blur(16px);
                    -webkit-backdrop-filter: blur(16px);
                    margin: 0 -1.25rem 0.9rem;
                    padding: 0.85rem 1.25rem;
                }

                .notif-header-top-row {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.5rem;
                    flex-wrap: nowrap;
                    margin-bottom: 0;
                    max-width: 1180px;
                    margin-left: auto;
                    margin-right: auto;
                }

                .notif-header-left {
                    display: flex;
                    align-items: center;
                    gap: 0.45rem;
                    min-width: 0;
                    flex: 1;
                }

                .notif-back-btn {
                    background: transparent;
                    border: none;
                    padding: 4px 2px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    color: #0f172a;
                    transition: transform 0.15s ease, color 0.15s ease;
                    flex-shrink: 0;
                }

                .notif-back-btn:hover {
                    color: #7c3aed;
                    transform: translateX(-2px);
                }

                .notif-title-group {
                    display: flex;
                    align-items: center;
                    gap: 0.45rem;
                    min-width: 0;
                }

                .notif-main-heading {
                    font-size: 1.02rem;
                    font-weight: 650;
                    letter-spacing: -0.02em;
                    color: #0f172a;
                    margin: 0;
                    white-space: nowrap;
                }

                .notif-chip-badge {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.3rem;
                    padding: 2px 8px;
                    border-radius: 999px;
                    font-size: 0.66rem;
                    font-weight: 600;
                    background: #ede9fe;
                    color: #5b21b6;
                    border: 1px solid rgba(124, 58, 237, 0.16);
                    white-space: nowrap;
                    flex-shrink: 0;
                }

                .notif-header-actions {
                    display: flex;
                    align-items: center;
                    gap: 0.38rem;
                    flex-wrap: nowrap;
                    flex-shrink: 0;
                }

                .notif-btn-action {
                    height: 31px;
                    padding: 0 0.78rem;
                    border-radius: 999px;
                    font-size: 0.73rem;
                    font-weight: 550;
                    border: 1px solid rgba(124, 58, 237, 0.14);
                    background: linear-gradient(180deg, #ffffff 0%, #faf8ff 100%);
                    color: #334155;
                    cursor: pointer;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    gap: 0.32rem;
                    white-space: nowrap;
                    flex-shrink: 0;
                    box-shadow: 0 2px 6px rgba(124, 58, 237, 0.06), inset 0 1px 0 #ffffff;
                    touch-action: manipulation;
                    transition: all 0.15s ease;
                }

                .notif-btn-action:hover {
                    border-color: rgba(124, 58, 237, 0.3);
                    color: #5b21b6;
                }

                .notif-btn-action.sound-active {
                    background: linear-gradient(135deg, #f5f3ff 0%, #ede9fe 100%);
                    color: #6d28d9;
                    border-color: rgba(124, 58, 237, 0.24);
                }

                .notif-btn-action.danger:hover {
                    background: #fef2f2;
                    color: #dc2626;
                    border-color: #fecaca;
                }

                /* ── Filter Pills Bar (Mobile <= 900px) ── */
                .notif-filters-track {
                    display: none;
                    align-items: center;
                    gap: 0.4rem;
                    overflow-x: auto;
                    padding: 0.2rem 0;
                    scrollbar-width: none;
                }

                .notif-filters-track::-webkit-scrollbar {
                    display: none;
                }

                /* ── Desktop 2-Column Workspace (Recessed Violet Depth Sidebar + Layered Feed) ── */
                .notif-workspace-grid {
                    display: grid;
                    grid-template-columns: 248px minmax(0, 1fr);
                    gap: 1.25rem;
                    align-items: start;
                    width: 100%;
                }

                .notif-sidebar {
                    position: sticky;
                    top: 68px;
                    background: linear-gradient(135deg, #f5f3ff 0%, #ede9fe 52%, #f3e8ff 100%);
                    border-radius: 20px;
                    border: 1.5px solid rgba(124, 58, 237, 0.16);
                    box-shadow: inset 0 5px 12px rgba(124, 58, 237, 0.09), inset 0 -5px 12px rgba(255, 255, 255, 0.85), 0 8px 22px -12px rgba(124, 58, 237, 0.15);
                    padding: 0.7rem;
                    display: flex;
                    flex-direction: column;
                    gap: 0.28rem;
                }

                .notif-sidebar-heading {
                    font-size: 0.68rem;
                    font-weight: 650;
                    text-transform: uppercase;
                    letter-spacing: 0.06em;
                    color: #6d28d9;
                    padding: 0.25rem 0.65rem 0.4rem;
                    margin: 0;
                    opacity: 0.8;
                }

                .notif-sidebar-item {
                    width: 100%;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.5rem;
                    padding: 0.56rem 0.75rem;
                    border-radius: 12px;
                    border: 1px solid rgba(124, 58, 237, 0.08);
                    background: rgba(255, 255, 255, 0.72);
                    color: #334155;
                    font-size: 0.8rem;
                    font-weight: 550;
                    cursor: pointer;
                    transition: all 0.16s ease;
                    text-align: left;
                }

                .notif-sidebar-item:hover {
                    background: #ffffff;
                    color: #4c1d95;
                    border-color: rgba(124, 58, 237, 0.2);
                }

                .notif-sidebar-item.active {
                    background: linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%);
                    color: #ffffff;
                    border-color: rgba(255, 255, 255, 0.2);
                    box-shadow: 0 5px 14px -4px rgba(124, 58, 237, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.24);
                }

                .notif-sidebar-item-left {
                    display: flex;
                    align-items: center;
                    gap: 0.55rem;
                    min-width: 0;
                }

                .notif-sidebar-count {
                    font-size: 0.68rem;
                    font-weight: 650;
                    padding: 1px 7px;
                    border-radius: 999px;
                    background: #ede9fe;
                    color: #5b21b6;
                }

                .notif-sidebar-item.active .notif-sidebar-count {
                    background: rgba(255, 255, 255, 0.22);
                    color: #ffffff;
                }

                .notif-main-column {
                    min-width: 0;
                    width: 100%;
                }

                .notif-filter-tab {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.4rem;
                    padding: 0.38rem 0.82rem;
                    border-radius: 999px;
                    font-size: 0.74rem;
                    font-weight: 550;
                    border: 1px solid rgba(124, 58, 237, 0.14);
                    background: linear-gradient(180deg, #ffffff 0%, #faf8ff 100%);
                    color: #475569;
                    cursor: pointer;
                    white-space: nowrap;
                    box-shadow: 0 2px 6px rgba(124, 58, 237, 0.05), inset 0 1px 0 #ffffff;
                    transition: all 0.15s ease;
                    flex-shrink: 0;
                }

                .notif-filter-tab:hover {
                    color: #4c1d95;
                    border-color: rgba(124, 58, 237, 0.3);
                }

                .notif-filter-tab.active {
                    background: linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%);
                    color: #ffffff;
                    border-color: rgba(255, 255, 255, 0.2);
                    box-shadow: 0 4px 12px -3px rgba(124, 58, 237, 0.38), inset 0 1px 0 rgba(255, 255, 255, 0.22);
                }

                .notif-filter-count {
                    font-size: 0.65rem;
                    font-weight: 650;
                    padding: 1px 6px;
                    border-radius: 12px;
                    background: #ede9fe;
                    color: #5b21b6;
                }

                .notif-filter-tab.active .notif-filter-count {
                    background: rgba(255, 255, 255, 0.22);
                    color: #ffffff;
                }

                /* ── Group Section Dividers ── */
                .notif-group-header {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    margin: 0 0.25rem 0.45rem;
                }

                .notif-group-block + .notif-group-block {
                    margin-top: 1.15rem;
                }

                .notif-group-title {
                    font-size: 0.7rem;
                    font-weight: 650;
                    text-transform: uppercase;
                    letter-spacing: 0.06em;
                    color: #6d28d9;
                    opacity: 0.85;
                    margin: 0;
                }

                /* ── Layered Depth Notification Feed Container (Square Corners) ── */
                .notif-list-container {
                    display: flex;
                    flex-direction: column;
                    gap: 0;
                    background: linear-gradient(180deg, #ffffff 0%, #faf8ff 100%);
                    border-radius: 0;
                    border: 1px solid rgba(124, 58, 237, 0.14);
                    box-shadow: 0 10px 24px -14px rgba(124, 58, 237, 0.14), inset 0 1px 0 #ffffff;
                    overflow: hidden;
                }

                .notif-empty-state {
                    background: linear-gradient(135deg, #f5f3ff 0%, #ede9fe 52%, #f3e8ff 100%);
                    border-radius: 20px;
                    border: 1.5px solid rgba(124, 58, 237, 0.16);
                    box-shadow: inset 0 5px 14px rgba(124, 58, 237, 0.09), inset 0 -5px 14px rgba(255, 255, 255, 0.88), 0 10px 24px -14px rgba(124, 58, 237, 0.14);
                }

                /* ── Individual Card Shell (Flush inside group list, Swipe-Left + Hold-Select) ── */
                .notif-card-shell {
                    position: relative;
                    background: transparent;
                    border-bottom: 1px solid rgba(124, 58, 237, 0.08);
                    overflow: hidden;
                    transition: background 0.16s ease;
                }

                .notif-card-shell:last-child {
                    border-bottom: none;
                }

                .notif-card-shell.is-holding {
                    background: #eff6ff;
                }

                .notif-swipe-danger {
                    position: absolute;
                    inset: 0;
                    background: linear-gradient(135deg, #ef4444, #dc2626);
                    display: flex;
                    align-items: center;
                    justify-content: flex-end;
                    padding-right: 0.9rem;
                    z-index: 1;
                    transition: opacity 0.14s ease;
                }

                .notif-swipe-delete-btn {
                    background: transparent;
                    border: none;
                    color: #ffffff;
                    padding: 0.35rem 0.75rem;
                    font-size: 0.72rem;
                    font-weight: 700;
                    display: inline-flex;
                    flex-direction: column;
                    align-items: center;
                    gap: 0.2rem;
                    cursor: pointer;
                    transition: transform 0.15s ease, opacity 0.15s ease;
                }

                .notif-swipe-delete-btn:hover {
                    opacity: 0.88;
                }

                .notif-card-foreground {
                    position: relative;
                    z-index: 2;
                    background: #ffffff;
                    transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), background 0.18s ease;
                    touch-action: pan-y;
                    will-change: transform;
                }

                .notif-card-foreground.is-hinting {
                    transition: transform 0.48s cubic-bezier(0.22, 1, 0.36, 1), background 0.18s ease;
                }

                .notif-card-foreground:hover {
                    background: rgba(124, 58, 237, 0.03);
                }

                .notif-card-foreground.unread {
                    background: #f5f3ff;
                }

                .notif-card-foreground.selected {
                    background: #ede9fe;
                }

                .notif-card-foreground.is-holding {
                    background: #ddd6fe;
                }

                .notif-card-foreground.is-dragging {
                    transition: none;
                }

                .notif-row-main {
                    display: flex;
                    align-items: center;
                    min-height: 68px;
                    padding: 0.95rem 1.05rem;
                    gap: 0.85rem;
                    cursor: pointer;
                    user-select: none;
                    -webkit-user-select: none;
                    -webkit-touch-callout: none;
                    box-sizing: border-box;
                }

                .notif-hold-pill {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.3rem;
                    padding: 3px 9px;
                    border-radius: 999px;
                    background: #dbeafe;
                    color: #1d4ed8;
                    font-size: 0.68rem;
                    font-weight: 700;
                    flex-shrink: 0;
                    animation: notifPulseSelect 0.4s ease infinite alternate;
                }

                @keyframes notifPulseSelect {
                    from { opacity: 0.8; }
                    to { opacity: 1; }
                }

                .notif-hold-track {
                    position: absolute;
                    left: 0;
                    right: 0;
                    bottom: 0;
                    height: 3px;
                    background: rgba(37, 99, 235, 0.14);
                    overflow: hidden;
                }

                .notif-hold-fill {
                    height: 100%;
                    width: 100%;
                    background: linear-gradient(90deg, #60a5fa, #2563eb);
                    transform-origin: left center;
                    animation: notifHoldSweep ${HOLD_DURATION_MS}ms linear forwards;
                }

                @keyframes notifHoldSweep {
                    from { transform: scaleX(0); }
                    to { transform: scaleX(1); }
                }

                /* ── Checkbox (Identical to Flipkart screenshot) ── */
                .notif-checkbox-box {
                    width: 19px;
                    height: 19px;
                    border-radius: 6px;
                    border: 1.6px solid #cbd5e1;
                    background: #ffffff;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    flex-shrink: 0;
                    transition: all 0.15s ease;
                }

                .notif-checkbox-box.checked {
                    background: #7c3aed;
                    border-color: #7c3aed;
                    color: #ffffff;
                }

                .notif-checkbox-box:hover:not(.checked) {
                    border-color: #94a3b8;
                }

                /* ── Leading Category Icon (Bare, No Container) ── */
                .notif-leading-icon {
                    width: 20px;
                    height: 20px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    flex-shrink: 0;
                }

                /* ── Content Area (Title + Subtitle) ── */
                .notif-row-content {
                    flex: 1;
                    min-width: 0;
                    display: flex;
                    flex-direction: column;
                    gap: 0.15rem;
                }

                .notif-row-title-line {
                    display: flex;
                    align-items: center;
                    gap: 0.45rem;
                    flex-wrap: nowrap;
                    overflow: hidden;
                }

                .notif-row-title {
                    font-size: 0.85rem;
                    font-weight: 550;
                    color: #0f172a;
                    margin: 0;
                    line-height: 1.3;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }

                .notif-row-subtitle {
                    font-size: 0.76rem;
                    color: #64748b;
                    margin: 0;
                    line-height: 1.35;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }

                .notif-unread-dot {
                    width: 7px;
                    height: 7px;
                    border-radius: 50%;
                    background: #7c3aed;
                    flex-shrink: 0;
                }

                /* ── Right Stack (Arrow top + Compact Date/Time bottom) ── */
                .notif-row-aside {
                    display: flex;
                    flex-direction: column;
                    align-items: flex-end;
                    justify-content: space-between;
                    align-self: stretch;
                    gap: 0.2rem;
                    flex-shrink: 0;
                }

                .notif-time-aside {
                    margin-top: auto;
                    font-size: 0.68rem;
                    font-weight: 500;
                    color: #94a3b8;
                    white-space: nowrap;
                    line-height: 1.2;
                }

                .notif-row-chevron-btn {
                    background: transparent;
                    border: none;
                    padding: 2px;
                    color: #1e293b;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    flex-shrink: 0;
                    cursor: pointer;
                    transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1), color 0.15s ease;
                }

                .notif-row-chevron-btn:hover {
                    color: #2563eb;
                }

                .notif-row-chevron-btn.expanded {
                    transform: rotate(180deg);
                }

                /* ── Accordion Expanded Details ── */
                .notif-expanded-body {
                    padding: 0 1rem 0.9rem calc(1rem + 20px + 0.85rem);
                    display: flex;
                    flex-direction: column;
                    gap: 0.6rem;
                    background: inherit;
                    animation: notifExpandIn 0.18s ease-out;
                }

                @keyframes notifExpandIn {
                    from { opacity: 0; transform: translateY(-4px); }
                    to { opacity: 1; transform: translateY(0); }
                }

                .notif-undo-toast {
                    animation: notifToastUp 0.22s cubic-bezier(0.22, 1, 0.36, 1);
                }

                @keyframes notifToastUp {
                    from { opacity: 0; transform: translate(-50%, 16px); }
                    to { opacity: 1; transform: translate(-50%, 0); }
                }

                @keyframes notifCountdown {
                    from { stroke-dashoffset: 0; }
                    to { stroke-dashoffset: 50.265; }
                }

                .notif-batch-bar {
                    animation: notifToastUp 0.22s cubic-bezier(0.22, 1, 0.36, 1);
                }

                .notif-expanded-body.with-checkbox {
                    padding-left: calc(1rem + 20px + 0.85rem);
                }

                .notif-full-message {
                    font-size: 0.84rem;
                    color: #334155;
                    line-height: 1.5;
                    margin: 0;
                    word-break: break-word;
                }

                .notif-expanded-actions {
                    display: flex;
                    align-items: center;
                    gap: 0.6rem;
                    padding-top: 0.25rem;
                }

                .notif-action-btn-sm {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.35rem;
                    padding: 0.35rem 0.75rem;
                    border-radius: 6px;
                    font-size: 0.74rem;
                    font-weight: 600;
                    border: 1px solid #cbd5e1;
                    background: #ffffff;
                    color: #334155;
                    cursor: pointer;
                    transition: all 0.15s ease;
                }

                .notif-action-btn-sm:hover {
                    background: #f1f5f9;
                    border-color: #94a3b8;
                }

                .notif-action-btn-sm.primary {
                    background: linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%);
                    color: #ffffff;
                    border-color: #7c3aed;
                }

                .notif-action-btn-sm.primary:hover {
                    background: #6d28d9;
                }

                .notif-action-btn-sm.danger {
                    color: #dc2626;
                }

                .notif-action-btn-sm.danger:hover {
                    background: #fee2e2;
                    border-color: #fca5a5;
                }

                /* ── Floating Batch Bottom Bar (Light Violet Depth UI) ── */
                .notif-batch-bar {
                    position: fixed;
                    bottom: 16px;
                    left: 50%;
                    transform: translateX(-50%);
                    z-index: 25000;
                    min-height: 54px;
                    background: linear-gradient(135deg, rgba(255, 255, 255, 0.96) 0%, rgba(245, 243, 255, 0.96) 100%);
                    backdrop-filter: blur(18px);
                    -webkit-backdrop-filter: blur(18px);
                    border: 1.5px solid rgba(124, 58, 237, 0.24);
                    color: #0f172a;
                    padding: 10px 14px;
                    border-radius: 999px;
                    display: flex;
                    align-items: center;
                    gap: 10px;
                    box-shadow: 0 16px 38px -8px rgba(124, 58, 237, 0.24), 0 4px 12px rgba(15, 23, 42, 0.08), inset 0 1px 0 #ffffff;
                    width: calc(100% - 24px);
                    max-width: 480px;
                    justify-content: space-between;
                    box-sizing: border-box;
                }

                @media (max-width: 900px) {
                    .notif-filters-track {
                        display: flex;
                        margin-bottom: 0.8rem;
                    }

                    .notif-workspace-grid {
                        grid-template-columns: 1fr;
                        gap: 0.75rem;
                    }

                    .notif-sidebar {
                        display: none;
                    }
                }

                @media (max-width: 640px) {
                    .notif-page-root {
                        padding: 0 0.75rem 5.25rem;
                    }

                    .notif-sticky-header {
                        margin: 0 -0.75rem 0.65rem;
                        padding: 0.72rem 0.75rem;
                    }

                    .notif-btn-action {
                        height: 30px;
                        padding: 0 0.66rem;
                        font-size: 0.71rem;
                    }

                    .notif-filters-track {
                        margin: 0 -0.75rem 0.75rem;
                        padding: 0.2rem 0.75rem;
                    }

                    .notif-list-container {
                        margin: 0 -0.75rem;
                        border-left: none;
                        border-right: none;
                    }

                    .notif-row-main {
                        min-height: 66px;
                        padding: 0.9rem 0.9rem;
                        gap: 0.75rem;
                    }

                    .notif-expanded-body {
                        padding: 0 0.85rem 0.85rem calc(0.85rem + 20px + 0.72rem);
                    }

                    .hide-on-mobile {
                        display: none;
                    }
                }
            `}</style>

            <div className="notif-feed-container">
                {/* ── Sticky Top Header & Tabs ── */}
                <div className="notif-sticky-header">
                    <div className="notif-header-top-row">
                        <div className="notif-header-left">
                            <button
                                onClick={() => navigate(-1)}
                                className="notif-back-btn"
                                aria-label="Go back"
                            >
                                <ChevronLeft size={20} strokeWidth={2.4} />
                            </button>
                            <div className="notif-title-group">
                                <h1 className="notif-main-heading">Notifications</h1>
                                {unreadCount > 0 ? (
                                    <span className="notif-chip-badge">
                                        {unreadCount} new
                                    </span>
                                ) : totalCount > 0 ? (
                                    <span className="notif-chip-badge" style={{ background: '#dcfce7', color: '#15803d' }}>
                                        All read
                                    </span>
                                ) : null}
                            </div>
                        </div>

                        <div className="notif-header-actions">
                            {unreadCount > 0 && (
                                <button
                                    onClick={markAllAsRead}
                                    className="notif-btn-action"
                                    title="Mark all notifications as read"
                                >
                                    <CheckCheck size={14} color="#7c3aed" />
                                    <span className="hide-on-mobile">Mark Read</span>
                                </button>
                            )}

                            {notifications.length > 0 && (
                                <>
                                    {selectedNotifs.length > 0 ? (
                                        <button
                                            onClick={() => setSelectedNotifs([])}
                                            className="notif-btn-action"
                                            title="Cancel selection"
                                        >
                                            <X size={13} />
                                            <span>Cancel</span>
                                        </button>
                                    ) : (
                                        <>
                                            <button
                                                onClick={selectAllNotifs}
                                                className="notif-btn-action"
                                            >
                                                <span>Select All</span>
                                            </button>

                                            <button
                                                onClick={() => setShowClearModal(true)}
                                                className="notif-btn-action danger"
                                                title="Clear all notifications"
                                            >
                                                <Trash2 size={13} />
                                                <span className="hide-on-mobile">Clear</span>
                                            </button>
                                        </>
                                    )}
                                </>
                            )}
                        </div>
                    </div>
                </div>

                {/* ── Mobile/Tablet Filter Pills Track (Outside Header) ── */}
                {notifications.length > 0 && (
                    <div className="notif-filters-track">
                        {filters.map(f => {
                            const Icon = f.icon;
                            const isActive = filter === f.id;
                            return (
                                <button
                                    key={f.id}
                                    onClick={() => {
                                        setFilter(f.id);
                                        setSelectedNotifs([]);
                                    }}
                                    className={`notif-filter-tab ${isActive ? 'active' : ''}`}
                                >
                                    {Icon && <Icon size={12} />}
                                    <span>{f.label}</span>
                                    <span className="notif-filter-count">{f.count}</span>
                                </button>
                            );
                        })}
                    </div>
                )}

                {/* ── Desktop 2-Column Workspace (Left Filters Sidebar + Right Single-Column Messages) ── */}
                {notifications.length === 0 ? (
                    <div
                        className="notif-empty-state"
                        style={{
                            textAlign: 'center',
                            padding: '4rem 2rem',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: '1rem',
                            marginTop: '1.5rem'
                        }}
                    >
                        <div
                            style={{
                                width: '64px',
                                height: '64px',
                                borderRadius: '50%',
                                background: '#f1f5f9',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center'
                            }}
                        >
                            <Bell size={28} color="#64748b" />
                        </div>
                        <div>
                            <h3 style={{ fontSize: '1.15rem', fontWeight: '700', color: '#111827', margin: '0 0 0.3rem' }}>
                                All caught up!
                            </h3>
                            <p style={{ color: '#64748b', fontSize: '0.86rem', margin: 0 }}>
                                You don't have any notifications right now.
                            </p>
                        </div>
                    </div>
                ) : (
                    <div className="notif-workspace-grid">
                        {/* Desktop Left Sidebar Filters */}
                        <aside className="notif-sidebar" aria-label="Notification filters">
                            <p className="notif-sidebar-heading">Filters</p>
                            {filters.map(f => {
                                const Icon = f.icon || Bell;
                                const isActive = filter === f.id;
                                return (
                                    <button
                                        key={f.id}
                                        type="button"
                                        onClick={() => {
                                            setFilter(f.id);
                                            setSelectedNotifs([]);
                                            setSwipedNotifId(null);
                                        }}
                                        className={`notif-sidebar-item ${isActive ? 'active' : ''}`}
                                    >
                                        <span className="notif-sidebar-item-left">
                                            <Icon size={14} />
                                            <span>{f.label}</span>
                                        </span>
                                        <span className="notif-sidebar-count">{f.count}</span>
                                    </button>
                                );
                            })}
                        </aside>

                        {/* Right Column: Single-Column Connected Feed */}
                        <main className="notif-main-column">
                            {filteredNotifications.length === 0 ? (
                                <div
                                    className="notif-empty-state"
                                    style={{
                                        textAlign: 'center',
                                        padding: '3.5rem 2rem',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        alignItems: 'center',
                                        gap: '1rem'
                                    }}
                                >
                                    <Inbox size={28} color="#64748b" />
                                    <div>
                                        <h3 style={{ fontSize: '1.05rem', fontWeight: '700', color: '#111827', margin: '0 0 0.3rem' }}>
                                            No alerts in this filter
                                        </h3>
                                        <p style={{ color: '#64748b', fontSize: '0.84rem', margin: 0 }}>
                                            No notifications found under "{filters.find(f => f.id === filter)?.label}".
                                        </p>
                                    </div>
                                    <button
                                        onClick={() => setFilter('all')}
                                        className="notif-btn-action"
                                        style={{
                                            background: 'linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%)',
                                            color: '#ffffff',
                                            borderColor: 'rgba(255, 255, 255, 0.2)',
                                            boxShadow: '0 4px 12px rgba(124, 58, 237, 0.35)'
                                        }}
                                    >
                                        View All Notifications
                                    </button>
                                </div>
                            ) : (
                                groupOrder.map(groupTitle => {
                                    const items = groupedNotifs[groupTitle];
                                    if (!items || items.length === 0) return null;

                                    return (
                                        <div key={groupTitle} className="notif-group-block">
                                            <div className="notif-group-header">
                                                <span className="notif-group-title">{groupTitle}</span>
                                                <span style={{ fontSize: '0.7rem', color: '#94a3b8', fontWeight: '600' }}>
                                                    {items.length} {items.length === 1 ? 'alert' : 'alerts'}
                                                </span>
                                            </div>

                                            {/* Connected Zero-Gap Single-Column Container */}
                                            <div className="notif-list-container">
                                                {items.map((n) => {
                                                    const meta = getCategoryMetadata(n);
                                                    const notifId = getNotifId(n);
                                                    const isSelected = selectedNotifs.some(sn => getNotifId(sn) === notifId);
                                                    const isExpanded = expandedIds.has(notifId);
                                                    const timeString = formatTimeLabel(n.time || n.createdAt?.toMillis?.());

                                                    return (
                                                        <NotificationCard
                                                            key={notifId}
                                                            notif={n}
                                                            meta={meta}
                                                            timeString={timeString}
                                                            showCheckbox={selectedNotifs.length > 0}
                                                            isSelected={isSelected}
                                                            isExpanded={isExpanded}
                                                            isSwipedOpen={swipedNotifId === notifId}
                                                            showSwipeHint={swipeHintId === notifId}
                                                            onSwipeOpenChange={(open) => setSwipedNotifId(open ? notifId : null)}
                                                            onCancelSwipeHint={() => {
                                                                if (swipeHintId) setSwipeHintId(null);
                                                            }}
                                                            onToggleExpand={toggleExpand}
                                                            onToggleSelection={toggleSelection}
                                                            onMarkSingleAsRead={markSingleAsRead}
                                                            onDelete={handleDelete}
                                                        />
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </main>
                    </div>
                )}
            </div>

            {/* ── Undo Toast Portal (Light Violet Depth UI) ── */}
            {undoNotif && createPortal(
                <div
                    className="notif-undo-toast"
                    onClick={handleUndo}
                    style={{
                        position: 'fixed',
                        bottom: '84px',
                        left: '50%',
                        transform: 'translateX(-50%)',
                        zIndex: 25000,
                        minHeight: '52px',
                        background: 'linear-gradient(135deg, rgba(255, 255, 255, 0.96) 0%, rgba(245, 243, 255, 0.96) 100%)',
                        backdropFilter: 'blur(18px)',
                        WebkitBackdropFilter: 'blur(18px)',
                        border: '1.5px solid rgba(124, 58, 237, 0.24)',
                        color: '#0f172a',
                        padding: '0.7rem 1rem 0.7rem 1.1rem',
                        borderRadius: '999px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '1.1rem',
                        boxShadow: '0 16px 36px -8px rgba(124, 58, 237, 0.24), 0 4px 12px rgba(15, 23, 42, 0.08), inset 0 1px 0 #ffffff',
                        minWidth: '286px',
                        justifyContent: 'space-between',
                        cursor: 'pointer',
                        boxSizing: 'border-box'
                    }}
                >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem' }}>
                        <div style={{ position: 'relative', width: '22px', height: '22px' }}>
                            <svg style={{ transform: 'rotate(-90deg)', width: '22px', height: '22px' }}>
                                <circle
                                    cx="11"
                                    cy="11"
                                    r="8"
                                    stroke="rgba(124, 58, 237, 0.16)"
                                    strokeWidth="2.2"
                                    fill="none"
                                />
                                <circle
                                    cx="11"
                                    cy="11"
                                    r="8"
                                    stroke="#7c3aed"
                                    strokeWidth="2.2"
                                    fill="none"
                                    strokeDasharray="50.265"
                                    style={{ animation: 'notifCountdown 6s linear forwards' }}
                                />
                            </svg>
                            <Trash2 size={10} style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', color: '#7c3aed' }} />
                        </div>
                        <span style={{ fontSize: '0.82rem', fontWeight: '600', color: '#0f172a' }}>Notification deleted</span>
                    </div>
                    <button
                        type="button"
                        style={{
                            background: 'linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%)',
                            border: '1px solid rgba(255, 255, 255, 0.22)',
                            color: '#ffffff',
                            padding: '0.35rem 0.9rem',
                            borderRadius: '999px',
                            fontSize: '0.74rem',
                            fontWeight: '600',
                            cursor: 'pointer',
                            boxShadow: '0 4px 12px rgba(124, 58, 237, 0.3)'
                        }}
                    >
                        Undo
                    </button>
                </div>,
                document.body
            )}

            {/* ── Floating Batch Selection Dock ── */}
            {selectedNotifs.length > 0 && (
                <div className="notif-batch-bar">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
                            <div
                                style={{
                                    background: 'linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%)',
                                    color: 'white',
                                    fontSize: '0.73rem',
                                    fontWeight: '700',
                                    minWidth: '24px',
                                    height: '24px',
                                    padding: '0 7px',
                                    borderRadius: '999px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    boxShadow: '0 3px 8px rgba(124, 58, 237, 0.28)'
                                }}
                            >
                                {selectedNotifs.length}
                            </div>
                            <span style={{ fontSize: '0.8rem', fontWeight: '600', color: '#0f172a', whiteSpace: 'nowrap' }}>Selected</span>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexShrink: 0 }}>
                            <button
                                type="button"
                                onClick={selectAllNotifs}
                                style={{
                                    background: '#ede9fe',
                                    border: '1px solid rgba(124, 58, 237, 0.18)',
                                    color: '#5b21b6',
                                    fontSize: '0.72rem',
                                    fontWeight: '600',
                                    cursor: 'pointer',
                                    padding: '6px 11px',
                                    borderRadius: '999px',
                                    whiteSpace: 'nowrap'
                                }}
                            >
                                {selectedNotifs.length === filteredNotifications.length ? 'None' : 'All'}
                            </button>

                            {selectedNotifs.some(n => !n.read) && (
                                <button
                                    type="button"
                                    onClick={handleMarkMultipleRead}
                                    style={{
                                        background: '#ede9fe',
                                        border: '1px solid rgba(124, 58, 237, 0.18)',
                                        color: '#5b21b6',
                                        fontSize: '0.72rem',
                                        fontWeight: '600',
                                        cursor: 'pointer',
                                        padding: '6px 11px',
                                        borderRadius: '999px',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                        whiteSpace: 'nowrap'
                                    }}
                                >
                                    <Check size={11} strokeWidth={3} />
                                    <span>Read</span>
                                </button>
                            )}

                            <button
                                type="button"
                                onClick={() => setShowMultiDeleteConfirm(true)}
                                style={{
                                    background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                                    border: 'none',
                                    color: 'white',
                                    fontSize: '0.72rem',
                                    fontWeight: '600',
                                    cursor: 'pointer',
                                    padding: '6px 12px',
                                    borderRadius: '999px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    whiteSpace: 'nowrap',
                                    boxShadow: '0 4px 12px rgba(220, 38, 38, 0.26)'
                                }}
                            >
                                <Trash2 size={12} strokeWidth={2.2} />
                                <span>Delete ({selectedNotifs.length})</span>
                            </button>

                            <button
                                type="button"
                                onClick={() => setSelectedNotifs([])}
                                title="Cancel selection"
                                aria-label="Cancel selection"
                                style={{
                                    background: 'rgba(15, 23, 42, 0.06)',
                                    border: 'none',
                                    color: '#475569',
                                    width: '28px',
                                    height: '28px',
                                    borderRadius: '50%',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    cursor: 'pointer',
                                    flexShrink: 0
                                }}
                            >
                                <X size={14} strokeWidth={2.4} />
                            </button>
                        </div>
                </div>
            )}

            {/* Clear All Confirmation Modal */}
            <ConfirmModal
                isOpen={showClearModal}
                title="Clear All Notifications?"
                message="Are you sure you want to permanently delete all your notifications? This action cannot be undone."
                confirmText="Clear All"
                onConfirm={handleClearAll}
                onCancel={() => setShowClearModal(false)}
            />

            {/* Batch Delete Confirmation Modal */}
            <ConfirmModal
                isOpen={showMultiDeleteConfirm}
                title={`Delete ${selectedNotifs.length} Notifications?`}
                message={`Are you sure you want to delete these ${selectedNotifs.length} notifications? This action cannot be undone.`}
                confirmText="Delete Selected"
                onConfirm={handleDeleteMultiple}
                onCancel={() => setShowMultiDeleteConfirm(false)}
                type="warning"
            />
        </div>
    );
};

export default Notifications;
