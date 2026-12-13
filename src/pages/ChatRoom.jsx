import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { db } from '../services/firebase';
import {
    doc, getDoc, setDoc, updateDoc, collection,
    addDoc, query, orderBy, onSnapshot,
    serverTimestamp, increment, deleteDoc, limit, getDocs, arrayUnion, writeBatch, where
} from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { motion, AnimatePresence } from 'framer-motion';
import { Send, ChevronLeft, User, MessageCircle, Clock, Info, Trash2, X, CheckCircle2, Layers, Search, MessageSquare, Inbox } from 'lucide-react';
import Avatar from '../components/Avatar';
import { AlertModal, ConfirmModal } from '../components/Feedback';
import { ChatRoomSkeleton } from '../components/Skeleton';
import { usePersistentState } from '../hooks/usePersistentState';
import SEO from '../components/SEO';

const ChatRoom = () => {
    const { roomId } = useParams();
    const { currentUser, userProfile } = useAuth();
    const [messages, setMessages] = useState([]);
    const [newMessage, setNewMessage, clearMessageDraft] = usePersistentState(`chat_draft_${roomId}`, '');
    const [loading, setLoading] = useState(true);
    const [otherUser, setOtherUser] = useState(null);
    const [submitting, setSubmitting] = useState(false);
    const [isRoomReady, setIsRoomReady] = useState(false);
    const [viewportHeight, setViewportHeight] = useState('100dvh');
    const [viewportTop, setViewportTop] = useState('0px');
    const [alertConfig, setAlertConfig] = useState({ isOpen: false, title: '', message: '', type: 'success' });
    const messagesEndRef = useRef(null);
    const messagesScrollRef = useRef(null);
    const isInitialRoomLoad = useRef(true);
    const prevRoomIdRef = useRef(roomId);
    const prevMsgCountRef = useRef(0);
    const navigate = useNavigate();
    const location = useLocation();
    const queryParams = new URLSearchParams(location.search);
    const targetUid = queryParams.get('target');
    const targetName = queryParams.get('name');
    const noteId = queryParams.get('noteId');
    const noteTitle = queryParams.get('noteTitle');
    const hasAutoSent = useRef(false);
    const [msgToDelete, setMsgToDelete] = useState(null);
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
    const longPressTimer = useRef(null);
    const textareaRef = useRef(null);
    const [selectedMsgs, setSelectedMsgs] = useState([]);
    const [showMultiDeleteConfirm, setShowMultiDeleteConfirm] = useState(false);
    const wasLongPressed = useRef(false);

    // Sidebar States
    const [rooms, setRooms] = useState([]);
    const [usersMap, setUsersMap] = useState({});
    const [searchTerm, setSearchTerm] = useState('');
    const [activeFilter, setActiveFilter] = useState('all');

    // Fetch participant user profiles scoped strictly to current user's active chat rooms
    useEffect(() => {
        if (!rooms.length || !currentUser) return;
        const missingUserIds = Array.from(new Set(
            rooms.map(r => r.members?.find(id => id !== currentUser.uid)).filter(id => id && !usersMap[id])
        ));

        if (missingUserIds.length === 0) return;

        const fetchParticipantProfiles = async () => {
            for (let i = 0; i < missingUserIds.length; i += 10) {
                const batch = missingUserIds.slice(i, i + 10);
                try {
                    const q = query(collection(db, 'users'), where('userId', 'in', batch));
                    const snap = await getDocs(q);
                    const newMap = {};
                    snap.docs.forEach(d => { newMap[d.id] = d.data(); });
                    setUsersMap(prev => ({ ...prev, ...newMap }));
                } catch (e) {
                    console.warn("Failed to fetch sidebar participant profiles:", e);
                }
            }
        };

        fetchParticipantProfiles();
    }, [rooms, currentUser]);

    // Fetch rooms for sidebar list
    useEffect(() => {
        if (!currentUser) return;

        const q = query(
            collection(db, 'chatRooms'),
            where('members', 'array-contains', currentUser.uid)
        );

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const roomsData = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
            
            roomsData.sort((a, b) => {
                const timeA = a.lastMessageAt?.toMillis() || 0;
                const timeB = b.lastMessageAt?.toMillis() || 0;
                return timeB - timeA;
            });
            
            setRooms(roomsData);
        }, (error) => {
            console.error("Error fetching chat rooms for sidebar:", error);
        });

        return () => unsubscribe();
    }, [currentUser]);

    const filteredRooms = rooms.filter(room => {
        const otherUserId = room.members.find(id => id !== currentUser.uid);
        const realOtherUser = usersMap[otherUserId];
        const cachedOtherUser = room.membersData?.[otherUserId] || { name: 'Student' };
        const otherUser = realOtherUser || cachedOtherUser;
        const matchesSearch = otherUser?.name?.toLowerCase().includes(searchTerm.toLowerCase());
        
        if (!matchesSearch) return false;
        
        if (activeFilter === 'unread') {
            return room.unreadCount?.[currentUser.uid] > 0;
        }
        return true;
    });

    const totalCount = rooms.length;
    const unreadCountAll = rooms.filter(room => room.unreadCount?.[currentUser.uid] > 0).length;

    const formatSidebarTime = (timestamp) => {
        if (!timestamp) return '';
        const date = timestamp.toDate();
        const now = new Date();
        const diff = now - date;
        const days = Math.floor(diff / (1000 * 60 * 60 * 24));

        if (days === 0) {
            return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
        } else if (days === 1) {
            return 'Yesterday';
        } else if (days < 7) {
            return date.toLocaleDateString([], { weekday: 'short' });
        } else {
            return date.toLocaleDateString([], { day: '2-digit', month: 'short' });
        }
    };

    // Auto-expand textarea
    useEffect(() => {
        if (textareaRef.current) {
            textareaRef.current.style.height = 'auto';
            const scrollHeight = textareaRef.current.scrollHeight;
            textareaRef.current.style.height = `${Math.min(Math.max(scrollHeight, 44), 120)}px`;
        }
    }, [newMessage]);

    const handleBack = () => {
        const isDesktop = window.innerWidth > 991;
        if (isDesktop) {
            // On desktop, the messages page is hidden because the chat sidebar already contains the full chat list.
            // Exiting the chat should always return to the previous main app page (e.g. Home or Note details).
            const lastPage = sessionStorage.getItem('last_app_page');
            if (lastPage && lastPage !== '/messages' && !lastPage.startsWith('/chat/')) {
                navigate(lastPage);
            } else if (window.history.state && window.history.state.idx > 0) {
                navigate(-1);
            } else {
                navigate('/');
            }
            return;
        }

        // On mobile: return to messages list or previous route
        if (window.history.state && window.history.state.idx > 0) {
            navigate(-1);
        } else {
            const lastPage = sessionStorage.getItem('last_app_page');
            if (lastPage && lastPage !== '/messages' && !lastPage.startsWith('/chat/')) {
                navigate(lastPage, { replace: true });
            } else {
                navigate('/messages', { replace: true });
            }
        }
    };

    // Reset room state immediately on chat switch
    useEffect(() => {
        if (prevRoomIdRef.current !== roomId) {
            prevRoomIdRef.current = roomId;
            isInitialRoomLoad.current = true;
            setMessages([]);
            setSelectedMsgs([]);
            prevMsgCountRef.current = 0;

            // Optimistically update other user info if available in usersMap
            const otherUserId = roomId?.split('_').find(id => id !== currentUser?.uid);
            if (otherUserId && usersMap[otherUserId]) {
                setOtherUser(usersMap[otherUserId]);
            }
        }
    }, [roomId, currentUser, usersMap]);

    // Instant jump to bottom on room switch/initial load; smooth scroll ONLY on new message
    useLayoutEffect(() => {
        const scrollEl = messagesScrollRef.current;
        if (!scrollEl) return;

        if (isInitialRoomLoad.current) {
            // Direct jump to bottom with zero smooth animation
            scrollEl.scrollTop = scrollEl.scrollHeight;

            if (messages.length > 0) {
                requestAnimationFrame(() => {
                    if (messagesScrollRef.current) {
                        messagesScrollRef.current.scrollTop = messagesScrollRef.current.scrollHeight;
                    }
                });
                isInitialRoomLoad.current = false;
            }
        } else {
            // Only auto-scroll when a new message is appended
            if (messages.length > prevMsgCountRef.current) {
                const lastMsg = messages[messages.length - 1];
                const isMe = lastMsg?.senderId === currentUser?.uid;
                const isNearBottom = scrollEl.scrollHeight - scrollEl.scrollTop - scrollEl.clientHeight < 250;

                if (isMe || isNearBottom) {
                    scrollEl.scrollTo({
                        top: scrollEl.scrollHeight,
                        behavior: 'smooth'
                    });
                }
            }
        }
        prevMsgCountRef.current = messages.length;
    }, [messages, currentUser]);

    // Mark messages as read and setup room
    useEffect(() => {
        if (!currentUser || !roomId) return;

        let isMounted = true;

        const setupRoom = async () => {
            try {
                const roomRef = doc(db, 'chatRooms', roomId);
                const roomSnap = await getDoc(roomRef);

                // Security check: verify current user is authorized to view this room
                if (roomSnap.exists()) {
                    const roomData = roomSnap.data();
                    if (!roomData.members?.includes(currentUser.uid)) {
                        console.warn("Unauthorized access attempt to chat room:", roomId);
                        if (isMounted) navigate('/messages', { replace: true });
                        return;
                    }
                }

                // Fetch other user profile
                const otherUserId = roomId.split('_').find(id => id !== currentUser.uid);
                if (!otherUserId && !targetUid) {
                    console.warn("Invalid chat room participants:", roomId);
                    if (isMounted) navigate('/messages', { replace: true });
                    return;
                }
                if (otherUserId) {
                    const userSnap = await getDoc(doc(db, 'users', otherUserId));
                    if (userSnap.exists()) {
                        if (isMounted) setOtherUser(userSnap.data());
                    } else if (targetName) {
                        if (isMounted) setOtherUser({ name: targetName });
                    }
                }

                // Create room if it doesn't exist
                if (!roomSnap.exists() && targetUid) {
                    await setDoc(roomRef, {
                        members: [currentUser.uid, targetUid].sort(),
                        membersData: {
                            [currentUser.uid]: {
                                name: userProfile?.name || currentUser.displayName || 'Student',
                                photo: currentUser.photoURL || userProfile?.photoURL || null
                            },
                            [targetUid]: {
                                name: targetName || 'Student',
                                photo: null
                            }
                        },
                        lastMessage: 'Conversation started',
                        lastMessageAt: serverTimestamp(),
                        createdAt: serverTimestamp(),
                        unreadCount: { [targetUid]: 0, [currentUser.uid]: 0 }
                    });
                } else if (roomSnap.exists()) {
                    // Update membersData in case names/photos changed
                    await updateDoc(roomRef, {
                        [`membersData.${currentUser.uid}`]: {
                            name: userProfile?.name || currentUser.displayName || 'Student',
                            photo: currentUser.photoURL || userProfile?.photoURL || null
                        },
                        [`unreadCount.${currentUser.uid}`]: 0
                    });
                }
            } catch (err) {
                console.error("Room setup error:", err);
            } finally {
                if (isMounted) setIsRoomReady(true);
            }
        };

        setupRoom();

        // Lock body and html to prevent scroll-shifting
        const originalBodyStyle = document.body.style.cssText;
        const originalHtmlStyle = document.documentElement.style.cssText;

        document.body.style.position = 'fixed';
        document.body.style.width = '100vw';
        document.body.style.height = '100dvh';
        document.body.style.overflow = 'hidden';

        document.documentElement.style.height = '100lvh';
        document.documentElement.style.overflow = 'hidden';

        // Keyboard/Viewport handling
        const handleViewport = () => {
            if (window.visualViewport) {
                if (isMounted) {
                    setViewportHeight(`${window.visualViewport.height}px`);
                    setViewportTop(`${window.visualViewport.offsetTop}px`);
                }
            }
        };

        window.visualViewport?.addEventListener('resize', handleViewport);
        window.visualViewport?.addEventListener('scroll', handleViewport);
        handleViewport();

        // Listen for messages
        const q = query(
            collection(db, 'chatRooms', roomId, 'messages'),
            orderBy('createdAt', 'asc')
        );

        const unsubscribe = onSnapshot(q, (snapshot) => {
            const msgs = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            }));
            if (isMounted) {
                setMessages(msgs);
                setLoading(false);
            }
        }, (err) => {
            console.warn("Messages fetch failed:", err);
            if (isMounted) setLoading(false);
        });

        return () => {
            isMounted = false;
            unsubscribe();
            window.visualViewport?.removeEventListener('resize', handleViewport);
            window.visualViewport?.removeEventListener('scroll', handleViewport);
            document.body.style.cssText = originalBodyStyle;
            document.documentElement.style.cssText = originalHtmlStyle;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentUser, roomId, targetUid, targetName]);

    // Pre-fill input with note context instead of auto-sending
    useEffect(() => {
        if (!loading && isRoomReady && noteId && noteTitle && !hasAutoSent.current) {
            hasAutoSent.current = true;
            setNewMessage(`Hi, I'm inquiring about your note: "${noteTitle}"`);

            // Clean up URL to prevent re-filling on refresh
            const newParams = new URLSearchParams(location.search);
            newParams.delete('noteId');
            newParams.delete('noteTitle');
            const newSearch = newParams.toString();
            window.history.replaceState(null, '', `${location.pathname}${newSearch ? '?' + newSearch : ''}`);
        }
    }, [loading, isRoomReady, noteId, noteTitle, location]);

    const handleSendMessage = async (e) => {
        if (e && e.preventDefault) e.preventDefault();
        if (!newMessage.trim() || !currentUser || submitting) return;

        setSubmitting(true);
        const messageText = newMessage.trim();
        clearMessageDraft();

        const roomRef = doc(db, 'chatRooms', roomId);
        const otherUserId = roomId.split('_').find(id => id !== currentUser.uid) || targetUid;

        try {
            // Add message to subcollection
            await addDoc(collection(roomRef, 'messages'), {
                senderId: currentUser.uid,
                text: messageText,
                createdAt: serverTimestamp()
            });
        } catch (error) {
            console.error("Error adding message:", error);
            setSubmitting(false);
            return setAlertConfig({ isOpen: true, title: 'Error', message: `Failed to create message: ${error.message}. Please try again.`, type: 'error' });
        }

        try {
            // Update room metadata safely
            await setDoc(roomRef, {
                members: [currentUser.uid, otherUserId].sort(),
                lastMessage: messageText,
                lastMessageAt: serverTimestamp(),
                lastSenderId: currentUser.uid,
                unreadCount: {
                    [otherUserId]: increment(1)
                }
            }, { merge: true });
        } catch (error) {
            console.error("Error updating room:", error);
            setAlertConfig({ isOpen: true, title: 'Error', message: `Failed to update room: ${error.message}. Please try again.`, type: 'error' });
        } finally {
            setSubmitting(false);
        }
    };

    const handleDeleteMessage = async () => {
        if (!msgToDelete || !currentUser) return;

        try {
            const messageId = msgToDelete.id;
            const messageRef = doc(db, 'chatRooms', roomId, 'messages', messageId);
            const isMe = msgToDelete.senderId === currentUser.uid;

            if (isMe) {
                // Delete for everyone (since it's my message)
                await deleteDoc(messageRef);

                // Update room metadata if it was the last message
                const messagesQuery = query(
                    collection(db, 'chatRooms', roomId, 'messages'),
                    orderBy('createdAt', 'desc'),
                    limit(1)
                );
                const querySnapshot = await getDocs(messagesQuery);

                const roomRef = doc(db, 'chatRooms', roomId);
                if (!querySnapshot.empty) {
                    const newLastMsg = querySnapshot.docs[0].data();
                    await updateDoc(roomRef, {
                        lastMessage: newLastMsg.text,
                        lastMessageAt: newLastMsg.createdAt,
                        lastSenderId: newLastMsg.senderId
                    });
                } else {
                    await updateDoc(roomRef, {
                        lastMessage: 'Conversation started',
                        lastMessageAt: serverTimestamp(),
                        lastSenderId: null
                    });
                }
            } else {
                // Delete for me only (received message)
                await updateDoc(messageRef, {
                    deletedBy: arrayUnion(currentUser.uid)
                });
            }

            setMsgToDelete(null);
            setShowDeleteConfirm(false);
        } catch (error) {
            console.error("Error deleting message:", error);
            setAlertConfig({
                isOpen: true,
                title: 'Error',
                message: `Failed to delete message: ${error.message}`,
                type: 'error'
            });
        }
    };

    const handleLongPress = (msg) => {
        if (selectedMsgs.length > 0) return;
        wasLongPressed.current = true;
        if (navigator.vibrate) navigator.vibrate(50); // Haptic feedback
        setSelectedMsgs([msg]);
    };

    const toggleMessageSelection = (msg) => {
        if (navigator.vibrate) navigator.vibrate(10); // Subtle tick
        if (selectedMsgs.find(m => m.id === msg.id)) {
            setSelectedMsgs(selectedMsgs.filter(m => m.id !== msg.id));
        } else {
            setSelectedMsgs([...selectedMsgs, msg]);
        }
    };

    const selectAllMessages = () => {
        const visibleMessages = messages.filter(msg => !msg.deletedBy?.includes(currentUser.uid));
        if (selectedMsgs.length === visibleMessages.length) {
            setSelectedMsgs([]);
        } else {
            setSelectedMsgs(visibleMessages);
        }
    };

    const handleDeleteMultiple = async () => {
        if (selectedMsgs.length === 0 || !currentUser) return;

        try {
            const batch = writeBatch(db);
            const roomRef = doc(db, 'chatRooms', roomId);

            // Track if we are deleting the last message
            const sortedSelected = [...selectedMsgs].sort((a, b) => b.createdAt?.toMillis() - a.createdAt?.toMillis());
            // Use sortedSelected[0] to identify most recent deleted msg if needed in future

            for (const msg of selectedMsgs) {
                const messageRef = doc(db, 'chatRooms', roomId, 'messages', msg.id);
                const isMe = msg.senderId === currentUser.uid;

                if (isMe) {
                    batch.delete(messageRef);
                } else {
                    batch.update(messageRef, {
                        deletedBy: arrayUnion(currentUser.uid)
                    });
                }
            }

            await batch.commit();

            // Update room metadata if the most recent message was deleted
            const messagesQuery = query(
                collection(db, 'chatRooms', roomId, 'messages'),
                orderBy('createdAt', 'desc'),
                limit(1)
            );
            const querySnapshot = await getDocs(messagesQuery);

            if (!querySnapshot.empty) {
                const newLastMsg = querySnapshot.docs[0].data();
                await updateDoc(roomRef, {
                    lastMessage: newLastMsg.text,
                    lastMessageAt: newLastMsg.createdAt,
                    lastSenderId: newLastMsg.senderId
                });
            } else {
                await updateDoc(roomRef, {
                    lastMessage: 'Conversation started',
                    lastMessageAt: serverTimestamp(),
                    lastSenderId: null
                });
            }

            setSelectedMsgs([]);
            setShowMultiDeleteConfirm(false);
        } catch (error) {
            console.error("Error deleting multiple messages:", error);
            setAlertConfig({
                isOpen: true,
                title: 'Error',
                message: `Failed to delete messages: ${error.message}`,
                type: 'error'
            });
        }
    };

    const startPress = (msg) => {
        wasLongPressed.current = false;
        longPressTimer.current = setTimeout(() => {
            handleLongPress(msg);
        }, 450); // Faster, more responsive long press
    };

    const endPress = () => {
        if (longPressTimer.current) {
            clearTimeout(longPressTimer.current);
        }
    };

    // Real-time Presence for other user
    const [isOnline, setIsOnline] = useState(false);
    useEffect(() => {
        if (!currentUser || !roomId) return;
        const otherUserId = roomId.split('_').find(id => id !== currentUser.uid);
        if (!otherUserId) return;

        return onSnapshot(doc(db, 'users', otherUserId), (snap) => {
            if (snap.exists()) {
                const data = snap.data();
                setOtherUser(data);
                if (data.lastSeen) {
                    const lastSeenDate = data.lastSeen.toDate();
                    const now = new Date();
                    const diffMinutes = (now - lastSeenDate) / (1000 * 60);
                    setIsOnline(diffMinutes < 5); // Online if active in last 5 mins
                } else {
                    setIsOnline(false);
                }
            }
        }, (err) => console.warn("Other user status fetch failed:", err));
    }, [currentUser, roomId]);

    if (loading || !isRoomReady) {
        return <ChatRoomSkeleton />;
    }

    return (
        <div className="chat-room-container">
            <SEO title={otherUser?.name ? `Chat with ${otherUser.name} – Noteground` : "Study Chat Room – Noteground"} description="Chat and share study resources, questions, and course materials with classmates in real-time on Noteground." />
            <style>{`
                .chat-room-container {
                    position: fixed;
                    top: ${viewportTop};
                    left: 0;
                    right: 0;
                    bottom: 0;
                    height: ${viewportHeight};
                    background: #f8fafc;
                    z-index: 9999;
                    display: flex;
                    width: 100vw;
                    overflow: hidden;
                    touch-action: none;
                    font-family: 'Inter', sans-serif;
                }

                .chat-room-sidebar {
                    width: 340px;
                    border-right: 1px solid rgba(0,0,0,0.06);
                    background: white;
                    display: flex;
                    flex-direction: column;
                    flex-shrink: 0;
                    height: 100%;
                    overflow: hidden;
                }

                .chat-room-main {
                    flex: 1;
                    display: flex;
                    flex-direction: column;
                    height: 100%;
                    overflow: hidden;
                    position: relative;
                    background: #f1f5f9;
                }

                /* Sidebar Inner Styles */
                .sidebar-header {
                    padding: 1.25rem 1.25rem 0.5rem;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                }

                .sidebar-back-btn {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    width: 32px;
                    height: 32px;
                    border-radius: 50%;
                    background: #ffffff;
                    border: 1px solid #cbd5e1;
                    cursor: pointer;
                    color: #475569;
                    transition: all 0.2s ease;
                    padding: 0;
                    box-shadow: 0 1px 2px rgba(0,0,0,0.05), inset 0 1px 0 rgba(255,255,255,1);
                }

                .sidebar-back-btn:hover {
                    background: #f8fafc;
                    color: #0f172a;
                    border-color: #94a3b8;
                    box-shadow: 0 2px 4px rgba(0,0,0,0.05), inset 0 1px 0 rgba(255,255,255,1);
                }

                .sidebar-title {
                    font-size: 1.1rem;
                    font-weight: 650;
                    color: #0f172a;
                    margin: 0;
                    letter-spacing: -0.01em;
                }

                .sidebar-count-pill {
                    font-size: 0.7rem;
                    font-weight: 550;
                    background: #f1f5f9;
                    padding: 3px 10px;
                    border-radius: 20px;
                    color: #475569;
                    border: 1px solid #e2e8f0;
                }

                .sidebar-search-container {
                    padding: 0.5rem 1.25rem;
                    position: relative;
                }

                .sidebar-search-input {
                    width: 100%;
                    padding: 0.55rem 1rem 0.55rem 2.2rem;
                    border-radius: 10px;
                    border: 1px solid #e2e8f0;
                    background: #f8fafc;
                    font-size: 0.85rem;
                    font-weight: 450;
                    outline: none;
                    transition: all 0.2s ease;
                    box-shadow: inset 1px 1px 3px rgba(0, 0, 0, 0.04);
                    color: #0f172a;
                }

                .sidebar-search-input:focus {
                    border-color: #6366f1;
                    background: white;
                    box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.1), inset 1px 1px 2px rgba(0, 0, 0, 0.02);
                }

                .sidebar-search-icon {
                    position: absolute;
                    left: 1.85rem;
                    top: 50%;
                    transform: translateY(-50%);
                    color: #94a3b8;
                }

                .sidebar-filter-chips {
                    display: flex;
                    gap: 0.4rem;
                    padding: 0.4rem 1.25rem 0.75rem;
                    border-bottom: 1px solid rgba(0,0,0,0.05);
                }

                .sidebar-chip-btn {
                    padding: 0.35rem 0.75rem;
                    border-radius: 50px;
                    border: 1px solid #e2e8f0;
                    background: #ffffff;
                    font-size: 0.72rem;
                    font-weight: 550;
                    color: #64748b;
                    cursor: pointer;
                    display: flex;
                    align-items: center;
                    gap: 4px;
                    transition: all 0.2s ease;
                    box-shadow: 0 1px 2px rgba(0,0,0,0.02);
                }

                .sidebar-chip-btn:hover {
                    background: #f8fafc;
                    border-color: #cbd5e1;
                    color: #0f172a;
                }

                .sidebar-chip-btn-active {
                    background: #0f172a !important;
                    color: white !important;
                    border-color: #0f172a !important;
                    box-shadow: 0 1px 3px rgba(0,0,0,0.1) !important;
                }

                .sidebar-rooms-list {
                    flex: 1;
                    overflow-y: auto;
                    padding: 0.5rem;
                    display: flex;
                    flex-direction: column;
                    gap: 0.35rem;
                }

                .sidebar-room-item {
                    display: flex;
                    align-items: center;
                    gap: 0.85rem;
                    padding: 0.75rem 0.85rem;
                    border-radius: 12px;
                    cursor: pointer;
                    transition: all 0.18s ease;
                    background: transparent;
                    border: 1px solid transparent;
                }

                .sidebar-room-item:hover {
                    background: #f8fafc;
                    border-color: #f1f5f9;
                }

                .sidebar-room-item-active {
                    background: #f1f5f9 !important;
                    border-color: #e2e8f0 !important;
                    box-shadow: 0 1px 3px rgba(0,0,0,0.03) !important;
                }

                .sidebar-room-details {
                    flex: 1;
                    min-width: 0;
                }

                .sidebar-room-header {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    margin-bottom: 0.15rem;
                }

                .sidebar-room-name {
                    font-weight: 600;
                    font-size: 0.86rem;
                    color: #0f172a;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }

                .sidebar-room-time {
                    font-size: 0.65rem;
                    color: #94a3b8;
                    font-weight: 450;
                }

                .sidebar-room-sub {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                }

                .sidebar-room-last {
                    font-size: 0.72rem;
                    color: #64748b;
                    font-weight: 400;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    margin: 0;
                    flex: 1;
                }

                .sidebar-room-last-unread {
                    font-weight: 550;
                    color: #0f172a;
                }

                .sidebar-unread-badge {
                    background: #0f172a;
                    color: white;
                    border-radius: 50px;
                    padding: 2px 6px;
                    font-size: 0.62rem;
                    font-weight: 650;
                    min-width: 16px;
                    text-align: center;
                }

                /* Chat Right Main Header */
                .chat-main-header {
                    height: 62px;
                    padding: 0 1.5rem;
                    display: flex;
                    align-items: center;
                    gap: 0.85rem;
                    border-bottom: 1px solid rgba(0,0,0,0.06);
                    background: rgba(255, 255, 255, 0.9);
                    backdrop-filter: blur(12px);
                    -webkit-backdrop-filter: blur(12px);
                    flex-shrink: 0;
                    width: 100%;
                    max-width: 100%;
                    z-index: 20;
                }

                .chat-header-btn {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    width: 32px;
                    height: 32px;
                    border-radius: 50%;
                    border: 1px solid #cbd5e1;
                    background: white;
                    cursor: pointer;
                    color: #475569;
                    transition: all 0.2s ease;
                    padding: 0;
                    box-shadow: 0 1px 2px rgba(0,0,0,0.05);
                }

                .chat-header-btn:hover {
                    color: #0f172a;
                    border-color: #94a3b8;
                    background: #f8fafc;
                    box-shadow: 0 2px 4px rgba(0,0,0,0.05);
                }

                .chat-header-user-info {
                    flex: 1;
                    overflow: hidden;
                }

                .chat-header-user-info h2 {
                    font-size: 0.96rem;
                    font-weight: 600;
                    color: #0f172a;
                    margin: 0 0 0.1rem 0;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }

                .chat-header-user-info span {
                    font-size: 0.68rem;
                    font-weight: 500;
                }

                .chat-header-user-info span.online {
                    color: #10b981;
                }

                .chat-header-user-info span.offline {
                    color: #94a3b8;
                }

                .selected-msgs-toolbar {
                    flex: 1;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                }

                .selected-msgs-count {
                    background: #0f172a;
                    color: white;
                    padding: 2px 10px;
                    border-radius: 12px;
                    font-size: 0.8rem;
                    font-weight: 600;
                }

                .btn-select-all {
                    background: #f1f5f9;
                    border: 1px solid #cbd5e1;
                    color: #475569;
                    font-size: 0.7rem;
                    font-weight: 600;
                    cursor: pointer;
                    padding: 6px 12px;
                    border-radius: 50px;
                    display: flex;
                    align-items: center;
                    gap: 6px;
                    transition: all 0.2s ease;
                    text-transform: uppercase;
                    letter-spacing: 0.5px;
                }

                .btn-select-all:hover {
                    background: #e2e8f0;
                    color: #0f172a;
                }

                .btn-multi-delete {
                    padding: 0.45rem 0.9rem;
                    border-radius: 50px;
                    background: #ef4444;
                    color: white;
                    border: none;
                    font-weight: 600;
                    font-size: 0.78rem;
                    display: flex;
                    align-items: center;
                    gap: 6px;
                    cursor: pointer;
                    transition: all 0.2s ease;
                }

                .btn-multi-delete:hover {
                    background: #dc2626;
                }

                /* Messages Area */
                .chat-messages-container {
                    flex: 1;
                    width: 100%;
                    max-width: 100%;
                    position: relative;
                    overflow: hidden;
                }

                .chat-messages-scroll {
                    position: absolute;
                    inset: 0;
                    overflow-y: auto;
                    padding: 1.25rem 1.5rem;
                    display: flex;
                    flex-direction: column;
                    gap: 0.75rem;
                    touch-action: pan-y;
                    scroll-behavior: auto !important;
                }

                .chat-encryption-badge {
                    text-align: center;
                    padding: 0.5rem 0;
                    opacity: 0.85;
                }

                .encryption-pill {
                    display: inline-flex;
                    align-items: center;
                    gap: 6px;
                    background: #ffffff;
                    border: 1px solid #e2e8f0;
                    padding: 0.35rem 0.85rem;
                    border-radius: 50px;
                    font-size: 0.72rem;
                    color: #64748b;
                    font-weight: 450;
                    box-shadow: 0 1px 2px rgba(0,0,0,0.03);
                }

                .message-bubble-wrapper {
                    max-width: 75%;
                    display: flex;
                    flex-direction: column;
                    position: relative;
                }

                .message-bubble-wrapper.me {
                    align-self: flex-end;
                    align-items: flex-end;
                }

                .message-bubble-wrapper.them {
                    align-self: flex-start;
                    align-items: flex-start;
                }

                .message-bubble {
                    padding: 0.7rem 1rem;
                    font-size: 0.88rem;
                    font-weight: 400;
                    line-height: 1.45;
                    word-break: break-word;
                    transition: all 0.2s ease;
                    position: relative;
                }

                .message-bubble.me {
                    border-radius: 18px 18px 4px 18px;
                    background: #0f172a;
                    color: white;
                    box-shadow: 0 2px 6px rgba(15, 23, 42, 0.08);
                }

                .message-bubble.them {
                    border-radius: 18px 18px 18px 4px;
                    background: #ffffff;
                    color: #0f172a;
                    border: 1px solid #e2e8f0;
                    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.02);
                }

                .message-bubble.selected {
                    background: rgba(99, 102, 241, 0.08) !important;
                    color: #4f46e5 !important;
                    border: 1px solid #6366f1 !important;
                    box-shadow: 0 0 0 2px #6366f1 !important;
                }

                .message-check-icon {
                    position: absolute;
                    top: -8px;
                    background: white;
                    border-radius: 50%;
                    color: #6366f1;
                    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.1);
                }

                .message-check-icon.me {
                    left: -8px;
                }

                .message-check-icon.them {
                    right: -8px;
                }

                .message-time {
                    font-size: 0.65rem;
                    color: #94a3b8;
                    margin-top: 4px;
                    font-weight: 450;
                }

                /* Input footer */
                .chat-input-footer {
                    padding: 0.85rem 1.25rem;
                    padding-bottom: calc(0.85rem + env(safe-area-inset-bottom));
                    background: rgba(255, 255, 255, 0.9);
                    backdrop-filter: blur(15px);
                    -webkit-backdrop-filter: blur(15px);
                    flex-shrink: 0;
                    border-top: 1px solid rgba(0,0,0,0.06);
                    width: 100%;
                    max-width: 100%;
                    z-index: 20;
                }

                .chat-textarea {
                    padding: 11px 1.25rem !important;
                    min-height: 44px !important;
                    max-height: 120px !important;
                    font-size: 0.9rem !important;
                    font-weight: 400 !important;
                    width: 100% !important;
                    border: 1px solid #e2e8f0 !important;
                    border-radius: 22px !important;
                    outline: none !important;
                    resize: none !important;
                    overflow: hidden !important;
                    background: #f8fafc !important;
                    box-shadow: inset 1px 1px 3px rgba(0, 0, 0, 0.04) !important;
                    color: #0f172a !important;
                    transition: all 0.2s ease !important;
                    display: block !important;
                    line-height: 1.4 !important;
                }

                .chat-textarea:focus {
                    background: white !important;
                    border-color: #cbd5e1 !important;
                    box-shadow: inset 1px 1px 2px rgba(0, 0, 0, 0.02), 0 0 0 3px rgba(15, 23, 42, 0.05) !important;
                }

                .btn-send-message {
                    width: 42px;
                    height: 42px;
                    border-radius: 50%;
                    background: #0f172a;
                    color: #fff;
                    border: none;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    box-shadow: 0 2px 6px rgba(15, 23, 42, 0.15);
                    transition: all 0.2s ease;
                    flex-shrink: 0;
                }

                .btn-send-message:hover:not(:disabled) {
                    background: #1e293b;
                    transform: translateY(-1px);
                    box-shadow: 0 4px 10px rgba(15, 23, 42, 0.2);
                }

                .btn-send-message:active:not(:disabled) {
                    transform: translateY(1px);
                }

                .btn-send-message:disabled {
                    opacity: 0.35;
                    cursor: not-allowed;
                    background: #cbd5e1;
                    box-shadow: none;
                }

                @media (max-width: 991px) {
                    .chat-room-sidebar {
                        display: none;
                    }
                }

                @media (min-width: 992px) {
                    .chat-room-back-btn {
                        display: none !important;
                    }
                }
            `}</style>

            {/* Left Sidebar - Desktop only */}
            <aside className="chat-room-sidebar">
                <div className="sidebar-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                        <button 
                            onClick={handleBack} 
                            className="sidebar-back-btn"
                            title="Back"
                        >
                            <ChevronLeft size={18} strokeWidth={2} />
                        </button>
                        <h2 className="sidebar-title">Chats</h2>
                    </div>
                    <span className="sidebar-count-pill">{unreadCountAll > 0 ? `${unreadCountAll} unread` : `${totalCount} active`}</span>
                </div>
                
                <div className="sidebar-search-container">
                    <Search className="sidebar-search-icon" size={16} />
                    <input 
                        type="text" 
                        placeholder="Search chats..."
                        className="sidebar-search-input"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </div>

                <div className="sidebar-filter-chips">
                    <button 
                        onClick={() => setActiveFilter('all')}
                        className={`sidebar-chip-btn ${activeFilter === 'all' ? 'sidebar-chip-btn-active' : ''}`}
                    >
                        <MessageSquare size={12} />
                        <span>All</span>
                    </button>
                    <button 
                        onClick={() => setActiveFilter('unread')}
                        className={`sidebar-chip-btn ${activeFilter === 'unread' ? 'sidebar-chip-btn-active' : ''}`}
                    >
                        <Inbox size={12} />
                        <span>Unread</span>
                    </button>
                </div>

                <div className="sidebar-rooms-list custom-scrollbar">
                    {filteredRooms.map((room) => {
                        const oUserId = room.members.find(id => id !== currentUser.uid);
                        const rOtherUser = usersMap[oUserId];
                        const cOtherUser = room.membersData?.[oUserId] || { name: 'Student' };
                        const oUser = rOtherUser || cOtherUser;
                        const isUnread = room.unreadCount?.[currentUser.uid] > 0;
                        const isActive = room.id === roomId;

                        return (
                            <div 
                                key={room.id}
                                onClick={() => {
                                    if (room.id !== roomId) {
                                        navigate(`/chat/${room.id}`, { replace: true });
                                    }
                                }}
                                className={`sidebar-room-item ${isActive ? 'sidebar-room-item-active' : ''}`}
                            >
                                <Avatar 
                                    src={oUser.photo || oUser.photoURL} 
                                    name={oUser.name} 
                                    status={isUnread ? 'unread' : null}
                                    showBadge={isUnread}
                                    size="36px"
                                    borderSize="1px"
                                />
                                <div className="sidebar-room-details">
                                    <div className="sidebar-room-header">
                                        <span className="sidebar-room-name">{oUser.name}</span>
                                        <span className="sidebar-room-time">{formatSidebarTime(room.lastMessageAt)}</span>
                                    </div>
                                    <div className="sidebar-room-sub">
                                        <p className={`sidebar-room-last ${isUnread ? 'sidebar-room-last-unread' : ''}`}>
                                            {room.lastSenderId === currentUser.uid ? 'You: ' : ''}{room.lastMessage}
                                        </p>
                                        {isUnread && (
                                            <span className="sidebar-unread-badge">
                                                {room.unreadCount[currentUser.uid]}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </aside>

            {/* Right Chat Area */}
            <div className="chat-room-main">
                {/* Header - Fixed at the very top of the fixed container */}
                <div className="chat-main-header">
                    {selectedMsgs.length > 0 ? (
                        <button onClick={() => setSelectedMsgs([])} className="chat-header-btn">
                            <X size={20} />
                        </button>
                    ) : (
                        <button onClick={handleBack} className="chat-room-back-btn chat-header-btn" title="Back">
                            <ChevronLeft size={20} />
                        </button>
                    )}
                    {selectedMsgs.length > 0 ? (
                        <div className="selected-msgs-toolbar">
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <div className="selected-msgs-count">
                                    {selectedMsgs.length}
                                </div>
                                <button
                                    onClick={selectAllMessages}
                                    className="btn-select-all"
                                >
                                    <Layers size={12} />
                                    {selectedMsgs.length === messages.filter(msg => !msg.deletedBy?.includes(currentUser.uid)).length ? 'Clear' : 'Select All'}
                                </button>
                            </div>
                            <button
                                onClick={() => setShowMultiDeleteConfirm(true)}
                                className="btn-multi-delete"
                            >
                                <Trash2 size={14} /> Delete
                            </button>
                        </div>
                    ) : (
                        <>
                            <Avatar
                                src={otherUser?.photoURL || otherUser?.photo}
                                name={otherUser?.name}
                                size="38px"
                                borderSize="1.5px"
                            />
                            <div className="chat-header-user-info">
                                <h2>{otherUser?.name || 'Student'}</h2>
                                <span className={isOnline ? 'online' : 'offline'}>
                                    {isOnline ? '● Online' : '○ Offline'}
                                </span>
                            </div>
                        </>
                    )}
                </div>

                {/* Messages Area - Fills the middle and scrolls */}
                <div className="chat-messages-container">
                    <div ref={messagesScrollRef} className="chat-messages-scroll custom-scrollbar" style={{ scrollBehavior: 'auto' }}>
                        <div className="chat-encryption-badge">
                            <div className="encryption-pill">
                                <Info size={12} /> Messages are end-to-end encrypted
                            </div>
                        </div>

                        <AnimatePresence initial={false}>
                            {messages.filter(msg => !msg.deletedBy?.includes(currentUser.uid)).map((msg, index) => {
                                const isMe = msg.senderId === currentUser.uid;
                                const isSelected = selectedMsgs.find(m => m.id === msg.id);
                                return (
                                    <motion.div
                                        key={msg.id}
                                        layout={!isInitialRoomLoad.current}
                                        initial={isInitialRoomLoad.current ? false : { opacity: 0, scale: 0.9, y: 10 }}
                                        animate={{
                                            opacity: 1,
                                            scale: isSelected ? 0.98 : 1,
                                            y: 0,
                                            x: selectedMsgs.length > 0 ? (isMe ? -10 : 10) : 0
                                        }}
                                        exit={{ opacity: 0, scale: 0.8, x: isMe ? 20 : -20 }}
                                        transition={{ type: 'spring', stiffness: 500, damping: 30, mass: 1 }}
                                        onPointerDown={() => startPress(msg)}
                                        onPointerUp={() => {
                                            endPress();
                                            if (selectedMsgs.length > 0 && !wasLongPressed.current) {
                                                toggleMessageSelection(msg);
                                            }
                                        }}
                                        onPointerLeave={endPress}
                                        onPointerMove={endPress}
                                        onContextMenu={(e) => {
                                            e.preventDefault();
                                            handleLongPress(msg);
                                        }}
                                        className={`message-bubble-wrapper ${isMe ? 'me' : 'them'}`}
                                    >
                                        <div className={`message-bubble ${isMe ? 'me' : 'them'} ${isSelected ? 'selected' : ''}`}>
                                            {msg.text}
                                            {isSelected && (
                                                <div className={`message-check-icon ${isMe ? 'me' : 'them'}`}>
                                                    <CheckCircle2 size={18} fill="currentColor" color="white" />
                                                </div>
                                            )}
                                        </div>
                                        <span className="message-time">
                                            {msg.createdAt?.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true })}
                                        </span>
                                    </motion.div>
                                );
                            })}
                        </AnimatePresence>
                        <div ref={messagesEndRef} />
                    </div>
                </div>

                {/* Input Area - Fixed at bottom */}
                <div className="chat-input-footer">
                    <form onSubmit={handleSendMessage} style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                        <div style={{ flex: 1, position: 'relative', display: 'flex', alignItems: 'flex-end' }}>
                            <textarea
                                ref={textareaRef}
                                value={newMessage}
                                onChange={(e) => setNewMessage(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter' && !e.shiftKey && window.innerWidth > 768) {
                                        e.preventDefault();
                                        handleSendMessage();
                                    }
                                }}
                                placeholder="Write a message..."
                                className="soft-input custom-scrollbar chat-textarea"
                                style={{
                                    borderRadius: newMessage.includes('\n') || newMessage.length > 40 ? '15px' : '22px'
                                }}
                            />
                        </div>
                        <motion.button
                            type="submit"
                            disabled={!newMessage.trim() || submitting}
                            className="btn-send-message"
                            whileTap={{ scale: 0.95 }}
                        >
                            <Send size={16} />
                        </motion.button>
                    </form>
                </div>
            </div>
            <AlertModal
                isOpen={alertConfig.isOpen}
                title={alertConfig.title}
                message={alertConfig.message}
                type={alertConfig.type}
                onConfirm={() => setAlertConfig({ ...alertConfig, isOpen: false })}
            />
            <ConfirmModal
                isOpen={showDeleteConfirm}
                title="Delete Message?"
                message="Are you sure you want to delete this message? This action cannot be undone."
                type="warning"
                onConfirm={handleDeleteMessage}
                onCancel={() => setShowDeleteConfirm(false)}
                confirmText="Delete"
                cancelText="Keep"
            />
            <ConfirmModal
                isOpen={showMultiDeleteConfirm}
                title={`Delete ${selectedMsgs.length} Messages?`}
                message={`Are you sure you want to delete these ${selectedMsgs.length} messages? This action cannot be undone.`}
                type="warning"
                onConfirm={handleDeleteMultiple}
                onCancel={() => setShowMultiDeleteConfirm(false)}
                confirmText="Delete All"
                cancelText="Cancel"
            />
        </div>
    );
};

export default ChatRoom;
