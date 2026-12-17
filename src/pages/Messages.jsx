import React, { useState, useEffect } from 'react';
import { db } from '../services/firebase';
import { collection, query, where, onSnapshot, getDocs, documentId } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { MessageSquare, ChevronRight, Search, ChevronLeft, Inbox } from 'lucide-react';
import Avatar from '../components/Avatar';
import { usePersistentState } from '../hooks/usePersistentState';
import { MessagesSkeleton, ChatRoomSkeleton } from '../components/Skeleton';
import { createFastTouchNavProps } from '../utils/mobileNav';
import { prefetchRoute } from '../routes/routeLoaders';
import { cacheService } from '../services/cacheService';
import SEO from '../components/SEO';

const Messages = () => {
    const { currentUser } = useAuth();
    const cachedRooms = currentUser ? cacheService.get(`messages_rooms:${currentUser.uid}`) : null;
    const cachedUsers = currentUser ? cacheService.get(`messages_users:${currentUser.uid}`) : null;
    const [rooms, setRooms] = useState(cachedRooms || []);
    const [loading, setLoading] = useState(!cachedRooms);
    const [searchTerm, setSearchTerm] = usePersistentState('messages_search', '');
    const [usersMap, setUsersMap] = useState(cachedUsers || {});
    const [activeFilter, setActiveFilter] = useState('all');
    const navigate = useNavigate();

    useEffect(() => {
        prefetchRoute('/chat/warm');
    }, []);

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
                    const q = query(collection(db, 'publicProfiles'), where(documentId(), 'in', batch));
                    const snap = await getDocs(q);
                    const newMap = {};
                    snap.docs.forEach(d => { newMap[d.id] = d.data(); });
                    setUsersMap(prev => {
                        const merged = { ...prev, ...newMap };
                        if (currentUser) cacheService.set(`messages_users:${currentUser.uid}`, merged, 5 * 60 * 1000);
                        return merged;
                    });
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
            if (currentUser) cacheService.set(`messages_rooms:${currentUser.uid}`, roomsData, 2 * 60 * 1000);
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
            <SEO title="My Messages" description="Access your direct messages with classmates, discuss study guides, and organize group projects on Noteground." noindex={true} />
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
                    background: rgba(248, 250, 252, 0.94);
                    backdrop-filter: blur(12px);
                    -webkit-backdrop-filter: blur(12px);
                    z-index: 100;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    margin: 0 -2rem 0.95rem -2rem;
                    border-bottom: 1px solid rgba(15, 23, 42, 0.06);
                    padding: 0.9rem 2rem 0.72rem 2rem;
                }
                .messages-search-container {
                    position: relative;
                    margin-bottom: 0.65rem;
                    width: 100%;
                }
                .messages-search-input {
                    width: 100%;
                    box-sizing: border-box;
                    padding: 0.56rem 1rem 0.56rem 2.4rem !important;
                    border-radius: 999px !important;
                    background: #ffffff !important;
                    border: 1px solid rgba(99, 102, 241, 0.16) !important;
                    box-shadow: 0 2px 10px -6px rgba(15, 23, 42, 0.1) !important;
                    font-size: 0.8rem !important;
                    font-weight: 450 !important;
                    color: #0f172a !important;
                }
                .messages-search-input::placeholder {
                    color: #94a3b8;
                    font-weight: 400;
                }
                .messages-search-input:focus {
                    border-color: rgba(99, 102, 241, 0.42) !important;
                    box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.1) !important;
                }
                .page-header-left {
                    display: flex;
                    align-items: center;
                    gap: 0.5rem;
                }
                .header-back-btn {
                    width: 32px;
                    height: 32px;
                    border-radius: 50%;
                    background: transparent;
                    border: none;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    touch-action: manipulation;
                    color: #334155;
                    transition: transform 0.15s ease, color 0.15s ease;
                }
                .header-back-btn:hover {
                    color: #0f172a;
                    transform: translateX(-2px);
                }
                .header-page-title {
                    font-size: 0.98rem;
                    font-weight: 600;
                    letter-spacing: -0.02em;
                    color: #0f172a;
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
                    gap: 0.35rem;
                    padding: 0.28rem 0.72rem;
                    background: #eef2ff;
                    border-radius: 999px;
                    border: 1px solid rgba(99, 102, 241, 0.16);
                    font-size: 0.68rem;
                    font-weight: 600;
                    color: #4f46e5;
                }
                .messages-feed-section {
                    display: flex;
                    flex-direction: column;
                    gap: 0.65rem;
                    width: 100%;
                }
                .messages-list-wrapper {
                    display: flex;
                    flex-direction: column;
                    gap: 0.5rem;
                    width: 100%;
                }
                .message-chat-item {
                    display: flex;
                    align-items: center;
                    gap: 0.8rem;
                    padding: 0.72rem 0.9rem;
                    background: #ffffff;
                    box-shadow: 0 4px 14px -8px rgba(15, 23, 42, 0.1);
                    border: 1px solid rgba(15, 23, 42, 0.06);
                    border-radius: 14px;
                    cursor: pointer;
                    touch-action: manipulation;
                    transition: border-color 0.16s ease, box-shadow 0.16s ease, transform 0.14s ease;
                    --avatar-size: 42px;
                    width: 100%;
                    box-sizing: border-box;
                }
                .message-chat-item:hover {
                    border-color: rgba(99, 102, 241, 0.24);
                    box-shadow: 0 8px 20px -10px rgba(79, 70, 229, 0.16);
                }
                .message-chat-item:active {
                    transform: scale(0.99);
                }
                .message-chat-item-unread {
                    border-left: 3px solid #4f46e5;
                    background: linear-gradient(135deg, #ffffff 0%, #f8faff 100%);
                }
                .message-chat-details {
                    flex: 1;
                    min-width: 0;
                }
                .message-chat-header {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    gap: 0.5rem;
                    margin-bottom: 0.15rem;
                }
                .message-chat-name {
                    font-weight: 600;
                    font-size: 0.84rem;
                    color: #0f172a;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }
                .message-chat-time {
                    font-size: 0.66rem;
                    color: #94a3b8;
                    font-weight: 500;
                    flex-shrink: 0;
                }
                .message-chat-sub {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.5rem;
                }
                .message-chat-last {
                    font-size: 0.74rem;
                    color: #64748b;
                    font-weight: 400;
                    margin: 0;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }
                .message-chat-last-unread {
                    color: #0f172a;
                    font-weight: 550;
                }
                .message-chat-arrow {
                    flex-shrink: 0;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    width: 22px;
                    height: 22px;
                    color: #94a3b8;
                    transition: transform 0.16s ease, color 0.16s ease;
                }
                .message-chat-item:hover .message-chat-arrow {
                    color: #4f46e5;
                    transform: translateX(2px);
                }
                .filter-chips-container {
                    display: flex;
                    gap: 0.45rem;
                    margin-bottom: 0.35rem;
                    padding: 0;
                    background: transparent;
                    border: none;
                }
                .chip-btn {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.35rem;
                    padding: 0.36rem 0.8rem;
                    border-radius: 999px;
                    border: 1px solid rgba(15, 23, 42, 0.08);
                    background: #ffffff;
                    font-size: 0.71rem;
                    font-weight: 550;
                    color: #475569;
                    white-space: nowrap;
                    cursor: pointer;
                    touch-action: manipulation;
                    transition: all 0.16s ease;
                }
                .chip-btn-active {
                    background: linear-gradient(135deg, #4f46e5 0%, #4338ca 100%) !important;
                    color: #ffffff !important;
                    border-color: transparent !important;
                    box-shadow: 0 4px 12px -4px rgba(79, 70, 229, 0.35);
                }
                .messages-empty-card {
                    width: 100%;
                    box-sizing: border-box;
                    padding: 3rem 1.25rem;
                    text-align: center;
                    background: #ffffff;
                    border: 1px solid rgba(15, 23, 42, 0.07);
                    box-shadow: 0 8px 22px -12px rgba(15, 23, 42, 0.1);
                    border-radius: 18px;
                }

                @media (max-width: 991px) {
                    .page-header-container {
                        position: sticky;
                        top: 0;
                        background: rgba(248, 250, 252, 0.96);
                        backdrop-filter: none;
                        -webkit-backdrop-filter: none;
                        z-index: 10;
                        margin: 0 -0.65rem 0.55rem -0.65rem;
                        padding: 0.65rem 0.65rem 0.5rem;
                        border-bottom: 1px solid rgba(15, 23, 42, 0.05);
                    }
                    .messages-search-container {
                        margin-bottom: 0.25rem;
                    }
                    .header-page-title {
                        font-size: 0.94rem;
                    }
                    .messages-wrapper {
                        padding: 0 0.65rem 5rem;
                        max-width: 100%;
                    }
                    .message-chat-item {
                        padding: 0.65rem 0.75rem;
                        gap: 0.7rem;
                        border-radius: 13px;
                        --avatar-size: 40px;
                    }
                    .filter-chips-container {
                        background: transparent;
                        padding: 0.1rem 0 0.35rem;
                        margin-bottom: 0.2rem;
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
                        <MessageSquare size={12} />
                        <span>{unreadCount > 0 ? `${unreadCount} Unread` : `${totalCount} Active`}</span>
                    </div>
                </div>
            </div>

            {/* Main Content Feed */}
            <div className="messages-feed-section">
                {/* Search Bar */}
                <div className="messages-search-container">
                    <Search size={15} style={{ position: 'absolute', left: '0.95rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', pointerEvents: 'none' }} />
                    <input
                        type="text"
                        placeholder="Search chats..."
                        className="soft-input messages-search-input"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </div>

                {/* Filter Chips (Unified for mobile & desktop) */}
                <div className="filter-chips-container">
                    <button 
                        onClick={() => setActiveFilter('all')} 
                        className={`chip-btn ${activeFilter === 'all' ? 'chip-btn-active' : ''}`}
                    >
                        <MessageSquare size={13} />
                        <span>All Chats</span>
                        <span style={{ fontSize: '0.64rem', opacity: 0.8 }}>({totalCount})</span>
                    </button>
                    <button 
                        onClick={() => setActiveFilter('unread')} 
                        className={`chip-btn ${activeFilter === 'unread' ? 'chip-btn-active' : ''}`}
                    >
                        <Inbox size={13} />
                        <span>Unread</span>
                        <span style={{ fontSize: '0.64rem', opacity: 0.8 }}>({unreadCount})</span>
                    </button>
                </div>

                <div className="messages-list-wrapper">
                    {filteredRooms.length > 0 ? (
                        filteredRooms.map((room) => {
                            const otherUserId = room.members.find(id => id !== currentUser.uid);
                            const realOtherUser = usersMap[otherUserId];
                            const cachedOtherUser = room.membersData?.[otherUserId] || { name: 'Student' };
                            const otherUser = realOtherUser || cachedOtherUser;
                            const isUnread = room.unreadCount?.[currentUser.uid] > 0;
                            const openRoom = () => {
                                cacheService.set(`chat_room_meta:${room.id}`, { otherUser, room }, 2 * 60 * 1000);
                                navigate(`/chat/${room.id}`, { state: { otherUser, room } });
                            };
                            const touchNavProps = createFastTouchNavProps(navigate, `/chat/${room.id}`, openRoom);

                            return (
                                <div
                                    key={room.id}
                                    role="button"
                                    tabIndex={0}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === ' ') {
                                            e.preventDefault();
                                            openRoom();
                                        }
                                    }}
                                    {...touchNavProps}
                                    onPointerUp={(e) => {
                                        cacheService.set(`chat_room_meta:${room.id}`, { otherUser, room }, 2 * 60 * 1000);
                                        touchNavProps.onPointerUp(e);
                                    }}
                                    className={`message-chat-item ${isUnread ? 'message-chat-item-unread' : ''}`}
                                >
                                    <Avatar 
                                        src={otherUser.photo || otherUser.photoURL} 
                                        name={otherUser.name} 
                                        status={isUnread ? 'unread' : null}
                                        showBadge={isUnread}
                                        flat={true}
                                        size="var(--avatar-size, 42px)"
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
                                                    background: '#4f46e5',
                                                    color: 'white',
                                                    borderRadius: '999px',
                                                    padding: '1px 6px',
                                                    fontSize: '0.6rem',
                                                    fontWeight: '650',
                                                    minWidth: '17px',
                                                    textAlign: 'center'
                                                }}>
                                                    {room.unreadCount[currentUser.uid]}
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    <div className="message-chat-arrow">
                                        <ChevronRight size={15} />
                                    </div>
                                </div>
                            );
                        })
                    ) : (
                        <div className="messages-empty-card">
                            <div style={{ width: '48px', height: '48px', borderRadius: '50%', background: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 0.9rem' }}>
                                <MessageSquare size={22} color="#94a3b8" />
                            </div>
                            <h3 style={{ fontWeight: '600', fontSize: '0.92rem', marginBottom: '0.35rem', color: '#0f172a' }}>No messages found</h3>
                            <p style={{ fontSize: '0.76rem', color: '#64748b', maxWidth: '300px', margin: '0 auto', lineHeight: 1.45 }}>
                                {searchTerm ? 'Try searching for a different user name.' : "Start a conversation by clicking 'Chat with Uploader' on any note."}
                            </p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default Messages;
