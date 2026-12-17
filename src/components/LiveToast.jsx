import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { MessageSquare, Bell, X, ChevronRight } from 'lucide-react';
import { collection, query, where, onSnapshot, limit } from 'firebase/firestore';
import { db } from '../services/firebase';
import { attachAudioUnlockListener, playCalmNotificationSound } from '../utils/notificationSound';

const LiveToast = () => {
    const { currentUser, userProfile } = useAuth();
    const [toastData, setToastData] = useState(null);
    const navigate = useNavigate();

    useEffect(() => attachAudioUnlockListener(), []);

    // Listen to new chat messages
    useEffect(() => {
        if (!currentUser) return;

        const q = query(
            collection(db, 'chatRooms'),
            where('members', 'array-contains', currentUser.uid),
            limit(10)
        );

        let initialLoad = true;
        const unsubscribe = onSnapshot(q, (snapshot) => {
            if (initialLoad) {
                initialLoad = false;
                return;
            }
            if (!snapshot.empty) {
                // Sort by lastMessageAt client-side to avoid needing a composite index
                const sorted = snapshot.docs.sort((a, b) => {
                    const ta = a.data().lastMessageAt?.toMillis?.() ?? 0;
                    const tb = b.data().lastMessageAt?.toMillis?.() ?? 0;
                    return tb - ta;
                });
                const room = sorted[0].data();
                const roomId = sorted[0].id;

                // Only show if the last sender is not me, and there's an unread message for me
                if (room.lastSenderId !== currentUser.uid && room.unreadCount?.[currentUser.uid] > 0) {
                    const otherUserId = room.members.find(id => id !== currentUser.uid);
                    const otherUser = room.membersData?.[otherUserId] || { name: 'User' };

                    setToastData({
                        id: roomId + (room.lastMessageAt?.toMillis() || Date.now()),
                        type: 'chat',
                        title: `Message from ${otherUser.name}`,
                        message: room.lastMessage,
                        link: `/chat/${roomId}`,
                        icon: MessageSquare
                    });
                    playCalmNotificationSound('chat');
                }
            }
        });

        return () => unsubscribe();
    }, [currentUser]);

    // Listen to new notifications in userProfile
    useEffect(() => {
        if (!userProfile?.notifications?.length) return;

        // Find the newest notification
        const notifications = [...userProfile.notifications].sort((a, b) => {
            const timeA = a.time || a.createdAt?.toMillis?.() || 0;
            const timeB = b.time || b.createdAt?.toMillis?.() || 0;
            return new Date(timeB) - new Date(timeA);
        });

        const newest = notifications[0];

        // We need a way to track if we've already shown this notification during this session.
        const shownKey = `toast_shown_${newest.id}`;
        if (!sessionStorage.getItem(shownKey)) {
            sessionStorage.setItem(shownKey, 'true');

            // Wait slightly to ensure it doesn't pop up immediately on first load if it's an old one
            // By checking if the notification is within the last 1 minute
            // Normalize: `time` can be a raw ms number or a Firestore Timestamp object
            const rawTime = newest.time ?? newest.createdAt;
            const notifTime = typeof rawTime === 'number'
                ? rawTime
                : (rawTime?.toMillis?.() ?? (rawTime?.seconds ? rawTime.seconds * 1000 : 0));
            const now = Date.now();

            if (now - notifTime < 60000) {
                setToastData({
                    id: newest.id,
                    type: 'notification',
                    title: newest.title || 'New Alert',
                    message: newest.message,
                    link: newest.link || '/notifications',
                    icon: Bell
                });
                playCalmNotificationSound('notification');
            }
        }

    }, [userProfile?.notifications]);

    // Auto-dismiss
    useEffect(() => {
        if (toastData) {
            const timer = setTimeout(() => {
                setToastData(null);
            }, 6000);
            return () => clearTimeout(timer);
        }
    }, [toastData]);

    if (!toastData) return null;

    const Icon = toastData.icon;

    return (
        <AnimatePresence>
            {toastData && (
                <motion.div
                    initial={{ opacity: 0, y: 50, scale: 0.9, x: '-50%' }}
                    animate={{ opacity: 1, y: 0, scale: 1, x: '-50%' }}
                    exit={{ opacity: 0, y: 20, scale: 0.9, x: '-50%' }}
                    style={{
                        position: 'fixed',
                        bottom: '100px',
                        left: '50%',
                        zIndex: 9999,
                        width: '90%',
                        maxWidth: '380px',
                        background: 'rgba(255, 255, 255, 0.85)',
                        backdropFilter: 'blur(16px)',
                        WebkitBackdropFilter: 'blur(16px)',
                        borderRadius: '24px',
                        padding: '1rem 1.25rem',
                        boxShadow: '0 20px 40px rgba(0,0,0,0.15), 0 0 0 1px rgba(255,255,255,0.6), inset 0 2px 4px rgba(255,255,255,0.8)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '1rem',
                        cursor: 'pointer'
                    }}
                    onClick={() => {
                        setToastData(null);
                        if (toastData.link) navigate(toastData.link);
                    }}
                    whileHover={{ scale: 1.02, y: -2 }}
                    whileTap={{ scale: 0.98 }}
                >
                    <div style={{
                        width: '46px',
                        height: '46px',
                        borderRadius: '50%',
                        background: toastData.type === 'chat' ? 'var(--primary)' : '#10b981',
                        color: 'white',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        boxShadow: '0 8px 16px rgba(0,0,0,0.15)'
                    }}>
                        <Icon size={22} />
                    </div>

                    <div style={{ flex: 1, overflow: 'hidden' }}>
                        <h4 style={{ margin: 0, fontSize: '0.9rem', fontWeight: '900', color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', letterSpacing: '-0.3px' }}>
                            {toastData.title}
                        </h4>
                        <p style={{ margin: '0.2rem 0 0', fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: '600', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', lineHeight: 1.3 }}>
                            {toastData.message}
                        </p>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem' }}>
                        <button
                            onClick={(e) => { e.stopPropagation(); setToastData(null); }}
                            style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', padding: '4px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                        >
                            <X size={16} />
                        </button>
                    </div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};

export default LiveToast;
