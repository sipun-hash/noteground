import React, { useState, useEffect } from 'react';
import { db } from '../services/firebase';
import { collection, query, where, onSnapshot, getDocs } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { MessageSquare, ChevronRight, Search, ChevronLeft, Inbox } from 'lucide-react';
import Avatar from '../components/Avatar';
import { usePersistentState } from '../hooks/usePersistentState';
import { MessagesSkeleton, ChatRoomSkeleton } from '../components/Skeleton';
import SEO from '../components/SEO';

const SOFT_UI = {
    bg: '#f0f2f5',
    card: '#f8f9fa',
    shadowDark: '9px 9px 16px rgba(163, 177, 198, 0.4), -1px -1px 2px rgba(163, 177, 198, 0.1)',
    shadowLight: '-9px -9px 16px rgba(255, 255, 255, 1)',
    inset: 'inset 4px 4px 8px rgba(163, 177, 198, 0.3), inset -4px -4px 8px rgba(255, 255, 255, 1)',
    pressed: 'inset 6px 6px 12px rgba(163, 177, 198, 0.5), inset -6px -6px 12px rgba(255, 255, 255, 1)',
};

const Messages = () => {
    const { currentUser } = useAuth();
    const [rooms, setRooms] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = usePersistentState('messages_search', '');
    const [usersMap, setUsersMap] = useState({});
    const [activeFilter, setActiveFilter] = useState('all');
    const navigate = useNavigate();

    // For desktop device, hide message page and redirect directly to chat (since chat page already has the sidebar chat list)
    useEffect(() => {
        if (window.innerWidth > 991 && !loading && rooms.length > 0) {
            navigate(`/chat/${rooms[0].id}`, { replace: true });
        }
    }, [rooms, loading, navigate]);

    // Fetch participant user profiles scoped strictly to the current user's chat rooms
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
                    console.warn("Failed to fetch participant profile batch:", e);
                }
            }
        };

        fetchParticipantProfiles();
    }, [rooms, currentUser]);

    const handleBack = () => {
        const lastPage = sessionStorage.getItem('last_app_page');
        if (lastPage && lastPage !== '/messages' && !lastPage.startsWith('/chat/')) {
            navigate(lastPage);
        } else if (window.history.state && window.history.state.idx > 0) {
            navigate(-1);
        } else {
            navigate('/');
        }
    };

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
            
            // Sort client-side to avoid composite index requirement
            roomsData.sort((a, b) => {
                const timeA = a.lastMessageAt?.toMillis() || 0;
                const timeB = b.lastMessageAt?.toMillis() || 0;
                return timeB - timeA;
            });
            
            setRooms(roomsData);
            setLoading(false);
        }, (error) => {
            console.error("Error fetching chat rooms:", error);
            setLoading(false);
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
    const unreadCount = rooms.filter(room => room.unreadCount?.[currentUser.uid] > 0).length;

    const formatTime = (timestamp) => {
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

    if (loading) {
        return window.innerWidth > 991 ? <ChatRoomSkeleton /> : <MessagesSkeleton />;
    }

    return (
        <div className="messages-wrapper">
            <SEO title="My Messages – Noteground" description="Access your direct messages with classmates, discuss study guides, and organize group projects on Noteground." />
            <style>{`
                .messages-wrapper {
                    width: 100%;
                    max-width: 100%;
                    margin: 0;
                    padding: 0 2rem 5rem;
                    box-sizing: border-box;
                }
                .page-header-container {
                    position: sticky;
                    top: 0;
                    background: rgba(240, 242, 245, 0.85);
                    backdrop-filter: blur(12px);
                    -webkit-backdrop-filter: blur(12px);
                    z-index: 100;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    margin: 0 -2rem 1.25rem -2rem;
                    border-bottom: 1px solid rgba(0,0,0,0.06);
                    padding: 1.25rem 2rem 0.85rem 2rem;
                }
                .messages-search-container {
                    position: relative;
                    margin-bottom: 0.75rem;
                    width: 100%;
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
                    background: transparent;
                    border: none;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    color: var(--text-main);
                    transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
                }
                .header-back-btn:hover {
                    background: rgba(0,0,0,0.04);
                    transform: translateX(-2px);
                }
                .header-back-btn:active {
                    background: rgba(0,0,0,0.08);
                }
                .header-page-title {
                    font-size: 1.15rem;
                    font-weight: 800;
                    letter-spacing: -0.4px;
                    color: var(--text-main);
                    margin: 0;
                    line-height: 1.2;
                }
                .page-header-right {
                    display: flex;
                    align-items: center;
                }
                .header-badge-capsule {
                    display: flex;
                    align-items: center;
                    gap: 0.5rem;
                    padding: 0.4rem 1rem;
                    background: ${SOFT_UI.card};
                    border-radius: 50px;
                    border: 1px solid rgba(255,255,255,0.8);
                    box-shadow: ${SOFT_UI.shadowDark}, ${SOFT_UI.shadowLight};
                    font-size: 0.75rem;
                    font-weight: 800;
                    color: var(--text-main);
                }
                .messages-feed-section {
                    display: flex;
                    flex-direction: column;
                    gap: 1rem;
                    width: 100%;
                }
                .messages-list-wrapper {
                    display: flex;
                    flex-direction: column;
                    gap: 0.65rem;
                    width: 100%;
                }
                .message-chat-item {
                    display: flex;
                    align-items: center;
                    gap: 1.25rem;
                    padding: 0.95rem 1.35rem;
                    background: ${SOFT_UI.card};
                    box-shadow: ${SOFT_UI.shadowDark}, ${SOFT_UI.shadowLight};
                    border: 1px solid rgba(255,255,255,0.8);
                    border-radius: 16px;
                    cursor: pointer;
                    transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
                    --avatar-size: 52px;
                    width: 100%;
                    box-sizing: border-box;
                }
                .message-chat-item:hover {
                    transform: translateY(-2px);
                    box-shadow: 12px 12px 20px rgba(163, 177, 198, 0.5), -12px -12px 20px rgba(255, 255, 255, 1);
                    background: white;
                }
                .message-chat-item-unread {
                    border-left: 3px solid var(--primary);
                }
                .message-chat-details {
                    flex: 1;
                    min-width: 0;
                }
                .message-chat-header {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    margin-bottom: 0.2rem;
                }
                .message-chat-name {
                    font-weight: 800;
                    font-size: 0.95rem;
                    color: var(--text-main);
                }
                .message-chat-time {
                    font-size: 0.72rem;
                    color: var(--text-muted);
                    font-weight: 700;
                }
                .message-chat-sub {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.5rem;
                }
                .message-chat-last {
                    font-size: 0.8rem;
                    color: var(--text-muted);
                    font-weight: 500;
                    margin: 0;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }
                .message-chat-last-unread {
                    color: var(--text-main);
                    font-weight: 700;
                }
                .message-chat-arrow {
                    flex-shrink: 0;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    width: 24px;
                    height: 24px;
                    border-radius: 50%;
                    background: transparent;
                    transition: all 0.2s ease;
                }
                .message-chat-item:hover .message-chat-arrow {
                    background: rgba(0,0,0,0.04);
                    transform: translateX(4px);
                }
                .filter-chips-container {
                    display: flex;
                    gap: 0.5rem;
                    margin-bottom: 0.75rem;
                    border-bottom: 1px solid rgba(0,0,0,0.06);
                    padding-bottom: 0.5rem;
                }
                .chip-btn {
                    display: flex;
                    align-items: center;
                    gap: 0.4rem;
                    padding: 0.5rem 0.9rem;
                    border-radius: 50px;
                    border: 1px solid rgba(0,0,0,0.06);
                    background: ${SOFT_UI.card};
                    font-size: 0.75rem;
                    font-weight: 800;
                    color: var(--text-main);
                    white-space: nowrap;
                    cursor: pointer;
                    transition: all 0.2s ease;
                }
                .chip-btn-active {
                    background: var(--primary) !important;
                    color: white !important;
                    border-color: var(--primary) !important;
                }

                @media (max-width: 991px) {
                    .page-header-container {
                        position: sticky;
                        top: 0;
                        background: rgba(240, 242, 245, 0.85);
                        backdrop-filter: blur(12px);
                        -webkit-backdrop-filter: blur(12px);
                        z-index: 10;
                        margin: 0 -0.5rem 0.5rem -0.5rem;
                        padding: 0.75rem 0.5rem 0.5rem;
                        border-bottom: none;
                    }
                    .messages-search-container {
                        margin-bottom: 0.4rem;
                    }
                    .header-page-title {
                        font-size: 1rem;
                    }
                    .messages-wrapper {
                        padding: 0px 0.5rem 5rem;
                        max-width: 100%;
                    }
                    .message-chat-item {
                        padding: 0.75rem 0.75rem 0.75rem 0.65rem;
                        gap: 0.75rem;
                        border-radius: 12px;
                        --avatar-size: 42px;
                    }
                    .filter-chips-container {
                        position: sticky;
                        top: 48px;
                        background: var(--bg-main, white);
                        z-index: 9;
                        padding: 0.25rem 0.5rem 0.5rem;
                        margin-bottom: 0.5rem;
                    }
                }
            `}</style>

            {/* Header */}
            <div className="page-header-container">
                <div className="page-header-left">
                    <button onClick={handleBack} className="header-back-btn">
                        <ChevronLeft size={20} strokeWidth={2.5} />
                    </button>
                    <h1 className="header-page-title">Messages</h1>
                </div>
                <div className="page-header-right">
                    <div className="header-badge-capsule">
                        <MessageSquare size={14} color="var(--primary)" />
                        <span>{unreadCount > 0 ? `${unreadCount} Unread` : `${totalCount} Active`}</span>
                    </div>
                </div>
            </div>

            {/* Main Content Feed */}
            <div className="messages-feed-section">
                {/* Search Bar */}
                <div className="messages-search-container">
                    <Search size={18} style={{ position: 'absolute', left: '1.2rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                    <input
                        type="text"
                        placeholder="Search chats..."
                        className="soft-input"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        style={{ paddingLeft: '3.2rem', borderRadius: '14px', width: '100%', boxSizing: 'border-box' }}
                    />
                </div>

                {/* Filter Chips (Unified for mobile & desktop) */}
                <div className="filter-chips-container">
                    <button 
                        onClick={() => setActiveFilter('all')} 
                        className={`chip-btn ${activeFilter === 'all' ? 'chip-btn-active' : ''}`}
                    >
                        <MessageSquare size={14} />
                        <span>All Chats</span>
                        <span style={{ fontSize: '0.65rem', opacity: 0.8 }}>({totalCount})</span>
                    </button>
                    <button 
                        onClick={() => setActiveFilter('unread')} 
                        className={`chip-btn ${activeFilter === 'unread' ? 'chip-btn-active' : ''}`}
                    >
                        <Inbox size={14} />
                        <span>Unread</span>
                        <span style={{ fontSize: '0.65rem', opacity: 0.8 }}>({unreadCount})</span>
                    </button>
                </div>

                <div className="messages-list-wrapper">
                    <AnimatePresence mode="popLayout">
                        {filteredRooms.length > 0 ? (
                            filteredRooms.map((room) => {
                                const otherUserId = room.members.find(id => id !== currentUser.uid);
                                const realOtherUser = usersMap[otherUserId];
                                const cachedOtherUser = room.membersData?.[otherUserId] || { name: 'Student' };
                                const otherUser = realOtherUser || cachedOtherUser;
                                const isUnread = room.unreadCount?.[currentUser.uid] > 0;

                                return (
                                    <motion.div
                                        key={room.id}
                                        layout
                                        initial={{ opacity: 0 }}
                                        animate={{ opacity: 1 }}
                                        exit={{ opacity: 0 }}
                                        style={{ width: '100%', minWidth: 0 }}
                                    >
                                        <div
                                            onClick={() => navigate(`/chat/${room.id}`)}
                                            className={`message-chat-item ${isUnread ? 'message-chat-item-unread' : ''}`}
                                        >
                                            <Avatar 
                                                src={otherUser.photo || otherUser.photoURL} 
                                                name={otherUser.name} 
                                                status={isUnread ? 'unread' : null}
                                                showBadge={isUnread}
                                                size="var(--avatar-size, 52px)"
                                            />

                                            <div className="message-chat-details">
                                                <div className="message-chat-header">
                                                    <span className="message-chat-name">
                                                        {otherUser.name}
                                                    </span>
                                                    <span className="message-chat-time">
                                                        {formatTime(room.lastMessageAt)}
                                                    </span>
                                                </div>
                                                <div className="message-chat-sub">
                                                    <p className={`message-chat-last ${isUnread ? 'message-chat-last-unread' : ''}`}>
                                                        {room.lastSenderId === currentUser.uid ? 'You: ' : ''}{room.lastMessage || 'Sent a message'}
                                                    </p>
                                                    {isUnread && (
                                                        <span style={{
                                                            background: 'var(--primary)',
                                                            color: 'white',
                                                            borderRadius: '50px',
                                                            padding: '2px 6px',
                                                            fontSize: '0.65rem',
                                                            fontWeight: '900',
                                                            minWidth: '18px',
                                                            textAlign: 'center'
                                                        }}>
                                                            {room.unreadCount[currentUser.uid]}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="message-chat-arrow">
                                                <ChevronRight size={16} color="var(--text-muted)" />
                                            </div>
                                        </div>
                                    </motion.div>
                                );
                            })
                        ) : (
                            <div style={{ width: '100%', boxSizing: 'border-box', padding: '4.5rem 1.5rem', textAlign: 'center', background: SOFT_UI.card, boxShadow: `${SOFT_UI.shadowDark}, ${SOFT_UI.shadowLight}`, border: '1px solid rgba(255,255,255,0.8)', borderRadius: '20px' }}>
                                <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: 'var(--bg-main)', boxShadow: 'var(--shadow-inset)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.25rem' }}>
                                    <MessageSquare size={32} color="var(--text-muted)" opacity={0.3} />
                                </div>
                                <h3 style={{ fontWeight: '800', marginBottom: '0.5rem', color: 'var(--text-main)' }}>No messages found</h3>
                                <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', maxWidth: '320px', margin: '0 auto' }}>
                                    {searchTerm ? 'Try searching for a different user name.' : "Start a conversation by clicking 'Chat with Uploader' on any note."}
                                </p>
                            </div>
                        )}
                    </AnimatePresence>
                </div>
            </div>
        </div>
    );
};

export default Messages;
