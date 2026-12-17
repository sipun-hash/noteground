import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
    collection, getDocs, deleteDoc, doc, updateDoc,
    query, orderBy, onSnapshot, setDoc, getDoc, arrayUnion, increment,
    addDoc, serverTimestamp, limit, writeBatch, runTransaction
} from 'firebase/firestore';
import { db } from '../services/firebase';
import {
    LayoutDashboard, FileText, Users, Palette, Settings2,
    Trash2, Download, Search, ChevronRight, ShieldCheck,
    TrendingUp, BookOpen, Eye, BarChart3, RefreshCw,
    Save, Check, X, AlertTriangle, Globe, Type, Layers,
    LogOut, Send, Gift, Ban, UserCheck, MessageSquare, HelpCircle, Inbox, Plus, Edit2, Menu,
    Activity, CheckCircle, AlertCircle, Trophy, Hash, Upload, Award, History, Clock, Book, ChevronDown, User,
    Bell, Info, Shield, Zap, Star, Heart, Flag, AlertOctagon, Sparkles, Smile, Rocket
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { ConfirmModal, ButtonLoader } from '../components/Feedback';
import VerifiedBadge from '../components/VerifiedBadge';
import BroadcastModal from '../components/BroadcastModal';
import { deleteNoteWithReconciliation } from '../services/noteActions';
import { throttle } from '../utils/throttle';
import { isAdminUser } from '../utils/adminAuth';
import { toTimestampMs } from '../utils/dateFormat';

const ICON_MAP = {
    Bell, Info, Shield, Zap, Star, Heart, Flag, AlertOctagon, Sparkles, Smile, Rocket, Award, Gift, AlertTriangle, MessageSquare
};

const SOFT_UI = {
    elevation: 'var(--shadow-dark)',
    recessed: 'var(--shadow-inset)',
    bg: 'var(--surface)',
    accent: 'var(--primary)',
    secondary: 'var(--text-muted)',
    text: 'var(--text-main)',
    muted: 'var(--text-muted)',
    pill: 'var(--radius-pill)',
    card: 'var(--radius-card)'
};


const THEMES = {
    midnight: { name: 'Midnight Fusion', primary: '#1e40af', bg: '#f0f7ff', border: '#e0f2fe' },
    indigo: { name: 'Indigo Aura', primary: '#4f46e5', bg: '#f5f3ff', border: '#ede9fe' },
    emerald: { name: 'Forest Serenity', primary: '#059669', bg: '#f0fdf4', border: '#dcfce7' },
    rose: { name: 'Crimson Velvet', primary: '#dc2626', bg: '#fff1f2', border: '#ffe4e6' },
    amber: { name: 'Amber Glow', primary: '#d97706', bg: '#fffbeb', border: '#fef3c7' },
    dark: { name: 'Onyx Stealth', primary: '#111827', bg: '#f8fafc', border: '#f1f5f9' }
};


/* ── Small components ── */
const StatCard = ({ icon: Icon, label, value, color = 'var(--primary)', style = {} }) => (
    <div className="soft-card" style={{ padding: '0.85rem 1rem', display: 'flex', alignItems: 'center', gap: '0.75rem', flex: 1, borderRadius: '14px', ...style }}>
        <div style={{ color: color, display: 'flex', alignItems: 'center', justifyContent: 'center', width: '28px', height: '28px', flexShrink: 0 }}>
            <Icon size={22} />
        </div>
        <div style={{ minWidth: 0 }}>
            <span style={{ fontSize: '1.25rem', fontWeight: '700', lineHeight: 1, display: 'block' }}>{value}</span>
            <span style={{ display: 'block', fontSize: '0.62rem', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--text-muted)', marginTop: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{label}</span>
        </div>
    </div>
);

const SectionTitle = ({ children, style = {} }) => (
    <h2 style={{ fontSize: '0.85rem', fontWeight: '650', textTransform: 'uppercase', letterSpacing: '0.8px', color: 'var(--text-muted)', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem', ...style }}>
        {children}
    </h2>
);


const Toast = ({ msg, type }) => (
    <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.9 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, scale: 0.9 }}
        style={{
            position: 'fixed', bottom: '5rem', left: '50%', transform: 'translateX(-50%)',
            background: type === 'success' ? '#10b981' : '#dc2626',
            color: '#fff', padding: '0.75rem 1.5rem', borderRadius: '50px',
            fontWeight: '600', fontSize: '0.875rem', zIndex: 9999,
            boxShadow: '0 8px 24px rgba(0,0,0,0.2)',
            display: 'flex', alignItems: 'center', gap: '0.5rem'
        }}
    >
        {type === 'success' ? <Check size={16} /> : <X size={16} />} {msg}
    </motion.div>
);

const AdminSelect = ({ value, onChange, options, icon: Icon, width = '180px', style = {} }) => {
    const [isOpen, setIsOpen] = useState(false);
    const selected = (options || []).find(o => o.id === value) || (options && options[0]) || { label: 'Select...' };

    return (
        <div style={{ position: 'relative', width: width }}>
            <button
                onClick={() => setIsOpen(!isOpen)}
                className="soft-card"
                style={{
                    width: '100%', padding: '0.65rem 1rem', display: 'flex', alignItems: 'center', gap: '0.6rem',
                    cursor: 'pointer', transition: 'all 0.2s', border: 'none', background: 'var(--bg-main)',
                    fontSize: '0.8rem', fontWeight: '600', color: 'var(--primary)', justifyContent: 'space-between',
                    borderRadius: '12px',
                    ...style
                }}
            >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
                    {Icon && <Icon size={14} color="var(--text-muted)" />}
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{selected.label}</span>
                </div>
                <ChevronRight size={14} style={{ transform: isOpen ? 'rotate(90deg)' : 'rotate(0deg)', transition: 'transform 0.2s', color: 'var(--text-muted)' }} />
            </button>

            <AnimatePresence>
                {isOpen && (
                    <>
                        <div style={{ position: 'fixed', inset: 0, zIndex: 100 }} onClick={() => setIsOpen(false)} />
                        <motion.div
                            initial={{ opacity: 0, scale: 0.92, transformOrigin: 'top center' }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.92 }}
                            style={{
                                position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 101,
                                marginTop: '8px', background: 'rgba(255,255,255,0.95)', borderRadius: '14px',
                                boxShadow: '0 10px 30px rgba(0,0,0,0.1)', padding: '0.5rem',
                                overflow: 'hidden', backdropFilter: 'blur(10px)', border: '1px solid rgba(255,255,255,0.5)'
                            }}
                        >
                            {(options || []).map(opt => (
                                <button
                                    key={opt.id}
                                    onClick={() => { onChange(opt.id); setIsOpen(false); }}
                                    style={{
                                        width: '100%', padding: '0.6rem 0.85rem', textAlign: 'left',
                                        background: value === opt.id ? 'rgba(99,102,241,0.08)' : 'transparent',
                                        color: value === opt.id ? 'var(--primary)' : 'var(--text-main)',
                                        border: 'none', borderRadius: '8px', fontSize: '0.78rem',
                                        fontWeight: value === opt.id ? '650' : '500', cursor: 'pointer',
                                        display: 'flex', alignItems: 'center', gap: '0.6rem', transition: 'all 0.15s'
                                    }}
                                >
                                    {value === opt.id && <div style={{ width: '4px', height: '14px', borderRadius: '4px', background: 'var(--primary)' }} />}
                                    {opt.label}
                                </button>
                            ))}
                        </motion.div>
                    </>
                )}
            </AnimatePresence>
        </div>
    );
};

/* ════════════════════════════════════════════ */
const AdminPanel = () => {
    const { currentUser, loading } = useAuth();
    const navigate = useNavigate();

    const [tab, setTab] = useState('dashboard');
    const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
    const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
    const [isMobile, setIsMobile] = useState(window.innerWidth < 1024);

    useEffect(() => {
        const handleResize = throttle(() => {
            const mobile = window.innerWidth < 1024;
            setIsMobile(mobile);
            if (!mobile) {
                setIsMobileSidebarOpen(false);
            }
        }, 150);
        window.addEventListener('resize', handleResize);
        return () => {
            window.removeEventListener('resize', handleResize);
            handleResize.cancel();
        };
    }, []);

    useEffect(() => {
        if (isMobile && isMobileSidebarOpen) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = '';
        }
        return () => {
            document.body.style.overflow = '';
        };
    }, [isMobile, isMobileSidebarOpen]);

    const [notes, setNotes] = useState([]);
    const [users, setUsers] = useState([]);
    const [siteConfig, setSiteConfig] = useState({
        siteName: 'Noteground',
        brandingTagline: 'FIND, UPLOAD & EDIT STUDY PDFS.',
        heroTitle: 'Find & Share Academic Notes.',
        heroSubtitle: 'Search student-shared PDFs for lectures and exams, upload your notes to earn credits, or use client-side PDF tools.',
        primaryColor: '#2d3436',
        accentColor: '#6366f1',
        bgColor: '#ebf0f3',
        borderRadius: '0',
        fontFamily: "'Outfit', sans-serif",
        maxUploadMB: 5,
        allowedTypes: 'PDF',
        metaDescription: 'Share and download academic notes for free.',
        subjects: ['Mathematics', 'Physics', 'Chemistry', 'Biology', 'Computer Science', 'History', 'Geography'],
        creditsPerUpload: 5,
        downloadCost: 1,
        autoVerifyNotes: false,
        maintenanceMode: false,
        allowGuest: true,
        allowSignups: true,
        showLeaderboard: true,
        showHomeSlider: true,
        supportEmail: 'support@noteground.in',
        githubRepo: 'https://github.com/mrsipun',
        platformVersion: '2.5.0-PRO',
        broadcast: {
            id: '',
            title: '',
            message: '',
            image: '',
            buttonText: 'Got it',
            buttonLink: '',
            active: false
        }
    });
    const [subjectInput, setSubjectInput] = useState('');
    const [configLoading, setConfigLoading] = useState(true);
    const [searchNotes, setSearchNotes] = useState('');
    const [searchUsers, setSearchUsers] = useState('');
    const [toast, setToast] = useState(null);
    const [deleting, setDeleting] = useState(null);
    const [saving, setSaving] = useState(false);
    const [noteToDelete, setNoteToDelete] = useState(null);
    const [showWipeModal, setShowWipeModal] = useState(false);
    const [showSaveModal, setShowSaveModal] = useState(false);
    const [showFontDropdown, setShowFontDropdown] = useState(false);
    const [broadcastMsg, setBroadcastMsg] = useState('');
    const [broadcasting, setBroadcasting] = useState(false);
    const [targetedUser, setTargetedUser] = useState(null);
    const [directMsg, setDirectMsg] = useState('');
    const [noteToVerify, setNoteToVerify] = useState(null);
    const [userToBan, setUserToBan] = useState(null);
    const [userToGift, setUserToGift] = useState(null);
    const [showBroadcastConfirm, setShowBroadcastConfirm] = useState(false);
    const [showDMConfirm, setShowDMConfirm] = useState(false);
    const [pendingToggleSetting, setPendingToggleSetting] = useState(null);
    const [subjectToRemove, setSubjectToRemove] = useState(null);
    const [pendingReset, setResetConfirm] = useState(null);
    const [queries, setQueries] = useState([]);
    const [searchLogs, setSearchLogs] = useState([]);
    const [querySearch, setQuerySearch] = useState('');

    // Reports Management States
    const [reports, setReports] = useState([]);
    const [reportSearch, setReportSearch] = useState('');
    const [reportFilterStatus, setReportFilterStatus] = useState('all');
    
    // Appeals Management States
    const [appeals, setAppeals] = useState([]);
    const [appealSearch, setAppealSearch] = useState('');
    const [appealFilterStatus, setAppealFilterStatus] = useState('pending');
    const [appealToResolve, setAppealToResolve] = useState(null);
    const [appealResolveType, setAppealResolveType] = useState(null);

    // User Management States
    const [selectedUserDetails, setSelectedUserDetails] = useState(null);
    const [userToEdit, setUserToEdit] = useState(null);
    const [editUserForm, setEditUserForm] = useState({ credits: 0, verified: false, adminNote: '' });
    const [userFiltersStatus, setUserFiltersStatus] = useState('all');
    const [userSortBy, setUserSortBy] = useState('joined');
    const [userSearchTerm, setUserSearchTerm] = useState('');

    // Query Management States
    const [queryFilterStatus, setQueryFilterStatus] = useState('all');
    const [querySortBy, setQuerySortBy] = useState('newest');

    // Broadcast Management States
    const [broadcastType, setBroadcastType] = useState('update');
    const [broadcastTarget, setBroadcastTarget] = useState('all');
    const [broadcastLink, setBroadcastLink] = useState('');
    const [broadcastHistory, setBroadcastHistory] = useState([]);
    const [broadcastIcon, setBroadcastIcon] = useState('Bell');
    const [broadcastTheme, setBroadcastTheme] = useState('indigo');
    const [broadcastPriority, setBroadcastPriority] = useState('standard');
    const [broadcastImage, setBroadcastImage] = useState('');
    const [logToDelete, setLogToDelete] = useState(null);
    const [logFilter, setLogFilter] = useState('all');
    const [pulseScheduledDate, setPulseScheduledDate] = useState('');
    const [showModalPreview, setShowModalPreview] = useState(false);
    const [scheduledBroadcasts, setScheduledBroadcasts] = useState([]);

    const BROADCAST_TEMPLATES = [
        { label: '🚀 Update', msg: `A system kernel update is now live. Please refresh to synchronize latest performance enhancements.`, type: 'update', icon: 'Rocket', theme: 'indigo' },
        { label: '💰 Gift', msg: `Gratitude Deposit: We've credited your account with +20 free downloads as a token of appreciation.`, type: 'promo', icon: 'Gift', theme: 'emerald' },
        { label: '⚙️ Maintenance', msg: `Scheduled Maintenance: System optimization will commence tonight at 12 AM GMT. expect brief downtime.`, type: 'alert', icon: 'AlertOctagon', theme: 'rose' },
        { label: '📚 New Notes', msg: `Catalog Expansion: New academic resources have been verified in the trending section. Explore now.`, type: 'update', icon: 'Sparkles', theme: 'amber', link: '/' }
    ];

    // Processed Users (Calculates note counts and handles search/filter/sort)
    const processedUsers = users.map(u => ({
        ...u,
        noteCount: notes.filter(n => n.uploadedBy === u.id || n.uploadedBy === u.uid).length
    })).filter(u => {
        const matchesSearch = (u.name || '').toLowerCase().includes(userSearchTerm.toLowerCase()) ||
            (u.email || '').toLowerCase().includes(userSearchTerm.toLowerCase());
        const matchesStatus = userFiltersStatus === 'all' ||
            (userFiltersStatus === 'active' && u.reports < 5) ||
            (userFiltersStatus === 'banned' && u.reports >= 5) ||
            (userFiltersStatus === 'verified' && u.verified);
        return matchesSearch && matchesStatus;
    }).sort((a, b) => {
        if (userSortBy === 'joined') return (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0);
        if (userSortBy === 'credits') return (b.credits || 0) - (a.credits || 0);
        if (userSortBy === 'notes') return (b.noteCount || 0) - (a.noteCount || 0);
        return 0;
    });

    // Processed Queries (Support Tickets)
    const processedQueries = queries.filter(q => {
        const matchesSearch = (q.name || '').toLowerCase().includes(querySearch.toLowerCase()) ||
            (q.email || '').toLowerCase().includes(querySearch.toLowerCase()) ||
            (q.message || '').toLowerCase().includes(querySearch.toLowerCase());
        const matchesStatus = queryFilterStatus === 'all' || q.status === queryFilterStatus;
        return matchesSearch && matchesStatus;
    }).sort((a, b) => {
        if (querySortBy === 'newest') return (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0);
        if (querySortBy === 'oldest') return (a.createdAt?.toMillis?.() || 0) - (b.createdAt?.toMillis?.() || 0);
        return 0;
    });

    // Processed Reports
    const processedReports = reports.filter(r => {
        const matchesSearch = (r.noteTitle || '').toLowerCase().includes(reportSearch.toLowerCase()) ||
            (r.reason || '').toLowerCase().includes(reportSearch.toLowerCase()) ||
            (r.noteId || '').toLowerCase().includes(reportSearch.toLowerCase());
        const matchesStatus = reportFilterStatus === 'all' || 
            (reportFilterStatus === 'pending' ? true : false); // Placeholder for now if needed
        return matchesSearch && matchesStatus;
    });

    const processedAppeals = appeals.filter(a => {
        const matchesSearch = (a.userName || '').toLowerCase().includes(appealSearch.toLowerCase()) ||
            (a.userEmail || '').toLowerCase().includes(appealSearch.toLowerCase()) ||
            (a.reason || '').toLowerCase().includes(appealSearch.toLowerCase());
        const matchesStatus = appealFilterStatus === 'all' || a.status === appealFilterStatus;
        return matchesSearch && matchesStatus;
    });

    // Processed Search Logs (Aggregated by query)
    const processedSearchLogs = Object.values(searchLogs.reduce((acc, log) => {
        if (!log.query) return acc;
        const queryStr = log.query.toLowerCase().trim();
        if (!acc[queryStr]) {
            acc[queryStr] = { 
                id: queryStr, 
                query: log.query, 
                count: 0, 
                lastSearched: log.timestamp,
                lastUser: log.userEmail || 'Anonymous',
                lastUserId: log.userId || 'anonymous'
            };
        }
        acc[queryStr].count += 1;
        
        // Update to the most recent timestamp if needed
        const nextLogMs = toTimestampMs(log.timestamp);
        const prevLogMs = toTimestampMs(acc[queryStr].lastSearched);
        if (nextLogMs !== null && (prevLogMs === null || nextLogMs > prevLogMs)) {
            acc[queryStr].lastSearched = log.timestamp;
            acc[queryStr].lastUser = log.userEmail || 'Anonymous';
            acc[queryStr].lastUserId = log.userId || 'anonymous';
        } else if (log.timestamp && !acc[queryStr].lastSearched) {
            acc[queryStr].lastSearched = log.timestamp;
        }

        return acc;
    }, {})).sort((a, b) => b.count - a.count);

    // Filtering & Notes Management
    const [notesFilterSubject, setNotesFilterSubject] = useState('all');
    const [notesFilterVerified, setNotesFilterVerified] = useState('all');
    const [editingScheduledId, setEditingScheduledId] = useState(null);
    const pulseComposerRef = React.useRef(null);
    const [notesSortBy, setNotesSortBy] = useState('newest');
    const [notesViewMode, setNotesViewMode] = useState('list');
    const [selectedNotes, setSelectedNotes] = useState(new Set());
    const [editingNoteTitle, setEditingNoteTitle] = useState(null);
    const [editingTitleValue, setEditingTitleValue] = useState('');
    const [visibleColumns, setVisibleColumns] = useState({
        subject: true,
        author: true,
        downloads: true,
        status: true
    });
    const [showColumnSettings, setShowColumnSettings] = useState(false);

    const exportToCSV = () => {
        const headers = ['Title', 'Subject', 'Author', 'Downloads', 'Status', 'Date'];
        const rows = processedNotes.map(n => [
            `"${n.title}"`,
            n.subject || 'N/A',
            n.userName || 'Unknown',
            n.downloadCount || 0,
            n.verified ? 'Verified' : 'Pending',
            n.createdAt?.toDate ? n.createdAt.toDate().toLocaleDateString() : 'New'
        ]);
        const csvContent = [headers, ...rows].map(e => e.join(",")).join("\n");
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.setAttribute("href", url);
        link.setAttribute("download", `noteground_report_${new Date().toLocaleDateString()}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        showToast('Exporting current view to CSV...');
    };

    const toggleFeatured = async (note) => {
        try {
            await updateDoc(doc(db, 'notes', note.id), {
                featured: !note.featured
            });
            showToast(note.featured ? 'Removed from featured.' : 'Marked as Featured!');
        } catch { showToast('Sync failed.', 'error'); }
    };

    // Guard: only admin
    useEffect(() => {
        if (loading) return;
        if (!currentUser) { navigate('/login'); return; }
        if (!isAdminUser(currentUser)) { navigate('/'); return; }
    }, [currentUser, loading, navigate]);

    const showToast = (msg, type = 'success') => {
        setToast({ msg, type });
        setTimeout(() => setToast(null), 3000);
    };

    // Load notes
    useEffect(() => {
        const q = query(collection(db, 'notes'), orderBy('createdAt', 'desc'));
        const unsub = onSnapshot(q, snap => {
            setNotes(snap.docs.map(d => ({ id: d.id, ...d.data() })));
        }, (err) => console.warn("Admin notes fetch failed:", err));
        return unsub;
    }, []);

    // Load users
    useEffect(() => {
        getDocs(collection(db, 'users')).then(snap => {
            setUsers(snap.docs.map(d => ({ id: d.id, ...d.data() })));
        });
    }, []);

    // Load site config
    useEffect(() => {
        getDoc(doc(db, 'config', 'site')).then(snap => {
            if (snap.exists()) {
                const data = snap.data();
                setSiteConfig(p => ({ 
                    ...p, 
                    ...data,
                    broadcast: data.broadcast || p.broadcast
                }));
            }
            setConfigLoading(false);
        }).catch(() => setConfigLoading(false));
    }, []);

    // Load Queries
    useEffect(() => {
        const q = query(collection(db, 'queries'), orderBy('createdAt', 'desc'));
        const unsub = onSnapshot(q, snap => {
            setQueries(snap.docs.map(d => ({ id: d.id, ...d.data() })));
        }, (err) => console.warn("Admin queries fetch failed:", err));
        return unsub;
    }, []);

    // Fetch Broadcast History
    useEffect(() => {
        const q = query(collection(db, 'broadcasts'), orderBy('sentAt', 'desc'), limit(10));
        return onSnapshot(q, s => setBroadcastHistory(s.docs.map(d => ({ ...d.data(), id: d.id }))), (err) => console.warn("Admin broadcasts fetch failed:", err));
    }, []);

    // Load Reports
    useEffect(() => {
        const q = query(collection(db, 'reports'), orderBy('timestamp', 'desc'));
        const unsub = onSnapshot(q, snap => {
            setReports(snap.docs.map(d => ({ id: d.id, ...d.data() })));
        }, (err) => console.warn("Admin reports fetch failed:", err));
        return unsub;
    }, []);

    // Load Search Logs
    useEffect(() => {
        const q = query(collection(db, 'searchLogs'), orderBy('timestamp', 'desc'), limit(500));
        const unsub = onSnapshot(q, snap => {
            setSearchLogs(snap.docs.map(d => ({ id: d.id, ...d.data() })));
        }, (err) => console.warn("Admin searchLogs fetch failed:", err));
        return unsub;
    }, []);

    // Load Appeals
    useEffect(() => {
        const q = query(collection(db, 'appeals'), orderBy('timestamp', 'desc'));
        const unsub = onSnapshot(q, snap => {
            setAppeals(snap.docs.map(d => ({ id: d.id, ...d.data() })));
        }, (err) => console.warn("Admin appeals fetch failed:", err));
        return unsub;
    }, []);

    // Load Scheduled Broadcasts
    useEffect(() => {
        const q = query(collection(db, 'scheduled_broadcasts'), orderBy('scheduledTime', 'asc'));
        return onSnapshot(q, s => setScheduledBroadcasts(s.docs.map(d => ({ ...d.data(), id: d.id }))));
    }, []);

    const handleGlobalBroadcast = async (isImmediate = true) => {
        if (!broadcastMsg.trim()) return;
        if (!isImmediate && !pulseScheduledDate) {
            showToast('Please select a schedule date.', 'error');
            return;
        }

        setBroadcasting(true);
        try {
            const B_ID = editingScheduledId || ('bc_' + Date.now() + Math.random().toString(36).substr(2, 5));
            const schedTime = !isImmediate && pulseScheduledDate ? new Date(pulseScheduledDate).getTime() : null;
            if (!isImmediate && (!schedTime || isNaN(schedTime))) {
                showToast('Invalid schedule date.', 'error');
                setBroadcasting(false);
                return;
            }

            const notification = {
                id: B_ID,
                title: broadcastType === 'alert' ? 'Security Audit' : broadcastType === 'promo' ? 'Deposit Confirmed' : 'System Update',
                message: broadcastMsg,
                type: broadcastType,
                theme: broadcastTheme,
                icon: broadcastIcon,
                priority: broadcastPriority,
                image: broadcastImage.trim() || null,
                link: broadcastLink.trim() || null,
                time: new Date().toISOString(),
                scheduledTime: schedTime,
                read: false
            };

            // Calculate Audience for Log/Targeting
            let targetAudience = users;
            if (broadcastTarget === 'verified') targetAudience = users.filter(u => u.verified);
            if (broadcastTarget === 'new') targetAudience = users.filter(u => { const ms = toTimestampMs(u.createdAt); return ms !== null && (Date.now() - ms) < 604800000; });

            if (isImmediate) {
                // 1. Batch Process
                const BATCH_SIZE = 400;
                for (let i = 0; i < targetAudience.length; i += BATCH_SIZE) {
                    const batch = writeBatch(db);
                    const chunk = targetAudience.slice(i, i + BATCH_SIZE);
                    chunk.forEach(u => {
                        const userRef = doc(db, 'users', u.id);
                        batch.set(userRef, { notifications: arrayUnion(notification) }, { merge: true });
                    });
                    await batch.commit();
                }

                // 2. Record History
                await addDoc(collection(db, 'broadcasts'), {
                    ...notification,
                    target: broadcastTarget,
                    sentAt: serverTimestamp(),
                    audienceCount: targetAudience.length
                });

                if (editingScheduledId) {
                    await deleteDoc(doc(db, 'scheduled_broadcasts', editingScheduledId));
                }

                showToast(`Broadcast sent to ${targetAudience.length} users.`, 'success');
            } else {
                // Schedule Mode
                const data = {
                    ...notification,
                    status: 'pending',
                    target: broadcastTarget,
                    sentAt: serverTimestamp(),
                    isModal: false,
                    audienceCount: targetAudience.length
                };

                if (editingScheduledId) {
                    await updateDoc(doc(db, 'scheduled_broadcasts', editingScheduledId), data);
                    showToast('Scheduled broadcast updated.', 'success');
                } else {
                    await addDoc(collection(db, 'scheduled_broadcasts'), data);
                    showToast('Broadcast scheduled successfully.', 'success');
                }
            }

            setBroadcastMsg('');
            setPulseScheduledDate('');
            setEditingScheduledId(null);
        } catch (e) {
            console.error(e);
            showToast('Broadcast failed.', 'error');
        } finally {
            setBroadcasting(false);
            setShowBroadcastConfirm(false);
        }
    };

    const handleEditScheduled = (h) => {
        setBroadcastMsg(h.message || '');
        setBroadcastType(h.type || 'update');
        setBroadcastTheme(h.theme || 'indigo');
        setBroadcastIcon(h.icon || 'Bell');
        setBroadcastPriority(h.priority || 'standard');
        setBroadcastImage(h.image || '');
        setBroadcastLink(h.link || '');
        setBroadcastTarget(h.target || 'all');
        if (h.scheduledTime) {
            setPulseScheduledDate(new Date(h.scheduledTime).toISOString().slice(0, 16));
        }
        setEditingScheduledId(h.id);
        pulseComposerRef.current?.scrollIntoView({ behavior: 'smooth' });
    };

    const handleDeleteBroadcast = async (broadcastId) => {
        setLogToDelete(broadcastId);
    };

    const confirmDeleteLog = async () => {
        if (!logToDelete) return;
        const id = logToDelete;
        setLogToDelete(null);
        try {
            await deleteDoc(doc(db, 'broadcasts', id));
            showToast('Transmission record deleted.', 'success');
        } catch { showToast('Action failed.', 'error'); }
    };

    const handleDirectMessage = async () => {
        if (!targetedUser || !directMsg.trim()) return;
        setShowDMConfirm(false);
        try {
            await setDoc(doc(db, 'users', targetedUser.id), {
                notifications: arrayUnion({
                    id: 'dm_' + Date.now() + Math.random().toString(36).substr(2, 5),
                    type: 'message',
                    title: 'Administrative Msg',
                    message: `Internal Bulletin: ${directMsg}`,
                    time: new Date().toISOString(),
                    read: false
                })
            }, { merge: true });
            showToast('Message sent to ' + (targetedUser.name || targetedUser.email), 'success');
            setTargetedUser(null);
            setDirectMsg('');
        } catch { showToast('Failed to send message.', 'error'); }
    };

    const handleToggleBan = async (user) => {
        if (!user) return;
        setUserToBan(null);
        const isBanned = user.reports >= 5;
        try {
            const nextReports = isBanned ? 0 : 5;
            await updateDoc(doc(db, 'users', user.id), {
                reports: nextReports
            });
            await setDoc(doc(db, 'publicProfiles', user.id), {
                suspended: !isBanned
            }, { merge: true }).catch(() => {});
            showToast(isBanned ? 'User unbanned.' : 'User banned.', isBanned ? 'success' : 'error');
            setUsers(p => p.map(u => u.id === user.id ? { ...u, reports: nextReports } : u));
        } catch { }
    };

    const handleOpenEditUser = (user) => {
        setUserToEdit(user);
        setEditUserForm({
            credits: user.credits || 0,
            verified: !!user.verified,
            adminNote: user.adminNote || ''
        });
    };

    const handleSaveUserDetails = async (updatedData) => {
        if (!userToEdit) return;
        try {
            await setDoc(doc(db, 'users', userToEdit.id), updatedData, { merge: true });
            if (updatedData.verified !== undefined || updatedData.name !== undefined || updatedData.displayName !== undefined) {
                const publicMirror = {};
                if (updatedData.name !== undefined) publicMirror.name = updatedData.name;
                if (updatedData.displayName !== undefined) publicMirror.displayName = updatedData.displayName;
                if (updatedData.verified !== undefined) publicMirror.verified = Boolean(updatedData.verified);
                await setDoc(doc(db, 'publicProfiles', userToEdit.id), publicMirror, { merge: true }).catch(() => {});
            }
            setUsers(p => p.map(u => u.id === userToEdit.id ? { ...u, ...updatedData } : u));
            setUserToEdit(null);
            showToast('User profile updated successfully!', 'success');
        } catch (e) {
            showToast('Failed to update user.', 'error');
        }
    };

    const handleGiftCredits = async (user) => {
        if (!user) return;
        setUserToGift(null);
        try {
            await setDoc(doc(db, 'users', user.id), {
                credits: increment(10),
                notifications: arrayUnion({
                    id: Date.now().toString() + Math.random(),
                    type: 'credit',
                    title: 'Deposit Confirmed',
                    message: `Loyalty Reward: The administration has deposited +10 credits into your ledger.`,
                    time: new Date().toISOString(),
                    read: false
                })
            }, { merge: true });
            showToast('+10 Credits gifted!', 'success');
        } catch { }
    };

    const handleToggleQueryStatus = async (query) => {
        if (!query) return;
        const newStatus = query.status === 'pending' ? 'resolved' : 'pending';
        try {
            await updateDoc(doc(db, 'queries', query.id), { status: newStatus });
            showToast(`Query marked as ${newStatus}.`);
        } catch { showToast('Action failed.', 'error'); }
    };

    const handleUpdateQueryNote = async (queryId, note) => {
        try {
            await updateDoc(doc(db, 'queries', queryId), { adminNote: note });
            showToast('Query note updated.');
        } catch { showToast('Save failed.', 'error'); }
    };

    const handleDismissReport = async (reportId) => {
        try {
            const report = reports.find(r => r.id === reportId);
            if (report) {
                // Notify Reporter
                await setDoc(doc(db, 'users', report.reporterId), {
                    notifications: arrayUnion({
                        id: 'dr_' + Date.now() + Math.random().toString(36).substr(2, 4),
                        type: 'update',
                        message: `🛡️ REPORT STATUS: Your report for "${report.noteTitle}" was reviewed and dismissed by the admin.`,
                        time: new Date().toISOString(),
                        read: false
                    })
                }, { merge: true });

                // Notify Uploader (Inform them they were cleared; no strike was added before admin review)
                await setDoc(doc(db, 'users', report.uploaderId), {
                    notifications: arrayUnion({
                        id: 'du_' + Date.now() + Math.random().toString(36).substr(2, 4),
                        type: 'update',
                        message: `🛡️ GOOD NEWS: A community report against your note "${report.noteTitle}" was reviewed and dismissed. Your content is in good standing.`,
                        time: new Date().toISOString(),
                        read: false
                    })
                }, { merge: true });
            }
            await deleteDoc(doc(db, 'reports', reportId));
            showToast('Report dismissed.');
        } catch (e) {
            console.error(e);
            showToast('Action failed.', 'error');
        }
    };

    const handleDeleteReportedNote = async (noteId, reportId) => {
        if (!window.confirm('Are you sure? This will delete the note and ALL its reports.')) return;
        try {
            const report = reports.find(r => r.id === reportId);
            if (report) {
                // Notify Reporter
                await setDoc(doc(db, 'users', report.reporterId), {
                    notifications: arrayUnion({
                        id: 'rn_rep_' + Date.now() + Math.random().toString(36).substr(2, 4),
                        type: 'update',
                        message: `✅ ACTION TAKEN: Your report for "${report.noteTitle}" was successful. The content has been removed.`,
                        time: new Date().toISOString(),
                        read: false
                    })
                }, { merge: true });

                // Notify Uploader
                await setDoc(doc(db, 'users', report.uploaderId), {
                    notifications: arrayUnion({
                        id: 'warn_up_' + Date.now() + Math.random().toString(36).substr(2, 4),
                        type: 'alert',
                        message: `⚠️ REMOVAL NOTICE: Your note "${report.noteTitle}" was deleted by an admin due to community reports and policy violations.`,
                        time: new Date().toISOString(),
                        read: false
                    })
                }, { merge: true });

                // 3. Issue +1 compliance strike to the uploader for confirmed violation
                await updateDoc(doc(db, 'users', report.uploaderId), {
                    reports: increment(1)
                });
                const targetUploader = users.find(u => u.id === report.uploaderId);
                if (targetUploader && Number(targetUploader.reports || 0) + 1 >= 5) {
                    await setDoc(doc(db, 'publicProfiles', report.uploaderId), { suspended: true }, { merge: true }).catch(() => {});
                }
            }

            await deleteNoteWithReconciliation(noteId, null, { defaultCreditReward: siteConfig?.creditsPerUpload || 5, isAdminAction: true });
            const reportsToDelete = reports.filter(r => r.noteId === noteId);
            for (const r of reportsToDelete) {
                await deleteDoc(doc(db, 'reports', r.id));
            }
            showToast('Note and associated reports deleted. Credits reconciled.', 'error');
        } catch (e) {
            console.error(e);
            showToast('Delete failed.', 'error');
        }
    };

    const handleResolveAppeal = async (appeal, approved) => {
        setAppealToResolve(null);
        try {
            if (approved) {
                // 1. Unban the user by reducing strikes by 1, capped at 4 so >=6-strike accounts still reinstate
                const userRef = doc(db, 'users', appeal.userId);
                await runTransaction(db, async (transaction) => {
                    const userSnap = await transaction.get(userRef);
                    if (!userSnap.exists()) {
                        throw new Error('User record not found.');
                    }
                    const userData = userSnap.data() || {};
                    const liveReports = Number(userData.reports || 0);
                    const nextReports = Math.min(4, Math.max(0, liveReports - 1));
                    const existingNotifications = Array.isArray(userData.notifications) ? userData.notifications : [];
                    transaction.update(userRef, {
                        reports: nextReports,
                        notifications: [
                            ...existingNotifications,
                            {
                                id: 'appeal_ok_' + Date.now(),
                                type: 'success',
                                title: 'Account Recovered',
                                message: '🛡️ Your appeal was reviewed and approved! Your account has been reinstated. Please follow community guidelines strictly.',
                                time: new Date().toISOString(),
                                read: false
                            }
                        ]
                    });
                });
                await setDoc(doc(db, 'publicProfiles', appeal.userId), { suspended: false }, { merge: true }).catch(() => {});
                showToast('User account reinstated (Strikes <= 4)', 'success');
            } else {
                // 2. Just notify them of rejection
                await updateDoc(doc(db, 'users', appeal.userId), {
                    notifications: arrayUnion({
                        id: 'appeal_no_' + Date.now(),
                        type: 'alert',
                        title: 'Appeal Rejected',
                        message: '⚠️ Your recovery request was reviewed and declined. The suspension remains in effect due to persistent policy violations.',
                        time: new Date().toISOString(),
                        read: false
                    })
                });
                showToast('Appeal rejected.');
            }

            // 3. Update appeal status
            await updateDoc(doc(db, 'appeals', appeal.id), {
                status: approved ? 'approved' : 'rejected',
                resolvedAt: serverTimestamp()
            });
        } catch (e) {
            console.error(e);
            showToast('Action failed.', 'error');
        }
    };

    const handleConfirmVerify = async () => {
        if (!noteToVerify) return;
        const note = noteToVerify;
        setNoteToVerify(null);
        try {
            await updateDoc(doc(db, 'notes', note.id), { verified: !note.verified });
            showToast(`Note "${note.title}" ${note.verified ? 'unverified' : 'verified'}.`);
        } catch { showToast('Action failed.', 'error'); }
    };

    const handleConfirmToggleSetting = () => {
        setSiteConfig(prev => ({ ...prev, [pendingToggleSetting.key]: pendingToggleSetting.value }));
        setPendingToggleSetting(null);
    };

    const handleConfirmReset = () => {
        if (!pendingReset) return;

        if (pendingReset === 'seo') {
            setSiteConfig(p => ({
                ...p,
                siteName: 'Noteground',
                brandingTagline: 'FIND, UPLOAD & EDIT STUDY PDFS.',
                heroTitle: 'Find & Share Academic Notes.',
                heroSubtitle: 'Search student-shared PDFs for lectures and exams, upload your notes to earn credits, or use client-side PDF tools.',
                metaDescription: 'Share and download academic notes for free.'
            }));
        } else if (pendingReset === 'design') {
            setSiteConfig(p => ({
                ...p,
                primaryColor: '#2d3436',
                accentColor: '#6366f1',
                bgColor: '#ebf0f3',
                borderRadius: '0',
                fontFamily: "'Outfit', sans-serif"
            }));
        } else if (pendingReset === 'subjects') {
            setSiteConfig(p => ({
                ...p,
                subjects: ['Mathematics', 'Physics', 'Chemistry', 'Biology', 'Computer Science', 'History', 'Geography']
            }));
        } else if (pendingReset === 'economics') {
            setSiteConfig(p => ({
                ...p,
                creditsPerUpload: 5,
                downloadCost: 1,
                maxUploadMB: 5
            }));
        }

        setResetConfirm(null);
        setToast({ msg: 'Restored section defaults', type: 'success' });
    };

    const handleConfirmRemoveSubject = () => {
        if (subjectToRemove === null) return;
        setSiteConfig(p => ({ ...p, subjects: p.subjects.filter((_, idx) => idx !== subjectToRemove) }));
        setSubjectToRemove(null);
    };

    const handleConfirmDelete = async () => {
        if (!noteToDelete) return;
        const id = noteToDelete.id;
        const title = noteToDelete.title;
        setNoteToDelete(null);
        setDeleting(id);
        try {
            await deleteNoteWithReconciliation(id, noteToDelete, { defaultCreditReward: siteConfig?.creditsPerUpload || 5, isAdminAction: true });
            showToast(`"${title}" deleted. Credits reconciled.`);
        } catch { showToast('Delete failed.', 'error'); }
        setDeleting(null);
    };

    const handleConfirmWipe = async () => {
        setShowWipeModal(false);
        const count = notes.length;
        for (const n of notes) await deleteNoteWithReconciliation(n.id, n, { defaultCreditReward: siteConfig?.creditsPerUpload || 5, isAdminAction: true });
        showToast(`All ${count} notes deleted and credits reconciled.`, 'error');
    };

    const saveSiteConfig = async (isImmediate = false) => {
        setSaving(true);
        try {
            const finalConfig = { ...siteConfig };
            if (isImmediate && finalConfig.broadcast) {
                finalConfig.broadcast.scheduledTime = null;
            }

            await setDoc(doc(db, 'config', 'site'), finalConfig);

            // Apply live CSS vars
            if (siteConfig.primaryColor) document.documentElement.style.setProperty('--primary', siteConfig.primaryColor);
            if (siteConfig.accentColor) document.documentElement.style.setProperty('--primary-accent', siteConfig.accentColor);
            if (siteConfig.bgColor) {
                document.documentElement.style.setProperty('--bg-main', siteConfig.bgColor);
                document.documentElement.style.setProperty('--surface', siteConfig.bgColor);
            }
            if (siteConfig.borderRadius) document.documentElement.style.setProperty('--radius-card', `${siteConfig.borderRadius}px`);
            if (siteConfig.fontFamily) document.documentElement.style.setProperty('--font-main', siteConfig.fontFamily);
            
            showToast('Settings saved & applied live!');
        } catch (e) { 
            console.error("Save failed:", e);
            showToast(`Save failed: ${e.message}`, 'error'); 
        }
        setSaving(false);
    };

    const handleClearGlobalModal = async () => {
        if (!window.confirm("Are you sure you want to completely remove and disable the active global modal pop-up?")) return;
        setSaving(true);
        try {
            const clearedBroadcast = {
                active: false,
                title: '',
                message: '',
                buttonText: 'Got it',
                buttonLink: '',
                scheduledTime: null,
                expiresAt: null,
                id: Date.now().toString()
            };
            const finalConfig = { ...siteConfig, broadcast: clearedBroadcast };
            await setDoc(doc(db, 'config', 'site'), finalConfig);
            setSiteConfig(finalConfig);
            showToast('Global modal pop-up removed and disabled successfully.', 'success');
        } catch (err) {
            console.error("Remove broadcast failed:", err);
            showToast('Failed to remove pop-up.', 'error');
        }
        setSaving(false);
    };

    const handlePushLive = async () => {
        if (!siteConfig.broadcast?.title?.trim() || !siteConfig.broadcast?.message?.trim()) {
            showToast("Please enter a Modal Title and Message first.", "error");
            return;
        }
        if (!window.confirm("Are you sure you want to push this pop-up live immediately to all users?")) return;
        setSaving(true);
        try {
            const updatedBroadcast = {
                ...siteConfig.broadcast,
                active: true,
                scheduledTime: null,
                id: Date.now().toString()
            };
            const finalConfig = { ...siteConfig, broadcast: updatedBroadcast };
            await setDoc(doc(db, 'config', 'site'), finalConfig);
            setSiteConfig(finalConfig);

            await addDoc(collection(db, 'broadcasts'), {
                message: `[LIVE MODAL] ${updatedBroadcast.title}`,
                content: updatedBroadcast.message,
                type: 'update',
                theme: 'emerald',
                icon: 'Sparkles',
                priority: 'critical',
                target: 'all',
                sentAt: serverTimestamp(),
                audienceCount: users.length,
                isModal: true,
                scheduledTime: null
            });

            showToast('Modal pushed live immediately!', 'success');
        } catch (err) {
            console.error("Failed to push live:", err);
            showToast('Push failed.', 'error');
        }
        setSaving(false);
    };

    const handleScheduleLaunch = async () => {
        if (!siteConfig.broadcast?.title?.trim() || !siteConfig.broadcast?.message?.trim()) {
            showToast("Please enter a Modal Title and Message first.", "error");
            return;
        }
        if (!siteConfig.broadcast?.scheduledTime) {
            showToast("Please select a Pre-Schedule Launch date and time first.", "error");
            return;
        }
        if (siteConfig.broadcast.scheduledTime <= Date.now()) {
            showToast("Schedule time must be in the future.", "error");
            return;
        }
        if (!window.confirm(`Are you sure you want to schedule this pop-up to launch at ${new Date(siteConfig.broadcast.scheduledTime).toLocaleString()}?`)) return;
        setSaving(true);
        try {
            const updatedBroadcast = {
                ...siteConfig.broadcast,
                active: true,
                id: Date.now().toString()
            };
            const finalConfig = { ...siteConfig, broadcast: updatedBroadcast };
            await setDoc(doc(db, 'config', 'site'), finalConfig);
            setSiteConfig(finalConfig);

            await addDoc(collection(db, 'broadcasts'), {
                message: `[SCHEDULED MODAL] ${updatedBroadcast.title}`,
                content: updatedBroadcast.message,
                type: 'update',
                theme: 'emerald',
                icon: 'Sparkles',
                priority: 'critical',
                target: 'all',
                sentAt: serverTimestamp(),
                audienceCount: users.length,
                isModal: true,
                scheduledTime: updatedBroadcast.scheduledTime
            });

            showToast('Modal scheduled successfully!', 'success');
        } catch (err) {
            console.error("Failed to schedule launch:", err);
            showToast('Scheduling failed.', 'error');
        }
        setSaving(false);
    };

    const totalDownloads = notes.reduce((a, n) => a + (n.downloadCount || 0), 0);
    const avgCredits = users.length ? (users.reduce((a, u) => a + (u.credits || 0), 0) / users.length).toFixed(1) : 0;
    const verifiedNotesCount = notes.filter(n => n.verified).length;
    const topNotes = [...notes].sort((a, b) => (b.downloadCount || 0) - (a.downloadCount || 0)).slice(0, 5);

    // Platform Health Helpers
    const verificationRate = notes.length ? Math.round((verifiedNotesCount / notes.length) * 100) : 0;
    const engagementRate = users.length ? Math.round((notes.length / users.length) * 10) / 10 : 0;
    const downloadVelocity = notes.length ? Math.round((totalDownloads / notes.length) * 10) / 10 : 0;
    const contributorDiversity = [...new Set(notes.map(n => n.uploadedBy))].length;
    const allSubjectsCount = [...new Set(notes.map(n => n.subject).filter(Boolean))].length;

    // Top Contributors Leaderboard
    const topContributors = users.map(u => ({
        ...u,
        count: notes.filter(n => n.uploadedBy === u.id || n.uploadedBy === u.uid).length
    })).sort((a, b) => b.count - a.count).slice(0, 5);

    const processedNotes = notes.filter(n => {
        const matchesSearch = (n.title || '').toLowerCase().includes(searchNotes.toLowerCase()) ||
            (n.subject || '').toLowerCase().includes(searchNotes.toLowerCase()) ||
            (n.userName || '').toLowerCase().includes(searchNotes.toLowerCase());
        const matchesSubject = notesFilterSubject === 'all' || n.subject === notesFilterSubject;
        const matchesVerified = notesFilterVerified === 'all' ||
            (notesFilterVerified === 'verified' ? n.verified : !n.verified);
        return matchesSearch && matchesSubject && matchesVerified;
    }).sort((a, b) => {
        if (notesSortBy === 'newest') return (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0);
        if (notesSortBy === 'oldest') return (a.createdAt?.toMillis?.() || 0) - (b.createdAt?.toMillis?.() || 0);
        if (notesSortBy === 'downloads') return (b.downloadCount || 0) - (a.downloadCount || 0);
        if (notesSortBy === 'title') return (a.title || '').localeCompare(b.title || '');
        return 0;
    });

    const getSubjectColor = (sub) => {
        const colors = {
            'Mathematics': '#6366f1', 'Physics': '#3b82f6', 'Chemistry': '#06b6d4',
            'Biology': '#10b981', 'Computer Science': '#8b5cf6', 'History': '#f59e0b',
            'Geography': '#ec4899', 'Economics': '#f97316'
        };
        return colors[sub] || 'var(--primary)';
    };

    const handleAddSubject = () => {
        if (!subjectInput.trim()) return;
        if (siteConfig.subjects?.includes(subjectInput.trim())) {
            showToast('Subject already exists.', 'error');
            return;
        }
        setSiteConfig(p => ({
            ...p,
            subjects: [...(p.subjects || []), subjectInput.trim()]
        }));
        setSubjectInput('');
    };

    const handleSaveTitle = async (note) => {
        if (!editingTitleValue.trim() || editingTitleValue === note.title) {
            setEditingNoteTitle(null);
            return;
        }
        try {
            await updateDoc(doc(db, 'notes', note.id), { title: editingTitleValue.trim() });
            showToast('Title updated!');
        } catch { showToast('Update failed.', 'error'); }
        setEditingNoteTitle(null);
    };

    const toggleSelect = (id) => {
        setSelectedNotes(prev => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const toggleSelectAll = () => {
        if (selectedNotes.size === processedNotes.length) setSelectedNotes(new Set());
        else setSelectedNotes(new Set(processedNotes.map(n => n.id)));
    };

    const handleBulkDelete = async () => {
        const count = selectedNotes.size;
        if (!window.confirm(`Delete ${count} selected notes?`)) return;
        try {
            for (const id of selectedNotes) {
                const n = notes.find(item => item.id === id);
                await deleteNoteWithReconciliation(id, n, { defaultCreditReward: siteConfig?.creditsPerUpload || 5, isAdminAction: true });
            }
            showToast(`${count} notes deleted and credits reconciled.`);
            setSelectedNotes(new Set());
        } catch { showToast('Bulk delete failed.', 'error'); }
    };

    const handleBulkVerify = async () => {
        const count = selectedNotes.size;
        if (!count) return;
        try {
            const batch = writeBatch(db);
            selectedNotes.forEach(id => {
                batch.update(doc(db, 'notes', id), { verified: true });
            });
            await batch.commit();
            showToast(`${count} notes verified successfully!`);
            setSelectedNotes(new Set());
        } catch { showToast('Bulk verify failed.', 'error'); }
    };

    if (loading) return null;
    if (!isAdminUser(currentUser)) return null;

    const sections = [
        {
            title: 'Overview',
            items: [
                { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
                { id: 'notes', label: 'Notes', icon: FileText }
            ]
        },
        {
            title: 'Management',
            items: [
                { id: 'users', label: 'Users', icon: Users },
                { id: 'reports', label: 'Reports', icon: Flag },
                { id: 'appeals', label: 'Appeals', icon: ShieldCheck },
                { id: 'queries', label: 'Queries', icon: Inbox }
            ]
        },
        {
            title: 'System',
            items: [
                { id: 'searches', label: 'Searches', icon: Search },
                { id: 'broadcast', label: 'Broadcast', icon: Send },
                { id: 'customize', label: 'Customize', icon: Palette },
                { id: 'settings', label: 'Settings', icon: Settings2 }
            ]
        }
    ];

    const navContainerVariants = {
        hidden: { opacity: 0 },
        show: {
            opacity: 1,
            transition: {
                staggerChildren: 0.04,
                delayChildren: 0.05
            }
        }
    };

    const navItemVariants = {
        hidden: { opacity: 0, x: -16 },
        show: { 
            opacity: 1, 
            x: 0, 
            transition: { 
                type: 'spring', 
                stiffness: 260, 
                damping: 20 
            } 
        }
    };

    const renderNavItems = () => {
        return sections.map((sec, secIdx) => {
            const showTitle = !isSidebarCollapsed || isMobile;
            return (
                <div key={sec.title} style={{ display: 'flex', flexDirection: 'column' }}>
                    {secIdx > 0 && isSidebarCollapsed && !isMobile && <div className="admin-sidebar-divider" />}
                    {showTitle ? (
                        <div className="admin-sidebar-section-header">{sec.title}</div>
                    ) : null}
                    {sec.items.map(t => {
                        const Icon = t.icon;
                        const active = tab === t.id;
                        return (
                            <motion.button
                                variants={navItemVariants}
                                key={t.id}
                                onClick={() => {
                                    setTab(t.id);
                                    setIsMobileSidebarOpen(false);
                                }}
                                title={t.label}
                                className={`admin-sidebar-item ${active ? 'active' : ''}`}
                                style={{
                                    zIndex: 1,
                                    position: 'relative',
                                    overflow: 'hidden'
                                }}
                            >
                                {active && (
                                    <motion.div
                                        layoutId={isMobile ? "activeNavBackgroundMobile" : "activeNavBackgroundDesktop"}
                                        style={{
                                            position: 'absolute',
                                            left: 0,
                                            top: 0,
                                            right: 0,
                                            bottom: 0,
                                            background: 'var(--bg-main)',
                                            borderRadius: '12px',
                                            boxShadow: 'var(--shadow-inset)',
                                            zIndex: -1
                                        }}
                                        transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                                    />
                                )}
                                <div className="admin-sidebar-icon-wrapper" style={{
                                    color: active ? 'var(--primary)' : '#94a3b8',
                                    transition: 'color 0.2s ease'
                                }}>
                                    <Icon size={20} strokeWidth={active ? 2.5 : 2} />
                                </div>
                                {(!isSidebarCollapsed || isMobile) && (
                                    <span className="admin-sidebar-item-label">
                                        {t.label}
                                    </span>
                                )}
                                {t.id === 'reports' && reports.length > 0 && (
                                    <div style={{
                                        position: 'absolute',
                                        right: '1.25rem',
                                        padding: '2px 6px',
                                        background: '#dc2626',
                                        color: '#fff',
                                        fontSize: '0.6rem',
                                        fontWeight: '650',
                                        borderRadius: '50px',
                                        boxShadow: '0 2px 4px rgba(220, 38, 38, 0.3)'
                                    }}>
                                        {reports.length}
                                    </div>
                                )}
                            </motion.button>
                        );
                    })}
                </div>
            );
        });
    };

    return (
        <div className="admin-layout">
            {/* ── Desktop Sidebar ── */}
            {!isMobile && (
                <aside className={`admin-sidebar ${isSidebarCollapsed ? 'collapsed' : ''}`}>
                    <div className="admin-sidebar-header">
                        <button
                            onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
                            className="admin-sidebar-logo-toggle"
                            title={isSidebarCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
                            style={{
                                border: 'none',
                                background: 'transparent',
                                cursor: 'pointer',
                                color: 'var(--text-main)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                width: '38px',
                                height: '38px',
                                borderRadius: '50%',
                                transition: 'all 0.2s ease',
                                flexShrink: 0,
                                padding: 0
                            }}
                        >
                            <Menu size={20} />
                        </button>
                        {!isSidebarCollapsed && (
                            <div className="admin-sidebar-branding">
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                                    <h2 style={{ fontSize: '0.95rem', fontWeight: 650, color: 'var(--primary)', margin: 0 }}>Console</h2>
                                    <span style={{
                                        width: '6px', height: '6px', borderRadius: '50%', background: '#22c55e',
                                        display: 'inline-block', boxShadow: '0 0 6px rgba(34, 197, 94, 0.4)',
                                        animation: 'pulse-glow 2s infinite'
                                    }} />
                                </div>
                                <p style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: 500, margin: '2px 0 0 0' }}>{currentUser.email}</p>
                            </div>
                        )}
                    </div>
                    
                    <motion.nav 
                        className="admin-sidebar-nav"
                        variants={navContainerVariants}
                        initial="hidden"
                        animate="show"
                    >
                        {renderNavItems()}
                    </motion.nav>

                    <div className="admin-sidebar-footer">
                        <button onClick={() => navigate('/')} className="admin-sidebar-logout-btn">
                            <div className="admin-sidebar-icon-wrapper">
                                <LogOut size={16} />
                            </div>
                            {!isSidebarCollapsed && <span className="admin-sidebar-item-label">Exit Panel</span>}
                        </button>
                    </div>
                </aside>
            )}

            {/* ── Mobile Sidebar Drawer ── */}
            <AnimatePresence>
                {isMobile && isMobileSidebarOpen && (
                    <motion.div
                        key="admin-sidebar-backdrop"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={() => setIsMobileSidebarOpen(false)}
                        className="admin-sidebar-backdrop"
                        style={{ pointerEvents: 'auto', zIndex: 100002 }}
                    />
                )}
                {isMobile && isMobileSidebarOpen && (
                    <motion.div
                        key="admin-sidebar-drawer-container"
                        initial={{ opacity: 1 }}
                        exit={{ opacity: 1 }}
                        style={{
                            position: 'fixed',
                            top: 0,
                            left: 0,
                            height: '100dvh',
                            width: '340px',
                            overflow: 'hidden',
                            pointerEvents: 'none',
                            zIndex: 100003
                        }}
                    >
                        <motion.aside
                            key="admin-sidebar-drawer"
                            initial={{ x: '-100%' }}
                            animate={{ x: 0 }}
                            exit={{ x: '-100%' }}
                            transition={{ type: 'spring', damping: 25, stiffness: 220 }}
                            className="admin-sidebar-drawer"
                            style={{ 
                                pointerEvents: 'auto', 
                                zIndex: 100003,
                                position: 'absolute',
                                top: 0,
                                left: 0,
                                height: '100%',
                                width: '280px'
                            }}
                        >
                            <div className="admin-sidebar-drawer-header">
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                    <div style={{
                                        color: 'var(--text-main)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        width: '38px',
                                        height: '38px',
                                        flexShrink: 0
                                    }}>
                                        <Menu size={20} />
                                    </div>
                                    <div className="admin-sidebar-branding">
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                                            <h2 style={{ fontSize: '0.95rem', fontWeight: 650, color: 'var(--primary)', margin: 0 }}>Console</h2>
                                            <span style={{
                                                width: '6px', height: '6px', borderRadius: '50%', background: '#22c55e',
                                                display: 'inline-block', boxShadow: '0 0 6px rgba(34, 197, 94, 0.4)',
                                                animation: 'pulse-glow 2s infinite'
                                            }} />
                                        </div>
                                        <p style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: 500, margin: '2px 0 0 0' }}>{currentUser.email}</p>
                                    </div>
                                </div>
                                <button
                                    onClick={() => setIsMobileSidebarOpen(false)}
                                    style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--text-muted)' }}
                                >
                                    <X size={20} />
                                </button>
                            </div>

                            <motion.nav 
                                className="admin-sidebar-nav"
                                variants={navContainerVariants}
                                initial="hidden"
                                animate="show"
                                style={{ flex: isMobile ? 'initial' : '1' }}
                            >
                                {renderNavItems()}
                            </motion.nav>

                            <div className="admin-sidebar-footer">
                                <button onClick={() => navigate('/')} className="admin-sidebar-logout-btn">
                                    <div className="admin-sidebar-icon-wrapper">
                                        <LogOut size={16} />
                                    </div>
                                    <span className="admin-sidebar-item-label">Exit Panel</span>
                                </button>
                            </div>
                        </motion.aside>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* ── Content Area Wrapper ── */}
            <div className={`admin-content-area ${isSidebarCollapsed ? 'collapsed' : ''}`}>
                <header className="admin-top-header" style={{
                    left: isMobile ? 0 : (isSidebarCollapsed ? '80px' : '240px'),
                    transition: 'left 0.3s cubic-bezier(0.4, 0, 0.2, 1)'
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', width: '100%' }}>
                        <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Console</span>
                            <ChevronRight size={14} color="var(--text-muted)" />
                            <motion.span
                                key={tab}
                                initial={{ opacity: 0, y: -4 }}
                                animate={{ opacity: 1, y: 0 }}
                                style={{ fontSize: '1rem', fontWeight: '650', color: 'var(--primary)', textTransform: 'capitalize' }}
                            >
                                {tab}
                            </motion.span>
                        </div>
                        {isMobile ? (
                            <button
                                onClick={() => setIsMobileSidebarOpen(true)}
                                style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0.5rem' }}
                            >
                                <Menu size={24} />
                            </button>
                        ) : (
                            <button onClick={() => navigate('/')} className="soft-card"
                                style={{
                                    padding: '0.5rem 1rem', display: 'flex', alignItems: 'center', gap: '0.5rem',
                                    fontSize: '0.75rem', fontWeight: '600', background: 'var(--bg-main)',
                                    color: 'var(--text-muted)', cursor: 'pointer', transition: 'all 0.2s', border: 'none',
                                    borderRadius: '12px',
                                    boxShadow: 'var(--shadow-paper)'
                                }}>
                                <LogOut size={14} /> <span className="admin-hide-mobile">Exit Panel</span>
                            </button>
                        )}
                    </div>
                </header>

                <div style={{ height: '60px' }} />

                <div className="admin-main-viewport" style={{
                    maxWidth: '1200px',
                    margin: '0 auto',
                    padding: '2rem 1.5rem 8rem',
                    width: '100%',
                    boxSizing: 'border-box'
                }}>

                {/* ══════════════ DASHBOARD TAB ══════════════ */}
                {tab === 'dashboard' && (
                    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="admin-dashboard-page">
                        {/* ── KPI Stats Ribbon (Full Width) ── */}
                        <div className="admin-stats-grid">
                            <StatCard icon={FileText} label="Total Notes" value={notes.length} color="var(--primary)" />
                            <StatCard icon={Users} label="Registered Users" value={users.length} color="#6366f1" />
                            <StatCard icon={Download} label="Total Downloads" value={totalDownloads} color="#10b981" />
                            <StatCard icon={Flag} label="Active Reports" value={reports.length} color={reports.length > 0 ? "#dc2626" : "var(--primary)"} />
                            <StatCard icon={TrendingUp} label="Avg Downloads" value={downloadVelocity} color="#f59e0b" />
                            <StatCard icon={CheckCircle} label="Verified" value={verifiedNotesCount} color="#3b82f6" />
                        </div>

                        <div className="admin-dashboard-layout">
                            {/* COLUMN 1: System Health */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                                <div className="soft-card" style={{ padding: '1.25rem', borderRadius: '16px' }}>
                                    <SectionTitle><Activity size={16} /> Health Monitor</SectionTitle>
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1rem', marginTop: '1rem' }}>
                                        {[
                                            { label: 'Verification', val: verificationRate, unit: '%', color: '#10b981' },
                                            { label: 'Engagement', val: Math.min(100, Math.round(engagementRate * 20)), unit: '%', color: '#6366f1' },
                                            { label: 'Diversity', val: Math.min(100, Math.round(allSubjectsCount * 10)), unit: '%', color: '#f59e0b' },
                                            { label: 'Velocity', val: Math.min(100, Math.round(downloadVelocity * 10)), unit: '%', color: '#ec4899' }
                                        ].map((h, i) => (
                                            <div key={i}>
                                                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                                                    <span style={{ fontSize: '0.6rem', fontWeight: '600', color: 'var(--text-muted)' }}>{h.label.toUpperCase()}</span>
                                                    <span style={{ fontSize: '0.7rem', fontWeight: '650', color: h.color }}>{h.val}{h.unit}</span>
                                                </div>
                                                <div style={{ height: '5px', background: 'var(--bg-main)', borderRadius: '6px', overflow: 'hidden', boxShadow: 'var(--shadow-inset)' }}>
                                                    <motion.div initial={{ width: 0 }} animate={{ width: `${h.val}%` }} transition={{ duration: 1, delay: i * 0.1 }}
                                                        style={{ height: '100%', background: h.color, borderRadius: '6px' }} />
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                    <div className="health-monitor-metrics-row">
                                        <div style={{ background: 'var(--bg-main)', padding: '0.85rem', borderRadius: '12px', boxShadow: 'var(--shadow-inset)', textAlign: 'center' }}>
                                            <p style={{ fontSize: '1.1rem', fontWeight: '650', color: 'var(--success)' }}>✓ Operational</p>
                                            <p style={{ fontSize: '0.55rem', fontWeight: '600', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Status</p>
                                        </div>
                                        <div style={{ background: 'var(--bg-main)', padding: '0.85rem', borderRadius: '12px', boxShadow: 'var(--shadow-inset)', textAlign: 'center' }}>
                                            <p style={{ fontSize: '1.1rem', fontWeight: '650', color: '#6366f1' }}>{contributorDiversity}</p>
                                            <p style={{ fontSize: '0.55rem', fontWeight: '600', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Active Creators</p>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* COLUMN 2: Community Performance */}
                            <div className="soft-card" style={{ padding: '1.25rem', borderRadius: '16px' }}>
                                <SectionTitle><Trophy size={16} /> Top Contributors</SectionTitle>
                                <div style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                                    {topContributors.map((user, i) => (
                                        <div key={user.id} style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                                            <div style={{ position: 'relative', flexShrink: 0 }}>
                                                <div style={{
                                                    width: '34px', height: '34px', borderRadius: '50%',
                                                    background: 'var(--bg-main)',
                                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                    boxShadow: 'var(--shadow-dark), var(--shadow-light)',
                                                    overflow: 'hidden', border: i === 0 ? '2px solid #f59e0b' : '2px solid transparent'
                                                }}>
                                                    <img
                                                        src={user.photoURL || user.profilePic || user.profileImage || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(user.email || user.id)}`}
                                                        alt={`${user.name || 'User'}'s profile picture`}
                                                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                                        onError={(e) => { e.target.src = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(user.email || user.id)}`; }}
                                                        loading="lazy"
                                                    />
                                                </div>
                                                <div style={{
                                                    position: 'absolute', top: '-4px', right: '-4px',
                                                    width: '16px', height: '16px', borderRadius: '50%',
                                                    background: i === 0 ? '#f59e0b' : 'var(--bg-main)',
                                                    color: i === 0 ? '#fff' : 'var(--text-muted)',
                                                    fontSize: '0.6rem', fontWeight: '650',
                                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                    boxShadow: '0 2px 5px rgba(0,0,0,0.15)', zIndex: 1
                                                }}>
                                                    {i + 1}
                                                </div>
                                            </div>
                                            <div style={{ flex: 1, minWidth: 0 }}>
                                                <p style={{ fontWeight: '600', fontSize: '0.8rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{user.name || 'Anonymous'}</p>
                                                <p style={{ fontSize: '0.6rem', color: 'var(--text-muted)', fontWeight: '450', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{user.email}</p>
                                            </div>
                                            <span style={{ background: 'var(--bg-main)', boxShadow: 'var(--shadow-inset)', padding: '0.25rem 0.5rem', borderRadius: '8px', fontSize: '0.65rem', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '3px' }}>
                                                <Upload size={10} /> {user.count}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* COLUMN 3: Analytics & Trends */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                                {/* Subjects List */}
                                <div className="soft-card" style={{ padding: '1.25rem', borderRadius: '16px' }}>
                                    <SectionTitle><Layers size={16} /> Subject Trends</SectionTitle>
                                    <div style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                        {Object.entries(
                                            notes.reduce((acc, n) => { acc[n.subject] = (acc[n.subject] || 0) + 1; return acc; }, {})
                                        ).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([subj, count], idx) => {
                                            const pct = Math.round((count / notes.length) * 100);
                                            return (
                                                <div key={subj}>
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', fontWeight: '600', marginBottom: '4px' }}>
                                                        <span style={{ color: 'var(--text-main)' }}>{subj}</span>
                                                        <span style={{ color: 'var(--text-muted)' }}>{pct}%</span>
                                                    </div>
                                                    <div style={{ height: '5px', background: 'var(--bg-main)', borderRadius: '6px', overflow: 'hidden', boxShadow: 'var(--shadow-inset)' }}>
                                                        <motion.div initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 1, delay: idx * 0.1 }}
                                                            style={{ height: '100%', background: 'var(--primary)', borderRadius: '6px' }} />
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>

                                {/* Popular Notes List */}
                                <div className="soft-card" style={{ padding: '1.25rem', borderRadius: '16px' }}>
                                    <SectionTitle><BarChart3 size={16} /> Highly Popular</SectionTitle>
                                    <div style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                        {topNotes.slice(0, 3).map((n, i) => (
                                            <div key={n.id} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                                <div 
                                                    onClick={() => window.open(n.slug ? `/notes/${n.slug}` : `/note/${n.id}`, '_blank')}
                                                    style={{ 
                                                        width: '32px', height: '40px', borderRadius: '6px', overflow: 'hidden', 
                                                        flexShrink: 0, boxShadow: 'var(--shadow-inset)', background: '#fff',
                                                        cursor: 'pointer'
                                                    }}
                                                >
                                                    <img src={n.fileURL?.replace('.pdf', '.jpg').replace('/upload/', '/upload/w_100,h_120,c_fill,pg_1,q_auto/')}
                                                        alt={n.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} loading="lazy" />
                                                </div>
                                                <div style={{ minWidth: 0, flex: 1 }}>
                                                    <p style={{ fontWeight: '600', fontSize: '0.7rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{n.title}</p>
                                                    <p style={{ fontSize: '0.58rem', color: 'var(--text-muted)', fontWeight: '450' }}>{n.downloadCount || 0} hits</p>
                                                </div>
                                                <button onClick={() => window.open(`/note/${n.id}`, '_blank')}
                                                    style={{ width: '24px', height: '24px', borderRadius: '50%', background: 'var(--bg-main)', boxShadow: 'var(--shadow-dark), var(--shadow-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
                                                    <Eye size={12} />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </motion.div>
                )}


                {/* ══════════════ NOTES MANAGEMENT TAB ══════════════ */}
                {tab === 'notes' && (
                    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
                        className="admin-notes-page"
                        style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>

                        {/* ── High Density Stats Ribbon ── */}
                        <div className="admin-stats-grid" style={{ marginBottom: '0.5rem' }}>
                            <StatCard icon={FileText} label="Total Assets" value={notes.length} color="var(--primary)" />
                            <StatCard icon={ShieldCheck} label="Verified" value={verifiedNotesCount} color="#10b981" />
                            <StatCard icon={TrendingUp} label="Avg DLs/Note" value={downloadVelocity} color="#6366f1" />
                            <StatCard icon={Layers} label="Active Subjects" value={allSubjectsCount} color="#f59e0b" />
                        </div>
                        <div className="soft-card admin-toolbar-card">
                            <div className="admin-notes-toolbar">
                                {/* Search */}
                                <div className="admin-search-wrapper" style={{ position: 'relative' }}>
                                    <Search size={14} color="var(--text-muted)" style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                                    <input type="text" placeholder="Search notes by title, subject, author..."
                                        value={searchNotes} onChange={e => setSearchNotes(e.target.value)}
                                        className="soft-input" style={{ paddingLeft: '2.2rem', fontSize: '0.82rem', height: '38px', borderRadius: '12px' }} />
                                </div>

                                {/* Subject Filter */}
                                <div className="admin-select-wrapper">
                                    <AdminSelect
                                        value={notesFilterSubject}
                                        onChange={setNotesFilterSubject}
                                        options={[
                                            { id: 'all', label: 'All Subjects' },
                                            ...notes.reduce((acc, n) => {
                                                if (n.subject && !acc.find(a => a.id === n.subject)) acc.push({ id: n.subject, label: n.subject });
                                                return acc;
                                            }, [])
                                        ]}
                                        icon={Layers}
                                    />
                                </div>

                                {/* Verified Filter */}
                                <div className="admin-select-wrapper">
                                    <AdminSelect
                                        value={notesFilterVerified}
                                        onChange={setNotesFilterVerified}
                                        options={[
                                            { id: 'all', label: 'All Status' },
                                            { id: 'verified', label: 'Verified' },
                                            { id: 'unverified', label: 'Pending' }
                                        ]}
                                        icon={ShieldCheck}
                                    />
                                </div>

                                {/* Sort Dropdown */}
                                <div className="admin-select-wrapper">
                                    <AdminSelect
                                        value={notesSortBy}
                                        onChange={setNotesSortBy}
                                        options={[
                                            { id: 'newest', label: 'Newest First' },
                                            { id: 'oldest', label: 'Oldest First' },
                                            { id: 'downloads', label: 'Most Popular' },
                                            { id: 'title', label: 'Alphabetical' }
                                        ]}
                                        icon={TrendingUp}
                                    />
                                </div>

                                {/* Utility Buttons */}
                                <div className="admin-utility-container" style={{ display: 'flex', gap: '0.5rem', marginLeft: 'auto' }}>
                                    <button onClick={exportToCSV} title="Export CSV" className="soft-card" style={{ width: '38px', height: '38px', borderRadius: '50%', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--success)' }}><Download size={14} /></button>
                                    <div style={{ position: 'relative' }}>
                                        <button onClick={() => setShowColumnSettings(!showColumnSettings)} title="Columns" className="soft-card" style={{ width: '38px', height: '38px', borderRadius: '50%', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', background: showColumnSettings ? 'var(--bg-main)' : '' }}><Settings2 size={14} /></button>
                                        <AnimatePresence>
                                            {showColumnSettings && (
                                                <motion.div initial={{ opacity: 0, y: 10, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} style={{ position: 'absolute', top: '100%', right: 0, marginTop: '8px', width: '180px', background: 'var(--bg-main)', borderRadius: '16px', boxShadow: 'var(--shadow-dark), var(--shadow-light)', padding: '0.75rem', zIndex: 100 }}>
                                                    <span style={{ fontSize: '0.62rem', fontWeight: '650', textTransform: 'uppercase', color: 'var(--text-muted)', display: 'block', marginBottom: '0.4rem' }}>Columns</span>
                                                    {Object.keys(visibleColumns).map(col => (
                                                        <label key={col} style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', padding: '0.3rem 0', cursor: 'pointer', fontSize: '0.75rem', fontWeight: '550' }}>
                                                            <input type="checkbox" checked={visibleColumns[col]} onChange={() => setVisibleColumns(p => ({ ...p, [col]: !p[col] }))} style={{ width: '14px', height: '14px', accentColor: 'var(--primary)' }} />
                                                            {col.charAt(0).toUpperCase() + col.slice(1)}
                                                        </label>
                                                    ))}
                                                </motion.div>
                                            )}
                                        </AnimatePresence>
                                    </div>
                                    <div style={{ display: 'flex', gap: '0.25rem', background: 'var(--bg-main)', padding: '0.25rem', borderRadius: '12px', boxShadow: 'var(--shadow-inset)' }}>
                                        {[{ id: 'list', icon: Hash }, { id: 'grid', icon: LayoutDashboard }].map(m => (
                                            <button key={m.id} onClick={() => setNotesViewMode(m.id)} style={{ width: '32px', height: '32px', borderRadius: '50%', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', background: notesViewMode === m.id ? 'var(--bg-main)' : 'transparent', boxShadow: notesViewMode === m.id ? 'var(--shadow-dark), var(--shadow-light)' : 'none', color: notesViewMode === m.id ? 'var(--primary)' : 'var(--text-muted)' }}><m.icon size={14} /></button>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* ── Bulk Actions ── */}
                        <AnimatePresence>
                            {selectedNotes.size > 0 && (
                                <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="admin-bulk-actions">
                                    <span style={{ fontWeight: '650', fontSize: '0.8rem', color: '#6366f1', textTransform: 'uppercase' }}>{selectedNotes.size} Selected</span>
                                    <div style={{ display: 'flex', gap: '0.6rem', marginLeft: 'auto' }}>
                                        <button onClick={handleBulkVerify} className="btn-pill" style={{ padding: '0.4rem 0.85rem', fontSize: '0.7rem', background: 'rgba(16,185,129,0.1)', color: '#10b981', boxShadow: 'none', borderRadius: '10px', fontWeight: '600' }}>Verify Batch</button>
                                        <button onClick={handleBulkDelete} className="btn-pill" style={{ padding: '0.4rem 0.85rem', fontSize: '0.7rem', background: 'rgba(220,38,38,0.1)', color: '#dc2626', boxShadow: 'none', borderRadius: '10px', fontWeight: '600' }}>Delete Batch</button>
                                        <button onClick={() => setSelectedNotes(new Set())} style={{ padding: '0.4rem', color: 'var(--text-muted)' }}><X size={15} /></button>
                                    </div>
                                </motion.div>
                            )}
                        </AnimatePresence>

                        {/* ── Inventory List ── */}
                        {notesViewMode === 'list' ? (
                            <div style={{ padding: '0', overflowX: 'auto' }}>
                                <div className="admin-hide-mobile" style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', padding: '0.75rem 1.25rem', borderBottom: '1px solid rgba(0,0,0,0.05)', background: 'rgba(0,0,0,0.01)', borderRadius: '12px' }}>
                                    <input type="checkbox" checked={selectedNotes.size === processedNotes.length && processedNotes.length > 0} onChange={toggleSelectAll} style={{ width: '16px', height: '16px', cursor: 'pointer', accentColor: 'var(--primary)' }} />
                                    <span style={{ flex: 1, fontSize: '0.65rem', fontWeight: '650', textTransform: 'uppercase', color: 'var(--text-muted)' }}>Document Details</span>
                                    {visibleColumns.subject && <span style={{ width: '130px', fontSize: '0.65rem', fontWeight: '650', textTransform: 'uppercase', color: 'var(--text-muted)', textAlign: 'center' }}>Subject</span>}
                                    {visibleColumns.author && <span style={{ width: '100px', fontSize: '0.65rem', fontWeight: '650', textTransform: 'uppercase', color: 'var(--text-muted)', textAlign: 'center' }}>Author</span>}
                                    {visibleColumns.downloads && <span style={{ width: '60px', fontSize: '0.65rem', fontWeight: '650', textTransform: 'uppercase', color: 'var(--text-muted)', textAlign: 'center' }}>DLs</span>}
                                    {visibleColumns.status && <span style={{ width: '80px', fontSize: '0.65rem', fontWeight: '650', textTransform: 'uppercase', color: 'var(--text-muted)', textAlign: 'center' }}>Status</span>}
                                    <span style={{ width: '160px', fontSize: '0.65rem', fontWeight: '650', textTransform: 'uppercase', color: 'var(--text-muted)', textAlign: 'right' }}>Actions</span>
                                </div>
                                {processedNotes.map((note, i) => (
                                    <div key={note.id} className="admin-list-row" style={{ background: selectedNotes.has(note.id) ? 'rgba(99,102,241,0.04)' : 'transparent' }}>
                                        <div className="admin-note-info">
                                            <input type="checkbox" checked={selectedNotes.has(note.id)} onChange={() => toggleSelect(note.id)} style={{ width: '16px', height: '16px', cursor: 'pointer', accentColor: 'var(--primary)', flexShrink: 0 }} />
                                            <div 
                                                onClick={() => window.open(note.slug ? `/notes/${note.slug}` : `/note/${note.id}`, '_blank')}
                                                style={{
                                                    width: 'var(--admin-list-thumb-w, 42px)',
                                                    height: 'var(--admin-list-thumb-h, 52px)',
                                                    borderRadius: '10px',
                                                    overflow: 'hidden',
                                                    flexShrink: 0,
                                                    boxShadow: 'var(--shadow-inset)',
                                                    background: 'var(--bg-main)',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    padding: '4px',
                                                    cursor: 'pointer'
                                                }}>
                                                <img src={note.fileURL?.replace('.pdf', '.jpg').replace('/upload/', '/upload/w_120,h_160,c_fit,pg_1,q_auto/')}
                                                    loading="lazy"
                                                    alt={note.title} style={{
                                                        height: '100%',
                                                        width: 'auto',
                                                        objectFit: 'contain',
                                                        borderRadius: '8px',
                                                        boxShadow: '0 2px 6px rgba(0,0,0,0.15)',
                                                        background: '#fff',
                                                        border: '0.5px solid rgba(0,0,0,0.05)'
                                                    }} onError={e => e.target.style.display = 'none'} />
                                            </div>
                                            <div style={{ minWidth: 0, flex: 1 }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                                    {editingNoteTitle === note.id ? (
                                                        <input autoFocus value={editingTitleValue} onChange={e => setEditingTitleValue(e.target.value)} onBlur={() => handleSaveTitle(note)} onKeyDown={e => e.key === 'Enter' && handleSaveTitle(note)} className="soft-input" style={{ height: '32px', fontSize: '0.82rem', padding: '0 0.75rem', borderRadius: '8px' }} />
                                                    ) : (
                                                        <p onDoubleClick={() => { setEditingNoteTitle(note.id); setEditingTitleValue(note.title); }} style={{ fontWeight: '650', fontSize: '0.88rem', color: 'var(--primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{note.title}</p>
                                                    )}
                                                    {note.featured && <Trophy size={11} color="#f59e0b" fill="#f59e0b" />}
                                                </div>
                                                <div className="admin-mobile-meta">
                                                    <span style={{ color: getSubjectColor(note.subject), fontWeight: '600' }}>{note.subject}</span>
                                                    <span>By {note.userName || 'Unknown'}</span>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginTop: '1px' }}>
                                                        <span style={{ color: 'var(--primary)', fontWeight: '600' }}>{note.downloadCount || 0} Downloads</span>
                                                        <span style={{ width: '3px', height: '3px', borderRadius: '50%', background: 'var(--text-muted)' }} />
                                                        <span style={{
                                                            fontSize: '0.62rem',
                                                            fontWeight: '650',
                                                            color: note.verified ? '#10b981' : '#f59e0b',
                                                            background: note.verified ? '#f0f4f8' : '#fff9f0',
                                                            padding: '0.25rem 0.4rem',
                                                            borderRadius: '8px',
                                                            boxShadow: 'var(--shadow-light)',
                                                            border: '1px solid rgba(255,255,255,0.5)',
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                            minWidth: '24px',
                                                            height: '24px'
                                                        }} title={note.verified ? 'Verified' : 'Pending'}>
                                                            {note.verified ? <VerifiedBadge size={11} /> : <Activity size={11} strokeWidth={3} />}
                                                        </span>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                        {visibleColumns.subject && <div className="admin-hide-mobile" style={{ width: '130px', textAlign: 'center' }}><span style={{ fontSize: '0.65rem', fontWeight: '650', padding: '0.2rem 0.6rem', borderRadius: '8px', background: getSubjectColor(note.subject) + '15', color: getSubjectColor(note.subject) }}>{note.subject}</span></div>}
                                        {visibleColumns.author && <div className="admin-hide-mobile" style={{ width: '100px', textAlign: 'center', fontSize: '0.75rem', fontWeight: '500', color: 'var(--text-muted)' }}>{note.userName || 'Unknown'}</div>}
                                        {visibleColumns.downloads && <div className="admin-hide-mobile" style={{ width: '60px', textAlign: 'center', fontSize: '0.8rem', fontWeight: '650', color: 'var(--primary)' }}>{note.downloadCount || 0}</div>}
                                        {visibleColumns.status && (
                                            <div className="admin-hide-mobile" style={{ width: '80px', display: 'flex', justifyContent: 'center' }}>
                                                {note.verified ? <div style={{ background: '#10b98115', color: '#10b981', padding: '0.25rem 0.6rem', borderRadius: '8px', fontSize: '0.62rem', fontWeight: '650', display: 'flex', alignItems: 'center', gap: '0.3rem' }}><VerifiedBadge size={10} /> VERIFIED</div> : <div style={{ background: '#f59e0b15', color: '#f59e0b', padding: '0.25rem 0.6rem', borderRadius: '8px', fontSize: '0.62rem', fontWeight: '650', display: 'flex', alignItems: 'center', gap: '0.3rem' }}><Activity size={10} /> PENDING</div>}
                                            </div>
                                        )}
                                        <div className="admin-action-group" style={{ width: '160px', display: 'flex', justifyContent: 'flex-end', gap: '0.4rem' }}>
                                            <button onClick={() => setNoteToVerify(note)} title={note.verified ? "Unverify" : "Verify"} className="soft-card" style={{ width: '32px', height: '32px', borderRadius: '50%', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: note.verified ? '#10b981' : 'var(--text-muted)', background: 'var(--bg-main)' }}><ShieldCheck size={14} /></button>
                                            <button onClick={() => toggleFeatured(note)} title="Toggle Featured" className="soft-card" style={{ width: '32px', height: '32px', borderRadius: '50%', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: note.featured ? '#f59e0b' : 'var(--text-muted)', background: 'var(--bg-main)' }}><Trophy size={14} /></button>
                                            <button onClick={() => setNoteToDelete(note)} className="soft-card" style={{ width: '32px', height: '32px', borderRadius: '50%', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#dc2626', background: 'var(--bg-main)' }}><Trash2 size={14} /></button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="admin-notes-grid">
                                {processedNotes.map(note => (
                                    <motion.div key={note.id}
                                        layout
                                        initial={{ opacity: 0, scale: 0.95 }}
                                        animate={{ opacity: 1, scale: 1 }}
                                        whileHover={{ y: -8 }}
                                        className="premium-grid-card shadow-soft"
                                    >
                                        {/* Card Header (Title & Subject) */}
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', marginBottom: '0.6rem' }}>
                                            <h3 style={{ fontSize: '0.8rem', fontWeight: '650', color: 'var(--primary)', lineHeight: 1.2, overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 1, WebkitBoxOrient: 'vertical', minHeight: '1rem' }}>
                                                {note.title}
                                            </h3>
                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                                <span style={{ fontSize: '0.55rem', fontWeight: '650', color: getSubjectColor(note.subject), textTransform: 'uppercase', letterSpacing: '0.8px' }}>
                                                    {note.subject}
                                                </span>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.2rem', fontSize: '0.6rem', color: 'var(--primary)', fontWeight: '600' }}>
                                                    <Download size={9} /> {note.downloadCount || 0}
                                                </div>
                                            </div>
                                        </div>

                                        {/* Media Section with Overlays - Premium Document Look */}
                                        <div className="grid-item-container" 
                                            onClick={() => window.open(note.slug ? `/notes/${note.slug}` : `/note/${note.id}`, '_blank')}
                                            style={{
                                                borderRadius: '12px',
                                                boxShadow: 'var(--shadow-inset)',
                                                overflow: 'hidden',
                                                background: 'var(--bg-main)',
                                                height: '110px',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                padding: '0.5rem',
                                                position: 'relative',
                                                cursor: 'pointer'
                                            }}>
                                            {/* Floating Checkbox */}
                                            <div className="grid-checkbox-overlay" 
                                                onClick={e => e.stopPropagation()}
                                                style={{ top: '0.5rem', left: '0.5rem' }}>
                                                <input type="checkbox" checked={selectedNotes.has(note.id)} onChange={() => toggleSelect(note.id)}
                                                    style={{ width: '16px', height: '16px', cursor: 'pointer', accentColor: 'var(--primary)', filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.15))' }} />
                                            </div>

                                            {/* Floating Status Badges */}
                                            <div className="grid-status-overlay" 
                                                onClick={e => e.stopPropagation()}
                                                style={{ top: '0.5rem', right: '0.5rem', gap: '0.3rem' }}>
                                                {note.verified ? (
                                                    <div className="grid-badge-soft" style={{ padding: '0.3rem', minWidth: '24px', color: '#10b981', background: '#f0f4f8', borderRadius: '8px' }} title="Verified">
                                                        <VerifiedBadge size={12} />
                                                    </div>
                                                ) : (
                                                    <div className="grid-badge-soft" style={{ padding: '0.3rem', minWidth: '24px', color: '#f59e0b', background: '#fff9f0', borderRadius: '8px' }} title="Pending Approval">
                                                        <Activity size={12} strokeWidth={3} />
                                                    </div>
                                                )}
                                                {note.featured && (
                                                    <div className="grid-badge-soft" style={{ padding: '0.3rem', minWidth: '24px', color: '#f59e0b', background: '#fff9f0', borderRadius: '8px' }} title="Featured">
                                                        <Trophy size={12} fill="#f59e0b" />
                                                    </div>
                                                )}
                                            </div>

                                            <img src={note.fileURL?.replace('.pdf', '.jpg').replace('/upload/', '/upload/w_200,h_250,c_fit,pg_1,q_auto/')}
                                                loading="lazy"
                                                alt={note.title} style={{
                                                    height: '100%',
                                                    width: 'auto',
                                                    objectFit: 'contain',
                                                    borderRadius: '8px',
                                                    boxShadow: 'none',
                                                    background: '#fff',
                                                    border: '1px solid rgba(0,0,0,0.05)'
                                                }} onError={e => e.target.style.display = 'none'} />
                                        </div>

                                        {/* Unified Meta and Actions */}
                                        <div style={{ marginTop: '0.75rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid rgba(0,0,0,0.04)', paddingTop: '0.6rem' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--text-muted)', fontSize: '0.65rem', fontWeight: '500', minWidth: 0 }}>
                                                <div style={{ flexShrink: 0, width: '22px', height: '22px', borderRadius: '50%', background: 'var(--bg-main)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', boxShadow: 'var(--shadow-dark), var(--shadow-light)' }}>
                                                    <img
                                                        src={note.userPhoto || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(note.uploadedBy || 'guest')}`}
                                                        alt={`${note.userName || 'User'}'s avatar`}
                                                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                                        onError={(e) => { e.target.src = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(note.uploadedBy || 'guest')}`; }}
                                                        loading="lazy"
                                                    />
                                                </div>
                                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{note.userName || 'Unknown'}</span>
                                            </div>

                                            {/* Action Dock (Horizontal, Minimal) */}
                                            <div style={{ display: 'flex', gap: '0.3rem' }}>
                                                <button onClick={() => setNoteToVerify(note)} title={note.verified ? "Unverify" : "Verify"} className="dock-btn" style={{ width: '26px', height: '26px', borderRadius: '8px', color: note.verified ? '#10b981' : 'var(--text-muted)' }}><ShieldCheck size={12} /></button>
                                                <button onClick={() => toggleFeatured(note)} title="Toggle Featured" className="dock-btn" style={{ width: '26px', height: '26px', borderRadius: '8px', color: note.featured ? '#f59e0b' : 'var(--text-muted)' }}><Trophy size={12} /></button>
                                                <button onClick={() => setNoteToDelete(note)} title="Delete" className="dock-btn" style={{ width: '26px', height: '26px', borderRadius: '8px', color: '#dc2626' }}><Trash2 size={12} /></button>
                                            </div>
                                        </div>
                                    </motion.div>
                                ))}
                            </div>
                        )}
                    </motion.div>
                )}

                {/* ══════════════ USERS MANAGEMENT TAB ══════════════ */}
                {tab === 'users' && (
                    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
                        className="admin-users-page"
                        style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>



                        {/* ── KPI Stats Bar ── */}
                        <div className="admin-stats-grid">
                            <StatCard
                                icon={Users}
                                label="Total Registry"
                                value={users.length}
                                color="#6366f1"
                                style={{ borderRadius: '14px' }}
                            />
                            <StatCard
                                icon={Activity}
                                label="Active Now"
                                value={users.filter(u => { const ms = toTimestampMs(u.lastSeen); return ms !== null && (Date.now() - ms) < 300000; }).length}
                                color="#10b981"
                                style={{ borderRadius: '14px' }}
                            />
                            <StatCard
                                icon={Award}
                                label="Verified"
                                value={users.filter(u => u.verified).length}
                                color="#8b5cf6"
                                style={{ borderRadius: '14px' }}
                            />
                            <StatCard
                                icon={Ban}
                                label="Suspended"
                                value={users.filter(u => u.reports >= 5).length}
                                color="#dc2626"
                                style={{ borderRadius: '14px' }}
                            />
                        </div>

                        {/* ── Advanced Toolbar ── */}
                        <div className="soft-card" style={{ padding: '0.75rem', display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap', borderRadius: '16px' }}>
                            <div style={{ position: 'relative', flex: 1, minWidth: '200px' }}>
                                <Search size={14} color="var(--text-muted)" style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)' }} />
                                <input
                                    type="text"
                                    placeholder="Search name, email, or UID..."
                                    value={userSearchTerm}
                                    onChange={e => setUserSearchTerm(e.target.value)}
                                    className="soft-input"
                                    style={{ paddingLeft: '2.5rem', height: '40px', fontSize: '0.82rem', borderRadius: '12px' }}
                                />
                            </div>

                            <div style={{ display: 'flex', gap: '0.5rem' }}>
                                <AdminSelect
                                    value={userFiltersStatus}
                                    onChange={setUserFiltersStatus}
                                    options={[
                                        { id: 'all', label: 'All Profiles' },
                                        { id: 'active', label: 'Active Only' },
                                        { id: 'verified', label: 'Verified Only' },
                                        { id: 'banned', label: 'Suspended' }
                                    ]}
                                    icon={Users}
                                    style={{ borderRadius: '12px' }}
                                />

                                <AdminSelect
                                    value={userSortBy}
                                    onChange={setUserSortBy}
                                    options={[
                                        { id: 'joined', label: 'Newest Joined' },
                                        { id: 'credits', label: 'Highest Credits' },
                                        { id: 'notes', label: 'Top Contributors' }
                                    ]}
                                    icon={TrendingUp}
                                    style={{ borderRadius: '12px' }}
                                />
                            </div>
                        </div>

                        {/* ── High Density User List ── */}
                        <div style={{ padding: '0', overflowX: 'auto' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', padding: '0.75rem 1.25rem', borderBottom: '1px solid rgba(0,0,0,0.05)', background: 'rgba(0,0,0,0.01)', borderRadius: '12px' }}>
                                <span style={{ flex: 1, fontSize: '0.62rem', fontWeight: '650', textTransform: 'uppercase', color: 'var(--text-muted)' }}>User Identity</span>
                                <span className="admin-hide-mobile" style={{ width: '90px', fontSize: '0.62rem', fontWeight: '650', textTransform: 'uppercase', color: 'var(--text-muted)', textAlign: 'center' }}>Banked Assets</span>
                                <span className="admin-hide-mobile" style={{ width: '100px', fontSize: '0.62rem', fontWeight: '650', textTransform: 'uppercase', color: 'var(--text-muted)', textAlign: 'center' }}>Uploads</span>
                                <span className="admin-hide-mobile" style={{ width: '100px', fontSize: '0.62rem', fontWeight: '650', textTransform: 'uppercase', color: 'var(--text-muted)', textAlign: 'center' }}>Social Proof</span>
                                <span style={{ width: '130px', fontSize: '0.62rem', fontWeight: '650', textTransform: 'uppercase', color: 'var(--text-muted)', textAlign: 'right' }}>Action Dock</span>
                            </div>

                            {processedUsers.length === 0 ? (
                                <div style={{ padding: '4rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                                    <Users size={32} style={{ opacity: 0.2, marginBottom: '0.5rem' }} />
                                    <p style={{ fontSize: '0.85rem', fontWeight: '600' }}>No users matching those filters.</p>
                                </div>
                            ) : processedUsers.map((user) => (
                                <div key={user.id} className="admin-list-row" style={{
                                    background: user.reports >= 5 ? 'rgba(220,38,38,0.03)' : 'transparent',
                                    borderBottom: '1px solid rgba(0,0,0,0.03)'
                                }}>
                                    {/* User Identity */}
                                    <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: '0.85rem', minWidth: 0 }}>
                                        <div style={{ position: 'relative', flexShrink: 0 }}>
                                            <div style={{
                                                width: '40px', height: '40px', borderRadius: '50%',
                                                background: 'var(--bg-main)', boxShadow: 'var(--shadow-dark), var(--shadow-light)',
                                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                overflow: 'hidden', border: '2px solid var(--bg-main)',
                                                cursor: 'pointer'
                                            }}
                                                onClick={() => setSelectedUserDetails(user)}>
                                                <img
                                                    src={user.photoURL || user.userPhoto || user.profilePic || user.profileImage || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(user.email || user.id)}`}
                                                    alt={`${user.name || 'User'}'s profile picture`}
                                                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                                    onError={(e) => { e.target.src = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(user.email || user.id)}`; }}
                                                    loading="lazy"
                                                />
                                            </div>
                                            {(() => { const ms = toTimestampMs(user.lastSeen); return ms !== null && (Date.now() - ms) < 300000; })() && (
                                                <div className="pulse-slow" style={{
                                                    position: 'absolute', bottom: '1px', right: '1px',
                                                    width: '10px', height: '10px', background: '#10b981',
                                                    borderRadius: '50%', border: '2px solid #fff',
                                                    zIndex: 10, boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
                                                }} />
                                            )}
                                        </div>
                                        <div style={{ minWidth: 0 }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                                <p style={{ fontWeight: '650', fontSize: '0.82rem', color: 'var(--primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                    {user.name || 'Anonymous User'}
                                                </p>
                                                {user.verified && <VerifiedBadge size={12} />}
                                            </div>
                                            <p style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: '450', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                {user.email}
                                            </p>
                                        </div>
                                    </div>

                                    {/* Metrics Panels */}
                                    <div className="admin-hide-mobile" style={{ width: '90px', textAlign: 'center' }}>
                                        <div style={{ fontSize: '0.85rem', fontWeight: '650', color: 'var(--primary)' }}>{user.credits || 0}</div>
                                        <div style={{ fontSize: '0.5rem', fontWeight: '600', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Credits</div>
                                    </div>

                                    <div className="admin-hide-mobile" style={{ width: '100px', textAlign: 'center' }}>
                                        <div style={{ fontSize: '0.85rem', fontWeight: '650', color: '#6366f1' }}>{user.noteCount}</div>
                                        <div style={{ fontSize: '0.5rem', fontWeight: '600', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Notes Shared</div>
                                    </div>

                                    <div className="admin-hide-mobile" style={{ width: '100px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                                        <div style={{
                                            fontSize: '0.55rem',
                                            fontWeight: '650',
                                            padding: '0.2rem 0.6rem',
                                            borderRadius: '8px',
                                            background: user.reports >= 5 ? '#dc262610' : '#10b98110',
                                            color: user.reports >= 5 ? '#dc2626' : '#10b981',
                                            textTransform: 'uppercase'
                                        }}>
                                            {user.reports >= 5 ? 'Suspended' : 'In Good Standing'}
                                        </div>
                                    </div>

                                    {/* Management Actions */}
                                    <div style={{ width: '130px', display: 'flex', justifyContent: 'flex-end', gap: '0.4rem' }}>
                                        <button onClick={() => handleOpenEditUser(user)} title="Account Settings" className="soft-card" style={{ width: '32px', height: '32px', borderRadius: '50%', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#6366f1' }}><Settings2 size={14} /></button>
                                        <button onClick={() => { setTargetedUser(user); setDirectMsg(''); }} title="Direct Message" className="soft-card" style={{ width: '32px', height: '32px', borderRadius: '50%', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--primary)' }}><MessageSquare size={14} /></button>
                                        <button onClick={() => setUserToBan(user)} title={user.reports >= 5 ? "Restore Account" : "Suspend Account"} className="soft-card" style={{ width: '32px', height: '32px', borderRadius: '50%', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: user.reports >= 5 ? '#10b981' : '#dc2626' }}>{user.reports >= 5 ? <CheckCircle size={14} /> : <Ban size={14} />}</button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </motion.div>
                )}

                {/* ══════════════ SETTINGS TAB ══════════════ */}
                {tab === 'settings' && (
                    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
                        className="admin-settings-page"
                        style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>

                        <div className="admin-broadcast-grid">
                            {/* Column 1: Governance & Economics */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>

                                {/* Platform Governance */}
                                <div className="soft-card" style={{ padding: '1.25rem', border: '1px solid rgba(0,0,0,0.02)', borderRadius: '16px' }}>
                                    <p style={{ fontSize: '0.65rem', fontWeight: '650', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '1.25rem', letterSpacing: '1px' }}>1. Security & Governance</p>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                                        {[
                                            { key: 'maintenanceMode', label: 'Maintenance Mode', d: 'Lock site for all non-admins.', danger: true },
                                            { key: 'allowSignups', label: 'Member Registration', d: 'Permit new account creations.', danger: false },
                                            { key: 'allowGuest', label: 'Guest Access', d: 'Allow browsing without login.', danger: false },
                                            { key: 'autoVerifyNotes', label: 'Auto-Verification', d: 'Skip manual admin approval for notes.', danger: false }
                                        ].map(f => (
                                            <div key={f.key} className="soft-card" style={{
                                                padding: '0.85rem 1rem',
                                                background: f.danger && siteConfig[f.key] ? 'rgba(239,68,68,0.05)' : 'var(--bg-main)',
                                                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem',
                                                borderRadius: '12px'
                                            }}>
                                                <div style={{ minWidth: 0 }}>
                                                    <p style={{ fontSize: '0.78rem', fontWeight: '650', color: f.danger && siteConfig[f.key] ? '#ef4444' : 'var(--primary)' }}>{f.label}</p>
                                                    <p style={{ fontSize: '0.58rem', color: 'var(--text-muted)', fontWeight: '450' }}>{f.d}</p>
                                                </div>
                                                <button
                                                    onClick={() => setPendingToggleSetting({ key: f.key, value: !siteConfig[f.key], label: f.label })}
                                                    style={{
                                                        width: '42px', height: '24px',
                                                        background: siteConfig[f.key] ? (f.danger ? '#ef4444' : 'var(--primary)') : '#cbd5e1',
                                                        position: 'relative', transition: 'all 0.3s', flexShrink: 0,
                                                        borderRadius: '12px', border: 'none', cursor: 'pointer'
                                                    }}>
                                                    <div style={{ position: 'absolute', top: '3px', left: siteConfig[f.key] ? '21px' : '3px', width: '18px', height: '18px', background: '#fff', transition: 'all 0.3s', borderRadius: '10px' }} />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                {/* Economics & Rewards */}
                                <div className="soft-card" style={{ padding: '1.25rem', border: '1px solid rgba(0,0,0,0.02)', borderRadius: '16px' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
                                        <p style={{ fontSize: '0.65rem', fontWeight: '650', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px' }}>2. Platform Economics</p>
                                        <button
                                            onClick={() => setResetConfirm('economics')}
                                            className="soft-card"
                                            style={{ padding: '0.3rem 0.75rem', fontSize: '0.55rem', fontWeight: '600', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.35rem', background: 'var(--bg-main)', border: 'none', cursor: 'pointer', whiteSpace: 'nowrap', borderRadius: '8px' }}
                                        >
                                            <RefreshCw size={10} /> Reset
                                        </button>
                                    </div>
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.25rem' }}>
                                        <div>
                                            <label style={labelStyle}>Upload Reward</label>
                                            <div style={{ position: 'relative' }}>
                                                <input type="number" className="soft-input" style={{ ...inpStyle, height: '42px', paddingLeft: '0.8rem', borderRadius: '10px' }}
                                                    value={siteConfig.creditsPerUpload}
                                                    onChange={e => setSiteConfig(p => ({ ...p, creditsPerUpload: Number(e.target.value) }))} />
                                                <span style={{ position: 'absolute', right: '0.8rem', top: '50%', transform: 'translateY(-50%)', fontSize: '0.6rem', fontWeight: '650', color: 'var(--primary)' }}>CREDITS</span>
                                            </div>
                                        </div>
                                        <div>
                                            <label style={labelStyle}>Download Cost</label>
                                            <div style={{ position: 'relative' }}>
                                                <input type="number" className="soft-input" style={{ ...inpStyle, height: '42px', paddingLeft: '0.8rem', borderRadius: '10px' }}
                                                    value={siteConfig.downloadCost}
                                                    onChange={e => setSiteConfig(p => ({ ...p, downloadCost: Number(e.target.value) }))} />
                                                <span style={{ position: 'absolute', right: '0.8rem', top: '50%', transform: 'translateY(-50%)', fontSize: '0.6rem', fontWeight: '650', color: '#ef4444' }}>TOKENS</span>
                                            </div>
                                        </div>
                                    </div>
                                    <div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                                            <label style={labelStyle}>Max PDF File Size</label>
                                            <span style={{ fontSize: '0.7rem', fontWeight: '650', color: 'var(--primary)' }}>{siteConfig.maxUploadMB} MB</span>
                                        </div>
                                        <input type="range" min="1" max="100" step="1"
                                            value={siteConfig.maxUploadMB}
                                            onChange={e => setSiteConfig(p => ({ ...p, maxUploadMB: Number(e.target.value) }))}
                                            style={{ width: '100%', accentColor: 'var(--primary)' }} />
                                    </div>
                                </div>

                            </div>

                            {/* Column 2: Identity, Features, and Actions */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', height: '100%' }}>

                                {/* Identity Links */}
                                <div className="soft-card" style={{ padding: '1.25rem', border: '1px solid rgba(0,0,0,0.02)', borderRadius: '16px' }}>
                                    <p style={{ fontSize: '0.65rem', fontWeight: '650', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '1.25rem', letterSpacing: '1px' }}>3. External Identity</p>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                        <div>
                                            <label style={labelStyle}>Support Email</label>
                                            <input type="text" className="soft-input" style={{ ...inpStyle, borderRadius: '10px' }} placeholder="support@domain.com"
                                                value={siteConfig.supportEmail}
                                                onChange={e => setSiteConfig(p => ({ ...p, supportEmail: e.target.value }))} />
                                        </div>
                                        <div>
                                            <label style={labelStyle}>GitHub Repository</label>
                                            <input type="text" className="soft-input" style={{ ...inpStyle, borderRadius: '10px' }} placeholder="https://github.com/..."
                                                value={siteConfig.githubRepo}
                                                onChange={e => setSiteConfig(p => ({ ...p, githubRepo: e.target.value }))} />
                                        </div>
                                    </div>
                                </div>

                                {/* Visibility Kill-Switches */}
                                <div className="soft-card" style={{ padding: '1.25rem', border: '1px solid rgba(0,0,0,0.02)', borderRadius: '16px' }}>
                                    <p style={{ fontSize: '0.65rem', fontWeight: '650', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '1.25rem', letterSpacing: '1px' }}>4. UI Feature Visibility</p>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                        {[
                                            { key: 'showHomeSlider', label: 'Feature Hero Slider', icon: Layers },
                                            { key: 'showLeaderboard', label: 'Platform Leaderboard', icon: Trophy }
                                        ].map(f => (
                                            <div key={f.key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.5rem 0', borderBottom: '1px solid rgba(0,0,0,0.03)' }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                                    <f.icon size={16} color="var(--text-muted)" />
                                                    <span style={{ fontSize: '0.75rem', fontWeight: '600', color: 'var(--text-main)' }}>{f.label}</span>
                                                </div>
                                                <button
                                                    onClick={() => setSiteConfig(p => ({ ...p, [f.key]: !siteConfig[f.key] }))}
                                                    style={{
                                                        width: '32px', height: '18px',
                                                        background: siteConfig[f.key] ? '#10b981' : '#cbd5e1',
                                                        position: 'relative', transition: 'all 0.3s',
                                                        borderRadius: '10px', border: 'none', cursor: 'pointer'
                                                    }}>
                                                    <div style={{ position: 'absolute', top: '2px', left: siteConfig[f.key] ? '16px' : '2px', width: '14px', height: '14px', background: '#fff', transition: 'all 0.3s', borderRadius: '8px' }} />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                {/* Column 2 Contextual Save Button */}
                                <div style={{ marginTop: 'auto' }}>
                                    <button onClick={() => setShowSaveModal(true)} disabled={saving} className="btn-pill btn-dark"
                                        style={{ height: '54px', fontSize: '0.95rem', width: '100%', fontWeight: '650', background: 'var(--primary)', boxShadow: '0 10px 25px rgba(0,0,0,0.15)', borderRadius: '12px' }}>
                                        {saving ? <ButtonLoader /> : <Save size={18} />}
                                        {saving ? 'UPDATING...' : 'SAVE CORE CONFIG'}
                                    </button>
                                </div>
                            </div>

                            {/* Column 3: Monitor & Danger Zone */}
                            <div className="admin-preview-sticky" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>

                                {/* Version & Stats */}
                                <div className="soft-card" style={{ padding: '1.5rem', background: 'var(--primary)', color: '#fff', borderRadius: '16px' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                        <div>
                                            <p style={{ fontSize: '0.55rem', fontWeight: '650', opacity: 0.7, textTransform: 'uppercase', letterSpacing: '1px' }}>System Status</p>
                                            <h2 style={{ fontSize: '1.5rem', fontWeight: '650', marginTop: '0.25rem' }}>HEALTHY</h2>
                                        </div>
                                        <div style={{ textAlign: 'right' }}>
                                            <p style={{ fontSize: '0.55rem', fontWeight: '650', opacity: 0.7, textTransform: 'uppercase' }}>Build</p>
                                            <p style={{ fontSize: '0.8rem', fontWeight: '650' }}>{siteConfig.platformVersion}</p>
                                        </div>
                                    </div>
                                    <div style={{ marginTop: '1.5rem', paddingTop: '1.25rem', borderTop: '1px solid rgba(255,255,255,0.1)', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                                        <div>
                                            <p style={{ fontSize: '0.5rem', fontWeight: '650', opacity: 0.7 }}>DATABASE NODES</p>
                                            <p style={{ fontSize: '0.9rem', fontWeight: '650' }}>{users.length + notes.length}</p>
                                        </div>
                                        <div>
                                            <p style={{ fontSize: '0.5rem', fontWeight: '650', opacity: 0.7 }}>API LATENCY</p>
                                            <p style={{ fontSize: '0.9rem', fontWeight: '650' }}>34ms</p>
                                        </div>
                                    </div>
                                </div>

                                {/* Danger Zone */}
                                <div className="soft-card" style={{ padding: '1.5rem', border: '2px dashed #ef444420', borderRadius: '16px' }}>
                                    <SectionTitle><AlertTriangle size={16} color="#ef4444" /> System Recovery</SectionTitle>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <div style={{ minWidth: 0 }}>
                                                <p style={{ fontSize: '0.78rem', fontWeight: '650', color: '#ef4444' }}>Wipe Note Registry</p>
                                                <p style={{ fontSize: '0.55rem', color: 'var(--text-muted)', fontWeight: '450' }}>Delete all notes from database.</p>
                                            </div>
                                            <button onClick={() => setShowWipeModal(true)} className="soft-card" style={{ padding: '0.5rem 0.85rem', color: '#ef4444', fontSize: '0.65rem', fontWeight: '600', border: '1px solid #ef444420', borderRadius: '8px' }}>WIPE ALL</button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </motion.div>
                )}

                {/* ══════════════ REPORTS MANAGEMENT TAB ══════════════ */}
                {tab === 'reports' && (
                    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
                        style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>

                        {/* ── KPI Stats Bar ── */}
                        <div className="admin-stats-grid">
                            <StatCard
                                icon={Flag}
                                label="Total Reports"
                                value={reports.length}
                                color="#dc2626"
                            />
                            <StatCard
                                icon={AlertTriangle}
                                label="Pending Review"
                                value={reports.length}
                                color="#f59e0b"
                            />
                            <StatCard
                                icon={ShieldCheck}
                                label="Safe Notes"
                                value={notes.length - [...new Set(reports.map(r => r.noteId))].length}
                                color="#10b981"
                            />
                        </div>

                        {/* ── Advanced Toolbar ── */}
                        <div className="soft-card" style={{ padding: '0.75rem', borderRadius: '16px' }}>
                            <div className="admin-reports-toolbar">
                                <div style={{ position: 'relative', flex: 1 }}>
                                    <Search size={14} color="var(--text-muted)" style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)' }} />
                                    <input
                                        type="text"
                                        placeholder="Search by note title, reason, or ID..."
                                        value={reportSearch}
                                        onChange={e => setReportSearch(e.target.value)}
                                        className="soft-input"
                                        style={{ paddingLeft: '2.5rem', height: '40px', fontSize: '0.82rem', borderRadius: '12px' }}
                                    />
                                </div>
                                <AdminSelect
                                    value={reportFilterStatus}
                                    onChange={setReportFilterStatus}
                                    options={[
                                        { id: 'all', label: 'All Reports' },
                                        { id: 'pending', label: 'Pending Review' }
                                    ]}
                                    icon={Flag}
                                    width="100%"
                                    style={{ borderRadius: '12px' }}
                                />
                            </div>
                        </div>

                        {/* ── Reports List ── */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                            {processedReports.length === 0 ? (
                                <div className="soft-card" style={{ padding: '4rem 2rem', textAlign: 'center', borderRadius: '16px' }}>
                                    <Flag size={48} color="var(--text-muted)" style={{ marginBottom: '1rem', opacity: 0.3 }} />
                                    <p style={{ fontWeight: '600', color: 'var(--text-muted)' }}>No reports found. The community is clean!</p>
                                </div>
                            ) : (
                                processedReports.map((report) => (
                                    <div key={report.id} className="soft-card" style={{ padding: '1.25rem', borderLeft: '6px solid #dc2626', borderRadius: '16px' }}>
                                        <div className="report-card-header">
                                            <div style={{ display: 'flex', gap: '0.85rem' }}>
                                                <div style={{
                                                    width: '42px', height: '42px', borderRadius: '12px', flexShrink: 0,
                                                    background: 'rgba(220,38,38,0.1)', color: '#dc2626',
                                                    display: 'flex', alignItems: 'center', justifyContent: 'center'
                                                }}>
                                                    <Flag size={20} fill="#dc2626" />
                                                </div>
                                                <div style={{ minWidth: 0 }}>
                                                    <h3 style={{ fontSize: '0.92rem', fontWeight: '650', lineHeight: 1.1, color: 'var(--primary)', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                        Report for: {report.noteTitle || 'Untitled Note'}
                                                    </h3>
                                                    <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: '500', marginTop: '2px' }}>
                                                        ID: {report.noteId} • {new Date(report.timestamp).toLocaleString()}
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="report-card-actions">
                                                <button onClick={() => window.open(`/note/${report.noteId}`, '_blank')} className="soft-card" style={{ padding: '0.4rem 0.75rem', borderRadius: '8px', fontSize: '0.65rem', fontWeight: '600', color: 'var(--primary)', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.4rem', background: 'none' }}>
                                                    <Eye size={14} /> VIEW NOTE
                                                </button>
                                                <button onClick={() => handleDismissReport(report.id)} className="soft-card" style={{ padding: '0.4rem 0.75rem', borderRadius: '8px', fontSize: '0.65rem', fontWeight: '600', color: '#10b981', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.4rem', background: 'none' }}>
                                                    <CheckCircle size={14} /> DISMISS
                                                </button>
                                                <button onClick={() => handleDeleteReportedNote(report.noteId, report.id)} className="soft-card" style={{ padding: '0.4rem 0.75rem', borderRadius: '8px', fontSize: '0.65rem', fontWeight: '600', color: '#dc2626', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.4rem', background: 'none' }}>
                                                    <Trash2 size={14} /> DELETE NOTE
                                                </button>
                                            </div>
                                        </div>

                                        <div style={{ background: 'var(--bg-main)', boxShadow: 'var(--shadow-inset)', padding: '1rem', borderRadius: '12px', marginBottom: '1rem' }}>
                                            <p style={{ fontSize: '0.6rem', fontWeight: '600', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '0.4rem' }}>Reason for Report:</p>
                                            <p style={{ fontSize: '0.82rem', color: 'var(--text-main)', lineHeight: 1.5, fontWeight: '450', wordBreak: 'break-word' }}>
                                                {report.reason}
                                            </p>
                                        </div>

                                        <div className="report-card-footer">
                                            <div style={{ display: 'flex', gap: '0.75rem' }}>
                                                <span style={{ fontWeight: '500', color: 'var(--text-muted)', fontSize: '0.75rem' }}>Reporter UID: <code style={{ background: 'rgba(0,0,0,0.05)', padding: '2px 6px', borderRadius: '6px', fontWeight: '550', wordBreak: 'break-all' }}>{report.reporterId}</code></span>
                                                <span style={{ fontWeight: '500', color: 'var(--text-muted)', fontSize: '0.75rem' }}>Uploader UID: <code style={{ background: 'rgba(0,0,0,0.05)', padding: '2px 6px', borderRadius: '6px', fontWeight: '550', wordBreak: 'break-all' }}>{report.uploaderId}</code></span>
                                            </div>
                                            <button onClick={() => {
                                                const user = users.find(u => u.id === report.uploaderId || u.uid === report.uploaderId);
                                                if (user) {
                                                    setTargetedUser(user);
                                                    setDirectMsg(`🛡️ WARNING: A user reported your note "${report.noteTitle}". Reason: ${report.reason}. Further violations will lead to a ban.`);
                                                } else {
                                                    showToast('Uploader details not found.', 'error');
                                                }
                                            }} style={{ background: 'none', border: 'none', color: '#f59e0b', fontWeight: '600', cursor: 'pointer', fontSize: '0.65rem', textTransform: 'uppercase' }}>
                                                Warn Uploader
                                            </button>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </motion.div>
                )}

                {/* ══════════════ QUERIES TAB ══════════════ */}
                {tab === 'queries' && (
                    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
                        style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>

                        <div className="admin-queries-grid">
                            {/* Column 1: Filters & Stats (Sticky) */}
                            <div className="admin-preview-sticky" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>

                                {/* ── KPI Stats Bar ── */}
                                <div className="admin-queries-kpi-grid">
                                    <StatCard
                                        icon={Inbox}
                                        label="Total"
                                        value={queries.length}
                                        color="#6366f1"
                                    />
                                    <StatCard
                                        icon={AlertCircle}
                                        label="Unresolved"
                                        value={queries.filter(q => q.status === 'pending').length}
                                        color="#dc2626"
                                    />
                                    <StatCard
                                        icon={CheckCircle}
                                        label="Resolved"
                                        value={queries.filter(q => q.status === 'resolved').length}
                                        color="#10b981"
                                    />
                                    <StatCard
                                        icon={TrendingUp}
                                        label="Fresh Today"
                                        value={queries.filter(q => { const ms = toTimestampMs(q.createdAt); return ms !== null && (Date.now() - ms) < 86400000; }).length}
                                        color="#8b5cf6"
                                    />
                                </div>

                                {/* ── Advanced Toolbar ── */}
                                <div className="soft-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem', borderRadius: '16px' }}>
                                    <p style={{ fontSize: '0.65rem', fontWeight: '650', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px' }}>Search & Filter</p>

                                    <div style={{ position: 'relative', width: '100%' }}>
                                        <Search size={14} color="var(--text-muted)" style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)' }} />
                                        <input
                                            type="text"
                                            placeholder="Search user or message..."
                                            value={querySearch}
                                            onChange={e => setQuerySearch(e.target.value)}
                                            className="soft-input"
                                            style={{ paddingLeft: '2.5rem', height: '40px', fontSize: '0.82rem', width: '100%', borderRadius: '12px' }}
                                        />
                                    </div>

                                    <div className="admin-queries-filter-row">
                                        <AdminSelect
                                            value={queryFilterStatus}
                                            onChange={setQueryFilterStatus}
                                            options={[
                                                { id: 'all', label: 'All Enquiries' },
                                                { id: 'pending', label: 'Pending Only' },
                                                { id: 'resolved', label: 'Resolved Only' }
                                            ]}
                                            icon={Inbox}
                                            width="100%"
                                            style={{ borderRadius: '12px' }}
                                        />

                                        <AdminSelect
                                            value={querySortBy}
                                            onChange={setQuerySortBy}
                                            options={[
                                                { id: 'newest', label: 'Newest First' },
                                                { id: 'oldest', label: 'Oldest First' }
                                            ]}
                                            icon={History}
                                            width="100%"
                                            style={{ borderRadius: '12px' }}
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Column 2: Query List */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                {processedQueries.length === 0 ? (
                                    <div className="soft-card" style={{ padding: '4rem 2rem', textAlign: 'center', borderRadius: '16px' }}>
                                        <Inbox size={48} color="var(--text-muted)" style={{ marginBottom: '1rem', opacity: 0.3 }} />
                                        <p style={{ fontWeight: '600', color: 'var(--text-muted)' }}>No support queries found.</p>
                                    </div>
                                ) : processedQueries.map((q) => {
                                    const qCreatedMs = toTimestampMs(q.createdAt);
                                    const hoursElapsed = qCreatedMs !== null ? (Date.now() - qCreatedMs) / 3600000 : 0;
                                    const isUrgent = q.status === 'pending' && hoursElapsed > 48;

                                    return (
                                        <div key={q.id} className="soft-card" style={{
                                            padding: '1.25rem',
                                            borderLeft: isUrgent ? '6px solid #dc2626' : q.status === 'pending' ? '6px solid var(--primary)' : '6px solid #10b981',
                                            transition: 'all 0.3s',
                                            borderRadius: '16px'
                                        }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem' }}>
                                                <div style={{ display: 'flex', gap: '0.85rem' }}>
                                                    <div style={{
                                                        width: '42px', height: '42px', borderRadius: '12px', flexShrink: 0,
                                                        background: 'var(--bg-main)', boxShadow: 'var(--shadow-dark), var(--shadow-light)',
                                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                        fontWeight: '700', color: 'var(--primary)', fontSize: '1rem'
                                                    }}>
                                                        {(q.name || q.email || '?')[0].toUpperCase()}
                                                    </div>
                                                    <div>
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                                            <h3 style={{ fontSize: '0.92rem', fontWeight: '650', lineHeight: 1.1 }}>{q.name || 'Anonymous User'}</h3>
                                                            {isUrgent && <span style={{ fontSize: '0.55rem', fontWeight: '650', color: '#dc2626', background: '#dc262610', padding: '0.1rem 0.4rem', borderRadius: '6px' }}>URGENT</span>}
                                                        </div>
                                                        <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: '500' }}>
                                                            {q.email} • {qCreatedMs !== null ? new Date(qCreatedMs).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Processing...'}
                                                        </p>
                                                    </div>
                                                </div>
                                                <div style={{ display: 'flex', gap: '0.4rem' }}>
                                                    <button onClick={() => handleToggleQueryStatus(q)} title={q.status === 'pending' ? "Mark Resolved" : "Mark Pending"} className="soft-card" style={{ padding: '0.4rem 0.75rem', borderRadius: '8px', fontSize: '0.65rem', fontWeight: '600', color: q.status === 'pending' ? '#10b981' : 'var(--text-muted)', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                                        {q.status === 'pending' ? <CheckCircle size={14} /> : <RefreshCw size={14} />}
                                                        {q.status === 'pending' ? 'SOLVE' : 'REOPEN'}
                                                    </button>
                                                    <button onClick={() => deleteDoc(doc(db, 'queries', q.id))} title="Delete Ticket" className="soft-card" style={{ width: '32px', height: '32px', borderRadius: '8px', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#dc2626' }}><Trash2 size={14} /></button>
                                                </div>
                                            </div>

                                            <div style={{ background: 'var(--bg-main)', boxShadow: 'var(--shadow-inset)', padding: '1rem', borderRadius: '12px', marginBottom: '1rem' }}>
                                                <p style={{ fontSize: '0.82rem', color: 'var(--text-main)', lineHeight: 1.5, fontWeight: '450', whiteSpace: 'pre-wrap' }}>
                                                    {q.message}
                                                </p>
                                            </div>

                                            <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                                                <div style={{ position: 'relative', flex: 1 }}>
                                                    <input
                                                        type="text"
                                                        placeholder="Add internal resolution note..."
                                                        defaultValue={q.adminNote || ''}
                                                        onBlur={(e) => handleUpdateQueryNote(q.id, e.target.value)}
                                                        className="soft-input"
                                                        style={{ height: '36px', fontSize: '0.75rem', paddingLeft: '1rem', borderRadius: '10px', fontWeight: '500' }}
                                                    />
                                                </div>
                                                <button onClick={() => { setTargetedUser({ id: q.uid || q.email, name: q.name, email: q.email }); setDirectMsg(''); }} className="soft-card" style={{ height: '36px', padding: '0 1rem', borderRadius: '10px', display: 'flex', alignItems: 'center', gap: '0.4rem', border: 'none', cursor: 'pointer', color: 'var(--primary)', fontSize: '0.7rem', fontWeight: '600' }}>
                                                    <MessageSquare size={14} /> REPLY DIRECT
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </motion.div>
                )}

                {/* ══════════════ APPEALS TAB ══════════════ */}
                {tab === 'appeals' && (() => {
                    const approvedCount = appeals.filter(a => a.status === 'approved').length;
                    const rejectedCount = appeals.filter(a => a.status === 'rejected').length;
                    const pendingCount = appeals.filter(a => a.status === 'pending').length;

                    return (
                        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
                            style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                            
                            {/* Analytics Header */}
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
                                <div className="soft-card" style={{ padding: '0.85rem 1rem', display: 'flex', alignItems: 'center', gap: '0.75rem', borderRadius: '14px' }}>
                                    <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: '#10b981', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                        <UserCheck size={18} />
                                    </div>
                                    <div>
                                        <p style={{ fontSize: '0.55rem', fontWeight: '600', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Recovered</p>
                                        <p style={{ fontSize: '1rem', fontWeight: '700', lineHeight: 1 }}>{approvedCount}</p>
                                    </div>
                                </div>
                                <div className="soft-card" style={{ padding: '0.85rem 1rem', display: 'flex', alignItems: 'center', gap: '0.75rem', borderRadius: '14px' }}>
                                    <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: '#dc2626', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                        <Ban size={18} />
                                    </div>
                                    <div>
                                        <p style={{ fontSize: '0.55rem', fontWeight: '600', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Rejected</p>
                                        <p style={{ fontSize: '1rem', fontWeight: '700', lineHeight: 1 }}>{rejectedCount}</p>
                                    </div>
                                </div>
                                <div className="soft-card" style={{ padding: '0.85rem 1rem', display: 'flex', alignItems: 'center', gap: '0.75rem', borderRadius: '14px' }}>
                                    <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: '#f59e0b', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                        <Clock size={18} />
                                    </div>
                                    <div>
                                        <p style={{ fontSize: '0.55rem', fontWeight: '600', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Waiting</p>
                                        <p style={{ fontSize: '1rem', fontWeight: '700', lineHeight: 1 }}>{pendingCount}</p>
                                    </div>
                                </div>
                            </div>
                        
                            <div className="soft-card" style={{ padding: '1.25rem', borderRadius: '16px' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                                        <SectionTitle><ShieldCheck size={16} /> Recovery Appeals ({processedAppeals.length})</SectionTitle>
                                        <button 
                                            onClick={() => navigate('/guidelines')}
                                            className="soft-card"
                                            style={{ 
                                                padding: '0.4rem 0.85rem', border: '1px solid var(--primary)', 
                                                background: 'rgba(var(--primary-rgb), 0.03)', color: 'var(--primary)', 
                                                fontSize: '0.62rem', fontWeight: '600', cursor: 'pointer', 
                                                display: 'flex', alignItems: 'center', gap: '6px', 
                                                whiteSpace: 'nowrap', borderRadius: '50px' 
                                            }}
                                        >
                                            <Book size={12} /> COMMUNITY GUIDELINES
                                        </button>
                                    </div>
                                    
                                    <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                                        <div style={{ position: 'relative' }}>
                                            <Search size={14} color="var(--text-muted)" style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)' }} />
                                            <input 
                                                type="text" 
                                                placeholder="Search appeals..." 
                                                className="soft-input"
                                                value={appealSearch}
                                                onChange={(e) => setAppealSearch(e.target.value)}
                                                style={{ height: '36px', paddingLeft: '2.25rem', width: '200px', fontSize: '0.75rem', borderRadius: '12px' }}
                                            />
                                        </div>
                                        <AdminSelect 
                                            value={appealFilterStatus} 
                                            onChange={setAppealFilterStatus} 
                                            options={[
                                                { id: 'all', label: 'All Requests' },
                                                { id: 'pending', label: 'Pending' },
                                                { id: 'approved', label: 'Approved' },
                                                { id: 'rejected', label: 'Rejected' }
                                            ]} 
                                            icon={Settings2} 
                                            width="150px" 
                                            style={{ borderRadius: '12px' }}
                                        />
                                    </div>
                                </div>

                                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                    {processedAppeals.length === 0 ? (
                                        <div style={{ padding: '3rem', textAlign: 'center', background: 'var(--bg-main)', borderRadius: '14px', color: 'var(--text-muted)' }}>
                                            <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: 'rgba(0,0,0,0.03)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1rem' }}>
                                                <ShieldCheck size={32} opacity={0.3} />
                                            </div>
                                            <p style={{ fontWeight: '600', fontSize: '0.9rem' }}>No recovery requests found.</p>
                                        </div>
                                    ) : processedAppeals.map((appeal) => (
                                        <div key={appeal.id} className="soft-card" style={{ 
                                            padding: '1.25rem', 
                                            borderRadius: '16px', 
                                            borderLeft: appeal.status === 'pending' ? '6px solid #f59e0b' : appeal.status === 'approved' ? '6px solid #10b981' : '6px solid #dc2626'
                                        }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem' }}>
                                                <div style={{ display: 'flex', gap: '1rem' }}>
                                                    <div style={{ width: '42px', height: '42px', borderRadius: '12px', background: 'var(--bg-main)', boxShadow: 'var(--shadow-dark), var(--shadow-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '700', color: 'var(--primary)' }}>
                                                        {appeal.userName ? appeal.userName[0].toUpperCase() : '?'}
                                                    </div>
                                                    <div>
                                                        <h3 style={{ fontSize: '1rem', fontWeight: '650' }}>{appeal.userName || 'Anonymous User'}</h3>
                                                        <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: '500' }}>
                                                            {appeal.userEmail} • {(() => { const ms = toTimestampMs(appeal.timestamp); return ms !== null ? new Date(ms).toLocaleString() : 'Just now'; })()}
                                                        </p>
                                                    </div>
                                                </div>
                                                <div style={{ textAlign: 'right' }}>
                                                    <span style={{ 
                                                        fontSize: '0.6rem', 
                                                        fontWeight: '600', 
                                                        padding: '0.2rem 0.6rem', 
                                                        borderRadius: '8px',
                                                        background: appeal.status === 'pending' ? '#f59e0b20' : appeal.status === 'approved' ? '#10b98120' : '#dc262620',
                                                        color: appeal.status === 'pending' ? '#f59e0b' : appeal.status === 'approved' ? '#10b981' : '#dc2626',
                                                        textTransform: 'uppercase'
                                                    }}>
                                                        {appeal.status}
                                                    </span>
                                                    <p style={{ fontSize: '0.65rem', color: '#dc2626', fontWeight: '650', marginTop: '4px' }}>
                                                        {appeal.strikes} STRIKES
                                                    </p>
                                                </div>
                                            </div>

                                            <div style={{ background: 'var(--bg-main)', padding: '1rem', borderRadius: '12px', marginBottom: '1.25rem', boxShadow: 'var(--shadow-inset)' }}>
                                                <p style={{ fontSize: '0.85rem', fontWeight: '450', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
                                                    "{appeal.reason}"
                                                </p>
                                            </div>

                                            {appeal.status === 'pending' && (
                                                <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
                                                    <button 
                                                        onClick={() => { setAppealToResolve(appeal); setAppealResolveType('reject'); }}
                                                        className="soft-card" 
                                                        style={{ padding: '0.5rem 1.25rem', border: 'none', background: 'transparent', color: '#dc2626', fontSize: '0.7rem', fontWeight: '600', cursor: 'pointer', borderRadius: '10px' }}
                                                    >
                                                        <X size={14} /> REJECT APPEAL
                                                    </button>
                                                    <button 
                                                        onClick={() => { setAppealToResolve(appeal); setAppealResolveType('approve'); }}
                                                        className="soft-card" 
                                                        style={{ padding: '0.5rem 1.5rem', border: 'none', background: '#10b981', color: '#fff', fontSize: '0.7rem', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', borderRadius: '10px' }}
                                                    >
                                                        <ShieldCheck size={14} /> APPROVE & REINSTATED
                                                    </button>
                                                </div>
                                            )}
                                            
                                            {toTimestampMs(appeal.resolvedAt) !== null && (
                                                <p style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: '500', textAlign: 'right' }}>
                                                    Resolved {new Date(toTimestampMs(appeal.resolvedAt)).toLocaleString()}
                                                </p>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* ── Recovery History Log ── */}
                            <div className="soft-card" style={{ padding: '1.25rem', borderRadius: '16px' }}>
                                <SectionTitle><History size={16} /> RECOVERY HISTORY LOG</SectionTitle>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginTop: '1rem' }}>
                                    {appeals.filter(a => a.status !== 'pending').length === 0 ? (
                                        <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textAlign: 'center', padding: '1rem', fontWeight: '500' }}>No past resolutions recorded.</p>
                                    ) : appeals.filter(a => a.status !== 'pending').slice().reverse().map(h => (
                                        <div key={h.id} style={{ 
                                            padding: '0.75rem 1rem', background: '#fff', border: '1px solid rgba(0,0,0,0.05)', 
                                            display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderRadius: '12px' 
                                        }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                                <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: h.status === 'approved' ? '#10b98120' : '#dc262620', color: h.status === 'approved' ? '#10b981' : '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.8rem', fontWeight: '700' }}>
                                                    {h.userName ? h.userName[0].toUpperCase() : '?'}
                                                </div>
                                                <div>
                                                    <p style={{ fontSize: '0.8rem', fontWeight: '600' }}>{h.userName || 'Anonymous'} <span style={{ fontWeight: '450', color: 'var(--text-muted)', fontSize: '0.7rem' }}>({h.userEmail})</span></p>
                                                    <p style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: '450' }}>
                                                        {h.status === 'approved' ? 'REINSTATED' : 'REJECTED'} • {(() => { const ms = toTimestampMs(h.resolvedAt); return ms !== null ? new Date(ms).toLocaleDateString() : 'Just now'; })()}
                                                    </p>
                                                </div>
                                            </div>
                                            <div style={{ fontSize: '0.65rem', fontWeight: '650', color: h.status === 'approved' ? '#10b981' : '#dc2626' }}>
                                                {h.status === 'approved' ? '+ RECOVERY' : '- DENIED'}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </motion.div>
                    );
                })()}

                {/* ══════════════ SEARCHES TAB ══════════════ */}
                {tab === 'searches' && (
                    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
                        style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                        <div className="soft-card" style={{ padding: '1.25rem', borderRadius: '16px' }}>
                            <SectionTitle><Search size={16} /> User Search Logs</SectionTitle>
                            
                            <div style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                {processedSearchLogs.length === 0 ? (
                                    <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)', fontWeight: '600' }}>
                                        No search logs found.
                                    </div>
                                ) : processedSearchLogs.map((log) => (
                                    <div key={log.id} style={{
                                        padding: '0.85rem 1rem', background: '#fff', border: '1px solid rgba(0,0,0,0.05)',
                                        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                                        borderRadius: '12px'
                                    }}>
                                        <div>
                                            <p style={{ fontSize: '0.9rem', fontWeight: '600', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                                "{log.query}"
                                                {log.count > 1 && (
                                                    <span style={{ fontSize: '0.6rem', background: 'var(--primary)', color: '#fff', padding: '0.1rem 0.4rem', borderRadius: '50px', fontWeight: '700' }}>
                                                        {log.count}x
                                                    </span>
                                                )}
                                            </p>
                                            <p style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: '450', marginTop: '0.15rem' }}>
                                                Last by {log.lastUser || 'Anonymous'} • {(() => { const ms = toTimestampMs(log.lastSearched); return ms !== null ? new Date(ms).toLocaleString() : 'Just now'; })()}
                                            </p>
                                        </div>
                                        <div style={{ background: 'var(--bg-main)', padding: '0.3rem 0.6rem', fontSize: '0.6rem', fontWeight: '650', color: 'var(--primary)', letterSpacing: '0.5px', borderRadius: '6px' }}>
                                            {log.lastUserId === 'anonymous' ? 'GUEST' : 'USER'}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </motion.div>
                )}

                {/* ══════════════ BROADCAST TAB ══════════════ */}
                {tab === 'broadcast' && (
                    <motion.div className="admin-broadcast-page" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
                        style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>

                        {/* KPIs will be integrated into the columns below */}

                        <div ref={pulseComposerRef} className="admin-broadcast-grid" style={{ gap: '1.25rem' }}>
                            {/* Column 1: Visual Presets */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                                {/* Audience KPI */}
                                <div className="soft-card" style={{ padding: '0.85rem 1rem', display: 'flex', alignItems: 'center', gap: '0.75rem', borderRadius: '14px' }}>
                                    <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: SOFT_UI.accent, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 4px 10px rgba(0,0,0,0.1)' }}>
                                        <Users size={18} strokeWidth={2.5} color="#fff" />
                                    </div>
                                    <div style={{ minWidth: 0 }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                            <p style={{ fontSize: '0.55rem', fontWeight: '600', color: SOFT_UI.muted, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Audience</p>
                                            {editingScheduledId && <span style={{ fontSize: '0.45rem', padding: '0.05rem 0.3rem', background: '#f59e0b', color: '#fff', borderRadius: '4px', fontWeight: '650' }}>EDITING MODE</span>}
                                        </div>
                                        <p style={{ fontSize: '0.85rem', fontWeight: '700', color: SOFT_UI.text, lineHeight: 1 }}>
                                            {broadcastTarget === 'all' ? users.length :
                                                broadcastTarget === 'verified' ? users.filter(u => u.verified).length :
                                                    users.filter(u => { const ms = toTimestampMs(u.createdAt); return ms !== null && (Date.now() - ms) < 604800000; }).length}
                                            <span style={{ fontSize: '0.65rem', color: SOFT_UI.muted, marginLeft: '0.2rem', fontWeight: '500' }}>Members</span>
                                        </p>
                                    </div>
                                </div>

                                <div className="soft-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1.25rem', border: '1px solid rgba(0,0,0,0.02)', borderRadius: '16px' }}>
                                    <div>
                                        <label style={{ ...labelStyle, fontSize: '0.6rem', marginBottom: '0.5rem', display: 'block' }}>Quick Templates</label>
                                        <div className="bc-templates-grid">
                                            {BROADCAST_TEMPLATES.map((t, idx) => (
                                                <button key={idx} onClick={() => {
                                                    setBroadcastMsg(t.msg); setBroadcastType(t.type);
                                                    if (t.icon) setBroadcastIcon(t.icon); if (t.theme) setBroadcastTheme(t.theme);
                                                    if (t.link) setBroadcastLink(t.link);
                                                }} className="soft-card bc-template-btn" style={{ borderRadius: '8px', fontWeight: '550' }}>
                                                    {t.label}
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    <div>
                                        <label style={{ ...labelStyle, fontSize: '0.6rem', marginBottom: '0.4rem', display: 'block' }}>Visual Theme</label>
                                        <div className="bc-theme-grid">
                                            {Object.entries(THEMES).map(([id, theme]) => (
                                                <button key={id} onClick={() => setBroadcastTheme(id)} title={theme.name}
                                                    className="bc-theme-swatch"
                                                    style={{ background: theme.primary, borderRadius: '8px', border: broadcastTheme === id ? '2px solid #fff' : 'none', boxShadow: broadcastTheme === id ? '0 0 8px ' + theme.primary + '66' : 'none' }}
                                                />
                                            ))}
                                        </div>
                                    </div>

                                    <div>
                                        <label style={{ ...labelStyle, fontSize: '0.6rem', marginBottom: '0.4rem', display: 'block' }}>Message Icon</label>
                                        <div className="bc-icon-grid">
                                            {Object.entries(ICON_MAP).map(([name, Icon]) => (
                                                <button key={name} onClick={() => setBroadcastIcon(name)}
                                                    className="bc-icon-btn"
                                                    style={{ borderRadius: '8px', background: broadcastIcon === name ? SOFT_UI.accent : 'transparent', color: broadcastIcon === name ? '#fff' : SOFT_UI.muted }}
                                                >
                                                    <Icon size={13} />
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Column 2: Content & Distribution */}
                            <div className="soft-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem', border: '1px solid rgba(0,0,0,0.02)', borderRadius: '16px' }}>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                                    <div>
                                        <label style={{ ...labelStyle, fontSize: '0.6rem', marginBottom: '0.4rem', display: 'block' }}>Pulse Target</label>
                                        <AdminSelect value={broadcastTarget} onChange={setBroadcastTarget} options={[{ id: 'all', label: `Everyone` }, { id: 'verified', label: `Verified` }, { id: 'new', label: `New Users` }]} icon={Users} width="100%" style={{ borderRadius: '12px' }} />
                                    </div>
                                    <div>
                                        <label style={{ ...labelStyle, fontSize: '0.6rem', marginBottom: '0.4rem', display: 'block' }}>Priority</label>
                                        <div style={{ display: 'flex', gap: '0.3rem', background: '#fff', padding: '0.3rem', borderRadius: '8px', boxShadow: SOFT_UI.recessed }}>
                                            {['standard', 'priority', 'critical'].map(p => (
                                                <button key={p} onClick={() => setBroadcastPriority(p)} style={{ flex: 1, height: '24px', borderRadius: '6px', fontSize: '0.55rem', fontWeight: '650', textTransform: 'uppercase', border: 'none', background: broadcastPriority === p ? (p === 'critical' ? '#ef4444' : p === 'priority' ? SOFT_UI.accent : SOFT_UI.text) : 'transparent', color: broadcastPriority === p ? '#fff' : SOFT_UI.muted, cursor: 'pointer' }}>
                                                    {p[0]}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                </div>

                                <div>
                                    <label style={{ ...labelStyle, fontSize: '0.6rem', marginBottom: '0.4rem', display: 'block' }}>Media (Optional)</label>
                                    <input type="text" placeholder="Image URL..." value={broadcastImage} onChange={e => setBroadcastImage(e.target.value)} style={{ width: '100%', height: '36px', background: '#fff', border: 'none', borderRadius: '10px', padding: '0 0.75rem', fontSize: '0.75rem', color: SOFT_UI.text, fontWeight: '500', boxShadow: SOFT_UI.recessed, outline: 'none' }} />
                                </div>

                                <div>
                                    <label style={{ ...labelStyle, fontSize: '0.6rem', marginBottom: '0.4rem', display: 'block' }}>Message Content</label>
                                    <textarea value={broadcastMsg} onChange={e => setBroadcastMsg(e.target.value)} placeholder="Broadcast message..." style={{ width: '100%', minHeight: '120px', background: '#fff', border: 'none', borderRadius: '12px', padding: '1rem', fontSize: '0.85rem', color: SOFT_UI.text, fontWeight: '500', boxShadow: SOFT_UI.recessed, outline: 'none', resize: 'none' }} />
                                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.2rem' }}>
                                        <span style={{ fontSize: '0.55rem', fontWeight: '650', color: broadcastMsg.length > 250 ? '#ef4444' : SOFT_UI.muted }}>{broadcastMsg.length} / 250</span>
                                    </div>
                                </div>

                                <div>
                                    <label style={{ ...labelStyle, fontSize: '0.6rem', marginBottom: '0.4rem', display: 'block' }}>Action Link (Destination)</label>
                                    <AdminSelect 
                                        value={broadcastLink} 
                                        onChange={setBroadcastLink}
                                        options={[
                                            { id: '', label: 'None (No Link)' },
                                            { id: '/', label: 'Home Page' },
                                            { id: '/upload', label: 'Upload Notes' },
                                            { id: '/profile', label: 'User Profile' },
                                            { id: '/leaderboard', label: 'Leaderboard' },
                                            { id: '/notifications', label: 'Notifications' },
                                            { id: '/messages', label: 'Messages' },
                                            { id: '/credits', label: 'Manage Credits' },
                                            { id: '/settings', label: 'Settings' },
                                            { id: '/support', label: 'Support Center' },
                                            { id: '/privacy', label: 'Privacy Policy' },
                                            { id: '/guidelines', label: 'Community Guidelines' },
                                        ]}
                                        icon={Globe}
                                        width="100%"
                                        style={{ borderRadius: '12px' }}
                                    />
                                </div>

                                <div>
                                    <label style={{ ...labelStyle, fontSize: '0.6rem', marginBottom: '0.4rem', display: 'block' }}>Pre-Schedule Release (Optional)</label>
                                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                                        <input 
                                            type="datetime-local" 
                                            value={pulseScheduledDate} 
                                            onChange={e => setPulseScheduledDate(e.target.value)} 
                                            style={{ 
                                                flex: 1, height: '36px', background: '#fff', border: 'none', borderRadius: '10px', 
                                                padding: '0 0.75rem', fontSize: '0.75rem', color: SOFT_UI.text, fontWeight: '500', 
                                                boxShadow: SOFT_UI.recessed, outline: 'none' 
                                            }} 
                                        />
                                        <button 
                                            onClick={() => setPulseScheduledDate('')}
                                            style={{ height: '36px', padding: '0 0.85rem', background: '#f1f5f9', border: 'none', cursor: 'pointer', fontSize: '0.62rem', fontWeight: '650', borderRadius: '10px' }}
                                        >
                                            RESET
                                        </button>
                                    </div>
                                </div>

                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                                    <button onClick={() => handleGlobalBroadcast(true)} disabled={broadcasting || !broadcastMsg.trim()}
                                        className="btn-pill" style={{ height: '42px', fontSize: '0.75rem', width: '100%', fontWeight: '650', background: '#1e293b', color: '#fff', borderRadius: '12px' }}>
                                        {broadcasting ? <ButtonLoader /> : <Send size={14} />} {editingScheduledId ? 'SEND NOW' : 'SEND NOW'}
                                    </button>
                                    <button onClick={() => handleGlobalBroadcast(false)} disabled={broadcasting || !broadcastMsg.trim() || !pulseScheduledDate}
                                        className="btn-pill" style={{ height: '42px', fontSize: '0.75rem', width: '100%', fontWeight: '650', background: pulseScheduledDate ? SOFT_UI.accent : '#cbd5e1', color: '#fff', borderRadius: '12px' }}>
                                        <Clock size={14} /> {editingScheduledId ? 'UPDATE SCHEDULE' : 'SCHEDULE PULSE'}
                                    </button>
                                </div>
                            </div>

                            {/* Live Preview Panel */}
                            <div className="admin-preview-sticky" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                {/* Compact Last Pulse KPI */}
                                <div className="soft-card" style={{ padding: '0.85rem 1rem', display: 'flex', alignItems: 'center', gap: '0.75rem', borderRadius: '14px' }}>
                                    <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: SOFT_UI.secondary, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 4px 10px rgba(0,0,0,0.1)' }}>
                                        <History size={17} strokeWidth={2.5} color="#fff" />
                                    </div>
                                    <div style={{ minWidth: 0 }}>
                                        <p style={{ fontSize: '0.55rem', fontWeight: '600', color: SOFT_UI.muted, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Last Pulse</p>
                                        <p style={{ fontSize: '0.85rem', fontWeight: '700', color: SOFT_UI.text, lineHeight: 1 }}>
                                            {(() => { const ms = toTimestampMs(broadcastHistory[0]?.sentAt); return ms !== null ? new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'Standby'; })()}
                                        </p>
                                    </div>
                                </div>

                                {/* Preview Panel */}
                                <div>
                                    <div style={{ marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                        <div style={{ width: '8px', height: '8px', background: SOFT_UI.accent, borderRadius: '50%', boxShadow: '0 0 8px rgba(0,0,0,0.1)' }} />
                                        <span style={{ fontSize: '0.62rem', fontWeight: '650', color: SOFT_UI.text, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Preview Monitor</span>
                                    </div>
                                    <div style={{
                                        background: '#fff', borderRadius: '16px', overflow: 'hidden',
                                        boxShadow: SOFT_UI.elevation, border: '1px solid rgba(0,0,0,0.03)'
                                    }}>
                                        {/* Header */}
                                        <div style={{ padding: '0.85rem 1rem', background: THEMES[broadcastTheme]?.bg, borderBottom: '1px solid ' + THEMES[broadcastTheme]?.border, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                                <div style={{ width: '32px', height: '32px', borderRadius: '10px', background: THEMES[broadcastTheme]?.primary, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 4px 10px rgba(0,0,0,0.1)' }}>
                                                    {React.createElement(ICON_MAP[broadcastIcon] || Bell, { size: 16, strokeWidth: 2.5, color: '#fff' })}
                                                </div>
                                                <div>
                                                    <span style={{ fontSize: '0.75rem', fontWeight: '650', color: THEMES[broadcastTheme]?.primary, display: 'block', lineHeight: 1.1 }}>
                                                        {broadcastType === 'alert' ? 'System Alert' : broadcastType === 'promo' ? 'Special Gift' : 'System Update'}
                                                    </span>
                                                </div>
                                            </div>
                                            {broadcastPriority !== 'standard' && (
                                                <div style={{ fontSize: '0.5rem', fontWeight: '650', color: '#fff', background: broadcastPriority === 'critical' ? '#ef4444' : (broadcastPriority === 'priority' ? SOFT_UI.accent : SOFT_UI.text), padding: '0.25rem 0.5rem', borderRadius: '6px', textTransform: 'uppercase' }}>{broadcastPriority[0]}</div>
                                            )}
                                        </div>

                                        {/* Body */}
                                        <div style={{ padding: '1rem' }}>
                                            {broadcastImage && (
                                                <div style={{ width: '100%', height: '110px', borderRadius: '12px', overflow: 'hidden', marginBottom: '0.85rem', boxShadow: SOFT_UI.recessed }}>
                                                    <img src={broadcastImage} alt={broadcastMsg ? `Broadcast: ${broadcastMsg.slice(0, 30)}...` : "Broadcast image preview"} style={{ width: '100%', height: '100%', objectFit: 'cover' }} onError={e => e.target.style.display = 'none'} loading="lazy" />
                                                </div>
                                            )}
                                            <p style={{ fontSize: '0.825rem', color: SOFT_UI.text, lineHeight: 1.5, fontWeight: '450', whiteSpace: 'pre-wrap' }}>{broadcastMsg || 'Broadcast standby...'}</p>
                                            {broadcastLink && (
                                                <div style={{ marginTop: '0.85rem', padding: '0.6rem', borderRadius: '10px', background: THEMES[broadcastTheme]?.bg, border: '1px solid ' + THEMES[broadcastTheme]?.border, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem' }}>
                                                    <span style={{ fontSize: '0.62rem', fontWeight: '650', color: THEMES[broadcastTheme]?.primary }}>DETAILS</span>
                                                    <ChevronRight size={12} color={THEMES[broadcastTheme]?.primary} strokeWidth={3} />
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>


                        {/* Global Modal Broadcast Section */}
                        <div className="soft-card" style={{ padding: '1.5rem', border: '1px solid rgba(16,185,129,0.25)', background: 'rgba(16,185,129,0.01)', borderRadius: '16px', boxShadow: SOFT_UI.elevation }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
                                <div>
                                    <SectionTitle style={{ color: '#10b981', marginBottom: '0.25rem' }}>
                                        <Sparkles size={18} /> Global Modal Pop-up
                                    </SectionTitle>
                                    <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: '500' }}>
                                        Configure a high-priority premium pop-up modal displayed to all users.
                                    </p>
                                </div>
                                
                                {/* Real-time Status Badge */}
                                {(() => {
                                    const b = siteConfig.broadcast;
                                    if (!b || !b.active) return <span style={{ fontSize: '0.65rem', fontWeight: '650', color: '#64748b', background: '#e2e8f0', padding: '0.35rem 0.75rem', borderRadius: '100px', display: 'inline-flex', alignItems: 'center', gap: '0.3rem', letterSpacing: '0.5px' }}>🔴 DISABLED</span>;
                                    const now = Date.now();
                                    if (b.expiresAt && now > b.expiresAt) return <span style={{ fontSize: '0.65rem', fontWeight: '650', color: '#ef4444', background: '#fee2e2', padding: '0.35rem 0.75rem', borderRadius: '100px', display: 'inline-flex', alignItems: 'center', gap: '0.3rem', letterSpacing: '0.5px' }}>⚪ EXPIRED</span>;
                                    if (b.scheduledTime && now < b.scheduledTime) return <span style={{ fontSize: '0.65rem', fontWeight: '650', color: '#f59e0b', background: '#fef3c7', padding: '0.35rem 0.75rem', borderRadius: '100px', display: 'inline-flex', alignItems: 'center', gap: '0.3rem', letterSpacing: '0.5px' }}>🟡 SCHEDULED</span>;
                                    return <span style={{ fontSize: '0.65rem', fontWeight: '650', color: '#10b981', background: '#d1fae5', padding: '0.35rem 0.75rem', borderRadius: '100px', display: 'inline-flex', alignItems: 'center', gap: '0.3rem', letterSpacing: '0.5px' }}>🟢 LIVE & ACTIVE</span>;
                                })()}
                            </div>

                            {/* Main Content Layout Grid */}
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.25rem', marginBottom: '1.25rem' }}>
                                
                                {/* Left Side: Text Inputs */}
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                                        <div>
                                            <label style={labelStyle}>Modal Title</label>
                                            <input type="text" className="soft-input" style={{ ...inpStyle, borderRadius: '10px' }}
                                                placeholder="e.g., Scheduled Maintenance"
                                                value={siteConfig.broadcast?.title || ''}
                                                onChange={e => setSiteConfig(p => ({ ...p, broadcast: { ...p.broadcast, title: e.target.value } }))} />
                                        </div>
                                        <div>
                                            <label style={labelStyle}>Button Text</label>
                                            <input type="text" className="soft-input" style={{ ...inpStyle, borderRadius: '10px' }}
                                                placeholder="e.g., Got it"
                                                value={siteConfig.broadcast?.buttonText || ''}
                                                onChange={e => setSiteConfig(p => ({ ...p, broadcast: { ...p.broadcast, buttonText: e.target.value } }))} />
                                        </div>
                                    </div>
                                    <div>
                                        <label style={labelStyle}>Modal Message</label>
                                        <textarea className="soft-input" style={{ ...inpStyle, height: '110px', paddingTop: '0.75rem', resize: 'none', borderRadius: '10px' }}
                                            placeholder="Write the message that will be shown inside the pop-up modal..."
                                            value={siteConfig.broadcast?.message || ''}
                                            onChange={e => setSiteConfig(p => ({ ...p, broadcast: { ...p.broadcast, message: e.target.value } }))} />
                                    </div>
                                </div>

                                {/* Right Side: Actions, Scheduling & Configuration */}
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                    <div>
                                        <label style={labelStyle}>Action Link (Destination)</label>
                                        <AdminSelect 
                                            value={siteConfig.broadcast?.buttonLink || ''} 
                                            onChange={(val) => setSiteConfig(p => ({ ...p, broadcast: { ...p.broadcast, buttonLink: val } }))}
                                            options={[
                                                { id: '', label: 'None (No Link)' },
                                                { id: '/', label: 'Home Page' },
                                                { id: '/upload', label: 'Upload Notes' },
                                                { id: '/profile', label: 'User Profile' },
                                                { id: '/leaderboard', label: 'Leaderboard' },
                                                { id: '/notifications', label: 'Notifications' },
                                                { id: '/messages', label: 'Messages' },
                                                { id: '/credits', label: 'Manage Credits' },
                                                { id: '/settings', label: 'Settings' },
                                                { id: '/support', label: 'Support Center' },
                                                { id: '/privacy', label: 'Privacy Policy' },
                                                { id: '/guidelines', label: 'Community Guidelines' },
                                            ]}
                                            icon={Globe}
                                            width="100%"
                                            style={{ borderRadius: '10px' }}
                                        />
                                    </div>

                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                                        <div>
                                            <label style={labelStyle}>Pre-Schedule Launch</label>
                                            <input 
                                                type="datetime-local" 
                                                className="soft-input" 
                                                style={{ ...inpStyle, height: '42px', borderRadius: '10px', fontSize: '0.75rem' }}
                                                value={siteConfig.broadcast?.scheduledTime ? new Date(siteConfig.broadcast.scheduledTime - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : ''}
                                                onChange={e => setSiteConfig(p => ({ ...p, broadcast: { ...p.broadcast, scheduledTime: e.target.value ? new Date(e.target.value).getTime() : null } }))} 
                                            />
                                        </div>
                                        <div>
                                            <label style={labelStyle}>Modal Expiration (End Time)</label>
                                            <input 
                                                type="datetime-local" 
                                                className="soft-input" 
                                                style={{ ...inpStyle, height: '42px', borderRadius: '10px', fontSize: '0.75rem' }}
                                                value={siteConfig.broadcast?.expiresAt ? new Date(siteConfig.broadcast.expiresAt - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : ''}
                                                onChange={e => setSiteConfig(p => ({ ...p, broadcast: { ...p.broadcast, expiresAt: e.target.value ? new Date(e.target.value).getTime() : null } }))} 
                                            />
                                        </div>
                                    </div>

                                </div>
                            </div>

                            {/* Actions Button Grid - Balanced, Intuitive & Symmetrical */}
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '1rem', marginTop: '1.5rem' }}>
                                <button 
                                    onClick={() => setShowModalPreview(true)}
                                    style={{ 
                                        height: '46px', background: '#1a1a1a', color: '#fff', fontWeight: '650', borderRadius: '12px', border: 'none', cursor: 'pointer',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', fontSize: '0.78rem', boxShadow: '0 4px 12px rgba(0,0,0,0.1)', transition: 'transform 0.1s'
                                    }}
                                >
                                    <Eye size={16} /> PREVIEW MODAL
                                </button>
                                
                                <button 
                                    onClick={handlePushLive} 
                                    disabled={saving} 
                                    style={{ 
                                        height: '46px', background: '#10b981', color: '#fff', fontWeight: '650', borderRadius: '12px', border: 'none', cursor: 'pointer',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', fontSize: '0.78rem', boxShadow: '0 4px 12px rgba(16,185,129,0.2)', transition: 'transform 0.1s'
                                    }}
                                >
                                    <Send size={16} /> PUSH LIVE NOW
                                </button>

                                <button 
                                    onClick={handleScheduleLaunch} 
                                    disabled={saving} 
                                    style={{ 
                                        height: '46px', background: '#4f46e5', color: '#fff', fontWeight: '650', borderRadius: '12px', border: 'none', cursor: 'pointer',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', fontSize: '0.78rem', boxShadow: '0 4px 12px rgba(79,70,229,0.2)', transition: 'transform 0.1s'
                                    }}
                                >
                                    <Clock size={16} /> SCHEDULE LAUNCH
                                </button>

                                <button 
                                    onClick={handleClearGlobalModal}
                                    disabled={saving}
                                    style={{ 
                                        height: '46px', background: '#ef4444', color: '#fff', fontWeight: '650', borderRadius: '12px', border: 'none', cursor: 'pointer',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', fontSize: '0.78rem', boxShadow: '0 4px 12px rgba(239,68,68,0.2)', transition: 'transform 0.1s'
                                    }}
                                >
                                    <Trash2 size={16} /> REMOVE / DISABLE
                                </button>
                            </div>
                        </div>

                        {/* ── Broadcast History (Transmission Logs) ── */}
                        <div className="soft-card" style={{ padding: '1.25rem', marginTop: '1.5rem', border: '1px solid rgba(0,0,0,0.02)', borderRadius: '16px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '1rem' }}>
                                <SectionTitle style={{ fontSize: '0.85rem', marginBottom: 0 }}>
                                    <History size={16} strokeWidth={2.5} /> TRANSMISSION LOGS
                                </SectionTitle>
                                <div style={{ display: 'flex', gap: '0.3rem', background: 'var(--bg-main)', padding: '0.25rem', borderRadius: '10px', boxShadow: SOFT_UI.recessed }}>
                                    {['all', 'notif', 'modal', 'scheduled'].map(f => (
                                        <button 
                                            key={f} 
                                            onClick={() => setLogFilter(f)}
                                            style={{ 
                                                padding: '0.3rem 0.75rem', borderRadius: '8px', fontSize: '0.6rem', fontWeight: '650', 
                                                textTransform: 'uppercase', cursor: 'pointer', border: 'none',
                                                background: logFilter === f ? SOFT_UI.accent : 'transparent',
                                                color: logFilter === f ? '#fff' : SOFT_UI.muted,
                                                transition: 'all 0.2s'
                                            }}
                                        >
                                            {f === 'notif' ? 'Pulses' : f === 'modal' ? 'Modals' : f === 'scheduled' ? 'Scheduled' : 'All'}
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <div className="admin-log-grid">
                                {(() => {
                                    let processedLogs = [];
                                    
                                    if (logFilter === 'scheduled') {
                                        processedLogs = scheduledBroadcasts;
                                    } else {
                                        processedLogs = broadcastHistory.filter(h => {
                                            if (logFilter === 'all') return true;
                                            if (logFilter === 'modal') return h.isModal;
                                            return !h.isModal;
                                        });
                                    }

                                    if (processedLogs.length === 0) {
                                        return (
                                            <div style={{ padding: '2rem', textAlign: 'center', color: SOFT_UI.muted, fontSize: '0.8rem', background: '#fff', borderRadius: '14px', boxShadow: SOFT_UI.recessed, gridColumn: '1 / -1', fontWeight: '500' }}>
                                                No {logFilter === 'scheduled' ? 'upcoming' : 'previous'} records found.
                                            </div>
                                        );
                                    }

                                    return processedLogs.map((h, i) => (
                                    <div key={h.id || i} style={{
                                        padding: '0.85rem 1rem', borderRadius: '12px', background: logFilter === 'scheduled' ? 'rgba(99,102,241,0.03)' : '#fff',
                                        display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem',
                                        boxShadow: '0 2px 8px rgba(0,0,0,0.02)', border: logFilter === 'scheduled' ? '1px solid rgba(99,102,241,0.1)' : '1px solid #f0f0f0',
                                        minWidth: 0
                                    }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flex: 1, minWidth: 0 }}>
                                            <div style={{
                                                width: '32px', height: '32px', borderRadius: '8px',
                                                background: THEMES[h.theme]?.primary || THEMES.indigo.primary, color: '#fff',
                                                display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                                            }}>
                                                {React.createElement(ICON_MAP[h.icon] || Bell, { size: 14, strokeWidth: 2.5, color: '#fff' })}
                                            </div>
                                            <div style={{ minWidth: 0 }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                                    <p style={{ fontSize: '0.75rem', fontWeight: '600', color: SOFT_UI.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{h.message}</p>
                                                    {logFilter === 'scheduled' && (
                                                        <span style={{ 
                                                            fontSize: '0.45rem', fontWeight: '650', 
                                                            color: h.scheduledTime <= Date.now() ? '#10b981' : SOFT_UI.accent, 
                                                            border: '1px solid currentColor', padding: '0.05rem 0.25rem', borderRadius: '4px' 
                                                        }}>
                                                            {h.scheduledTime <= Date.now() ? 'LIVE' : 'UPCOMING'}
                                                        </span>
                                                    )}
                                                </div>
                                                <p style={{ fontSize: '0.62rem', fontWeight: '450', color: SOFT_UI.muted }}>
                                                    {logFilter === 'scheduled' ? `Auto-release: ${new Date(h.scheduledTime).toLocaleString()}` : `${h.audienceCount} Reached • ${(() => { const ms = toTimestampMs(h.sentAt); return ms !== null ? new Date(ms).toLocaleDateString() : 'Just now'; })()}`}
                                                </p>
                                            </div>
                                        </div>
                                        <div style={{ display: 'flex', gap: '0.2rem' }}>
                                            {logFilter === 'scheduled' && (
                                                <button
                                                    onClick={() => handleEditScheduled(h)}
                                                    style={{
                                                        padding: '0.5rem', background: 'transparent', border: 'none',
                                                        color: SOFT_UI.muted, cursor: 'pointer', opacity: 0.6,
                                                        transition: 'all 0.2s', borderRadius: '6px'
                                                    }}
                                                    onMouseOver={e => e.currentTarget.style.color = SOFT_UI.accent}
                                                    onMouseOut={e => e.currentTarget.style.color = SOFT_UI.muted}
                                                >
                                                    <Edit2 size={13} />
                                                </button>
                                            )}
                                            <button
                                                onClick={async () => {
                                                    if (logFilter === 'scheduled') {
                                                        try {
                                                            await deleteDoc(doc(db, 'scheduled_broadcasts', h.id));
                                                            showToast('Scheduled broadcast canceled.', 'success');
                                                        } catch { showToast('Action failed.', 'error'); }
                                                    } else {
                                                        handleDeleteBroadcast(h.id);
                                                    }
                                                }}
                                                style={{
                                                    padding: '0.5rem', background: 'transparent', border: 'none',
                                                    color: SOFT_UI.muted, cursor: 'pointer', opacity: 0.6,
                                                    transition: 'all 0.2s', borderRadius: '6px'
                                                }}
                                                onMouseOver={e => e.currentTarget.style.color = '#ef4444'}
                                                onMouseOut={e => e.currentTarget.style.color = SOFT_UI.muted}
                                            >
                                                <Trash2 size={13} />
                                            </button>
                                        </div>
                                    </div>
                                ));
                            })()}
                            </div>
                        </div>
                    </motion.div>
                )}

                {/* ══════════════ CUSTOMIZE TAB ══════════════ */}
                {tab === 'customize' && (
                    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
                        className="admin-customize-page"
                        style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>

                        <div className="admin-broadcast-grid">
                            {/* Column 1: Identity & SEO */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>

                                <div className="soft-card" style={{ padding: '1.25rem', border: '1px solid rgba(0,0,0,0.02)', borderRadius: '16px' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
                                        <p style={{ fontSize: '0.65rem', fontWeight: '650', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px' }}>1. Site Identity &amp; SEO</p>
                                        <button
                                            onClick={() => setResetConfirm('seo')}
                                            className="soft-card"
                                            style={{ padding: '0.3rem 0.75rem', fontSize: '0.55rem', fontWeight: '600', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.35rem', background: 'var(--bg-main)', border: 'none', cursor: 'pointer', whiteSpace: 'nowrap', borderRadius: '8px' }}
                                        >
                                            <RefreshCw size={10} /> Reset
                                        </button>
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                        <div>
                                            <label style={labelStyle}>Platform Title</label>
                                            <input type="text" className="soft-input" style={inpStyle} placeholder="Noteground"
                                                value={siteConfig.siteName}
                                                onChange={e => setSiteConfig(p => ({ ...p, siteName: e.target.value }))} />
                                        </div>
                                        <div>
                                            <label style={labelStyle}>Branding Tagline</label>
                                            <input type="text" className="soft-input" style={inpStyle} placeholder="FIND, UPLOAD & EDIT STUDY PDFS."
                                                value={siteConfig.brandingTagline}
                                                onChange={e => setSiteConfig(p => ({ ...p, brandingTagline: e.target.value.toUpperCase() }))} />
                                        </div>
                                        <div>
                                            <label style={labelStyle}>Hero Title</label>
                                            <input type="text" className="soft-input" style={inpStyle} placeholder="Find & Share Academic Notes."
                                                value={siteConfig.heroTitle}
                                                onChange={e => setSiteConfig(p => ({ ...p, heroTitle: e.target.value }))} />
                                        </div>
                                        <div>
                                            <label style={labelStyle}>Hero Subtitle</label>
                                            <input type="text" className="soft-input" style={inpStyle} placeholder="Search student-shared PDFs, upload notes to earn credits, or use PDF tools."
                                                value={siteConfig.heroSubtitle}
                                                onChange={e => setSiteConfig(p => ({ ...p, heroSubtitle: e.target.value }))} />
                                        </div>
                                        <div>
                                            <label style={labelStyle}>Meta Description (SEO)</label>
                                            <textarea className="soft-input" style={{ ...inpStyle, height: '80px', paddingTop: '0.75rem', resize: 'none' }}
                                                placeholder="Share and download academic notes for free."
                                                value={siteConfig.metaDescription}
                                                onChange={e => setSiteConfig(p => ({ ...p, metaDescription: e.target.value }))} />
                                        </div>
                                    </div>
                                </div>

                            </div>

                            {/* Column 2: Design & Subjects */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                                {/* Design System */}
                                <div className="soft-card" style={{ padding: '1.25rem', border: '1px solid rgba(0,0,0,0.02)', borderRadius: '16px' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
                                        <p style={{ fontSize: '0.65rem', fontWeight: '650', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px' }}>2. Global Design System</p>
                                        <button
                                            onClick={() => setResetConfirm('design')}
                                            className="soft-card"
                                            style={{ padding: '0.3rem 0.75rem', fontSize: '0.55rem', fontWeight: '600', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.35rem', background: 'var(--bg-main)', border: 'none', cursor: 'pointer', whiteSpace: 'nowrap', borderRadius: '8px' }}
                                        >
                                            <RefreshCw size={10} /> Reset
                                        </button>
                                    </div>

                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1.5rem', marginBottom: '1.5rem' }}>
                                        <div>
                                            <label style={labelStyle}>Theme Colors</label>
                                            <div style={{ display: 'flex', gap: '0.5rem' }}>
                                                {['primaryColor', 'accentColor', 'bgColor'].map(key => (
                                                    <div key={key} style={{ position: 'relative', flex: 1 }}>
                                                        <input type="color" value={siteConfig[key]}
                                                            onChange={e => setSiteConfig(p => ({ ...p, [key]: e.target.value }))}
                                                            style={{ position: 'absolute', opacity: 0, width: '100%', height: '100%', cursor: 'pointer' }} />
                                                        <div style={{ height: '36px', background: siteConfig[key], borderRadius: '8px', border: '2px solid #fff', boxShadow: '0 2px 5px rgba(0,0,0,0.1)' }} />
                                                    </div>
                                                ))}
                                            </div>
                                            <p style={{ fontSize: '0.55rem', color: 'var(--text-muted)', marginTop: '4px', textAlign: 'center', fontWeight: '600' }}>Primary / Accent / Background</p>
                                        </div>
                                        <div>
                                            <label style={labelStyle}>Global Typography</label>
                                            <div style={{ position: 'relative' }}>
                                                <button
                                                    onClick={() => setShowFontDropdown(!showFontDropdown)}
                                                    className="soft-input"
                                                    style={{ ...inpStyle, height: '42.5px', paddingLeft: '0.8rem', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', textAlign: 'left', borderRadius: '12px' }}
                                                >
                                                    <span style={{ fontSize: '0.8rem', fontWeight: '600' }}>
                                                        {[
                                                            { value: "'Outfit', sans-serif", label: "Outfit (Default Modern)" },
                                                            { value: "'Inter', sans-serif", label: "Inter (Clean UI)" },
                                                            { value: "'Roboto', sans-serif", label: "Roboto (Structured)" },
                                                            { value: "'Poppins', sans-serif", label: "Poppins (Friendly)" }
                                                        ].find(f => f.value === siteConfig.fontFamily)?.label || "Select Font"}
                                                    </span>
                                                    <ChevronDown size={14} color="var(--text-muted)" style={{ transition: '0.3s', transform: showFontDropdown ? 'rotate(180deg)' : 'none' }} />
                                                </button>
                                                <AnimatePresence>
                                                    {showFontDropdown && (
                                                        <motion.div
                                                            initial={{ opacity: 0, scale: 0.92, transformOrigin: 'top center' }}
                                                            animate={{ opacity: 1, scale: 1 }}
                                                            exit={{ opacity: 0, scale: 0.92 }}
                                                            style={{
                                                                position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 100,
                                                                marginTop: '0.5rem', background: 'rgba(255,255,255,0.95)', borderRadius: '14px',
                                                                boxShadow: '0 10px 30px rgba(0,0,0,0.1)', overflow: 'hidden', padding: '0.4rem',
                                                                backdropFilter: 'blur(10px)', border: '1px solid rgba(255,255,255,0.5)'
                                                            }}
                                                        >
                                                            {[
                                                                { value: "'Outfit', sans-serif", label: "Outfit (Default Modern)" },
                                                                { value: "'Inter', sans-serif", label: "Inter (Clean UI)" },
                                                                { value: "'Roboto', sans-serif", label: "Roboto (Structured)" },
                                                                { value: "'Poppins', sans-serif", label: "Poppins (Friendly)" }
                                                            ].map(f => (
                                                                <div
                                                                    key={f.value}
                                                                    onClick={() => {
                                                                        setSiteConfig(p => ({ ...p, fontFamily: f.value }));
                                                                        setShowFontDropdown(false);
                                                                    }}
                                                                    style={{
                                                                        padding: '0.6rem 0.8rem', borderRadius: '8px', fontSize: '0.78rem',
                                                                        fontWeight: siteConfig.fontFamily === f.value ? '650' : '500',
                                                                        color: siteConfig.fontFamily === f.value ? 'var(--primary)' : 'var(--text-main)',
                                                                        background: siteConfig.fontFamily === f.value ? 'rgba(99,102,241,0.05)' : 'transparent',
                                                                        cursor: 'pointer', transition: 'all 0.2s'
                                                                    }}
                                                                    onMouseEnter={e => e.currentTarget.style.background = 'rgba(0,0,0,0.02)'}
                                                                    onMouseLeave={e => e.currentTarget.style.background = siteConfig.fontFamily === f.value ? 'rgba(99,102,241,0.05)' : 'transparent'}
                                                                >
                                                                    {f.label}
                                                                </div>
                                                            ))}
                                                        </motion.div>
                                                    )}
                                                </AnimatePresence>
                                            </div>

                                        </div>
                                    </div>

                                {/* Subject Manager */}
                                <div className="soft-card" style={{ padding: '1.25rem', border: '1px solid rgba(0,0,0,0.02)', borderRadius: '16px' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
                                        <p style={{ fontSize: '0.65rem', fontWeight: '650', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px' }}>3. Subject Taxonomy</p>
                                        <button
                                            onClick={() => setResetConfirm('subjects')}
                                            className="soft-card"
                                            style={{ padding: '0.3rem 0.75rem', fontSize: '0.55rem', fontWeight: '600', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.35rem', background: 'var(--bg-main)', border: 'none', cursor: 'pointer', whiteSpace: 'nowrap', borderRadius: '8px' }}
                                        >
                                            <RefreshCw size={10} /> Reset
                                        </button>
                                    </div>
                                    <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '1.25rem' }}>
                                        <input type="text" placeholder="Add new subject..."
                                            value={subjectInput} onChange={e => setSubjectInput(e.target.value)}
                                            onKeyDown={e => e.key === 'Enter' && handleAddSubject()}
                                            className="soft-input" style={{ flex: 1, height: '42px', fontSize: '0.8rem', borderRadius: '12px' }} />
                                        <button onClick={handleAddSubject} disabled={!subjectInput.trim()}
                                            className="btn-pill btn-dark" style={{ height: '42px', padding: '0 1rem', fontSize: '0.75rem', borderRadius: '12px', fontWeight: '600' }}><Plus size={14} /> ADD</button>
                                    </div>
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                                        {(siteConfig.subjects || []).map((sub, i) => (
                                            <div key={i} className="soft-card subject-tag" style={{
                                                padding: '0.35rem 0.75rem', background: 'var(--bg-main)',
                                                display: 'flex', alignItems: 'center', gap: '0.4rem',
                                                fontSize: '0.7rem', fontWeight: '600', color: 'var(--primary)',
                                                borderRadius: '8px'
                                            }}>
                                                {sub}
                                                <X size={12} style={{ cursor: 'pointer', color: '#dc2626' }}
                                                    onClick={() => setSubjectToRemove(i)} />
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                <button onClick={() => setShowSaveModal(true)} disabled={saving} className="btn-pill btn-dark"
                                    style={{ height: '52px', fontSize: '0.95rem', width: '100%', fontWeight: '650', background: 'var(--primary)', boxShadow: '0 10px 20px rgba(0,0,0,0.1)', borderRadius: '14px' }}>
                                    {saving ? <ButtonLoader /> : <Save size={18} />}
                                    {saving ? 'UPDATING...' : 'SAVE & APPLY CUSTOMIZATION'}
                                </button>
                            </div>

                            {/* Live Preview Panel */}
                            <div className="admin-preview-sticky">
                                <div style={{ marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                    <div style={{ width: '8px', height: '8px', background: '#10b981', borderRadius: '50%' }} />
                                    <span style={{ fontSize: '0.65rem', fontWeight: '650', color: 'var(--text-muted)', textTransform: 'uppercase' }}>High-Fidelity Preview</span>
                                </div>

                                <div className="soft-card" style={{
                                    padding: '0',
                                    overflow: 'hidden',
                                    background: siteConfig.bgColor,
                                    borderRadius: '16px',
                                    border: '3px solid rgba(255,255,255,0.2)',
                                    boxShadow: '0 20px 40px rgba(0,0,0,0.08)',
                                    fontFamily: siteConfig.fontFamily
                                }}>
                                    {/* Mock Header */}
                                    <div style={{ padding: '1rem', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid rgba(0,0,0,0.05)' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                            <div style={{ width: '24px', height: '24px', background: siteConfig.primaryColor, borderRadius: '6px' }} />
                                            <span style={{ fontWeight: '700', fontSize: '0.85rem', color: siteConfig.primaryColor }}>{siteConfig.siteName}</span>
                                        </div>
                                        <div style={{ width: '20px', height: '20px', borderRadius: '50%', background: 'var(--bg-main)' }} />
                                    </div>

                                    {/* Mock Hero */}
                                    <div style={{ padding: '2rem 1rem', textAlign: 'center' }}>
                                        <span style={{ fontSize: '0.55rem', fontWeight: '650', color: siteConfig.accentColor, letterSpacing: '1px' }}>{siteConfig.brandingTagline}</span>
                                        <h3 style={{ fontSize: '1.25rem', fontWeight: '700', color: siteConfig.primaryColor, marginTop: '8px', marginInline: 'auto', maxWidth: '200px', lineHeight: 1.2 }}>{siteConfig.heroTitle}</h3>
                                        <p style={{ fontSize: '0.45rem', fontWeight: '450', color: 'var(--text-muted)', marginTop: '4px' }}>{siteConfig.heroSubtitle}</p>
                                        <div style={{ display: 'flex', gap: '0.45rem', justifyContent: 'center', marginTop: '1.25rem', flexWrap: 'wrap' }}>
                                            <div style={{ padding: '0.5rem 1rem', background: '#2563eb', color: '#fff', borderRadius: '100px', fontSize: '0.62rem', fontWeight: '600' }}>Find Notes</div>
                                            <div style={{ padding: '0.5rem 0.9rem', background: siteConfig.primaryColor, color: '#fff', borderRadius: '100px', fontSize: '0.62rem', fontWeight: '600' }}>Upload Notes</div>
                                            <div style={{ padding: '0.5rem 0.9rem', background: '#fff', color: '#4338ca', borderRadius: '100px', border: '1px solid #6366f1', fontSize: '0.62rem', fontWeight: '600' }}>PDF Tools</div>
                                        </div>
                                    </div>

                                    {/* Mock Content */}
                                    <div style={{ padding: '0 1rem 1.5rem', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                                        {[1, 2].map(i => (
                                            <div key={i} style={{
                                                background: '#fff', padding: '0.75rem',
                                                borderRadius: '10px',
                                                boxShadow: '0 4px 10px rgba(0,0,0,0.02)'
                                            }}>
                                                <div style={{ height: '40px', background: 'var(--bg-main)', borderRadius: '6px', marginBottom: '0.5rem' }} />
                                                <div style={{ height: '8px', width: '70%', background: 'var(--bg-main)', borderRadius: '4px' }} />
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                <p style={{ fontSize: '0.6rem', color: 'var(--text-muted)', marginTop: '1rem', textAlign: 'center', fontWeight: '500', padding: '0 1rem', lineHeight: 1.4 }}>
                                    This preview reflects the current Modern UI Tokens (Edges: SMOOTH, Font: {siteConfig.fontFamily.split(',')[0].replace(/'/g, '')})
                                </p>
                            </div>
                        </div>
                    </div>
                </motion.div>
            )}

                {/* Modals */}
                <AnimatePresence>
                    {userToEdit && (
                        <div style={{ position: 'fixed', inset: 0, background: 'rgba(255,255,255,0.7)', backdropFilter: 'blur(12px)', zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
                            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }}
                                className="soft-card" style={{ padding: '0', width: '100%', maxWidth: '440px', overflow: 'hidden', boxShadow: '0 30px 60px rgba(0,0,0,0.15)', borderRadius: '20px' }}>

                                {/* Modal Header */}
                                <div style={{ padding: '1.5rem', background: 'linear-gradient(135deg, var(--bg-main) 0%, #fff 100%)', borderBottom: '1px solid rgba(0,0,0,0.05)', position: 'relative' }}>
                                    <button onClick={() => setUserToEdit(null)} style={{ position: 'absolute', top: '1rem', right: '1rem', background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}><X size={20} /></button>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                                        <div style={{ width: '50px', height: '50px', borderRadius: '50%', background: 'var(--bg-main)', boxShadow: 'var(--shadow-dark), var(--shadow-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.25rem', fontWeight: '700', color: 'var(--primary)' }}>
                                            {(userToEdit.name || userToEdit.email || '?')[0].toUpperCase()}
                                        </div>
                                        <div>
                                            <h2 style={{ fontSize: '1.1rem', fontWeight: '700', color: 'var(--primary)', lineHeight: 1.2 }}>{userToEdit.name || 'Anonymous'}</h2>
                                            <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: '450' }}>{userToEdit.email}</p>
                                        </div>
                                    </div>
                                </div>

                                <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                                    {/* Credit Management */}
                                    <div>
                                        <label style={labelStyle}>Manual Credit Control</label>
                                        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                                            <input
                                                type="number"
                                                value={editUserForm.credits}
                                                onChange={e => setEditUserForm(p => ({ ...p, credits: parseInt(e.target.value) || 0 }))}
                                                className="soft-input"
                                                style={{ flex: 1, height: '42px', fontSize: '0.9rem', fontWeight: '600', borderRadius: '10px' }}
                                            />
                                            <div style={{ display: 'flex', gap: '0.4rem' }}>
                                                <button onClick={() => setEditUserForm(p => ({ ...p, credits: (p.credits || 0) + 5 }))} className="soft-card" style={{ width: '36px', height: '36px', borderRadius: '8px', fontSize: '0.7rem', fontWeight: '700', color: '#10b981' }}>+5</button>
                                                <button onClick={() => setEditUserForm(p => ({ ...p, credits: Math.max(0, (p.credits || 0) - 5) }))} className="soft-card" style={{ width: '36px', height: '36px', borderRadius: '8px', fontSize: '0.7rem', fontWeight: '700', color: '#dc2626' }}>-5</button>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Verification Status */}
                                    <div style={{ padding: '1rem', background: 'var(--bg-main)', borderRadius: '12px', boxShadow: 'var(--shadow-inset)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                        <div>
                                            <p style={{ fontSize: '0.85rem', fontWeight: '650', color: 'var(--primary)' }}>Identity Verification</p>
                                            <p style={{ fontSize: '0.65rem', color: 'var(--text-muted)', fontWeight: '450' }}>Enable "Verified" badge for this user.</p>
                                        </div>
                                        <button
                                            onClick={() => setEditUserForm(p => ({ ...p, verified: !p.verified }))}
                                            style={{
                                                width: '52px', height: '28px', borderRadius: '50px', position: 'relative', border: 'none', cursor: 'pointer',
                                                background: editUserForm.verified ? '#10b981' : '#cdd5db', transition: 'all 0.3s'
                                            }}
                                        >
                                            <span style={{ position: 'absolute', top: '3px', left: editUserForm.verified ? '26px' : '3px', width: '22px', height: '22px', borderRadius: '50%', background: '#fff', transition: 'all 0.3s', boxShadow: '0 2px 4px rgba(0,0,0,0.1)' }} />
                                        </button>
                                    </div>

                                    {/* Admin Notes */}
                                    <div>
                                        <label style={labelStyle}>Internal Admin Note</label>
                                        <textarea
                                            value={editUserForm.adminNote}
                                            onChange={e => setEditUserForm(p => ({ ...p, adminNote: e.target.value }))}
                                            placeholder="Keep a private note about this user..."
                                            className="soft-input"
                                            style={{ width: '100%', minHeight: '80px', borderRadius: '10px', paddingTop: '0.75rem', fontSize: '0.82rem', resize: 'none', fontWeight: '500' }}
                                        />
                                    </div>

                                    {/* Footer Actions */}
                                    <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.5rem' }}>
                                        <button onClick={() => setUserToEdit(null)} className="btn-pill" style={{ flex: 1, height: '48px', justifyContent: 'center', background: 'var(--bg-main)', color: 'var(--text-muted)', fontWeight: '600', borderRadius: '12px' }}>Cancel</button>
                                        <button
                                            onClick={() => {
                                                handleSaveUserDetails({
                                                    credits: editUserForm.credits,
                                                    verified: editUserForm.verified,
                                                    adminNote: editUserForm.adminNote
                                                });
                                            }}
                                            className="btn-pill btn-dark" style={{ flex: 1, height: '48px', justifyContent: 'center', fontWeight: '600', borderRadius: '12px' }}
                                        >
                                            Save Changes
                                        </button>
                                    </div>
                                </div>
                            </motion.div>
                        </div>
                    )}
                </AnimatePresence>

                <AnimatePresence>
                    {selectedUserDetails && (
                        <div style={{ position: 'fixed', inset: 0, background: 'rgba(255,255,255,0.7)', backdropFilter: 'blur(12px)', zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
                            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }}
                                className="soft-card" style={{ padding: '0', width: '100%', maxWidth: '440px', overflow: 'hidden', boxShadow: '0 30px 60px rgba(0,0,0,0.15)', borderRadius: '20px' }}>

                                <div style={{ padding: '1.5rem', background: 'linear-gradient(135deg, var(--bg-main) 0%, #fff 100%)', borderBottom: '1px solid rgba(0,0,0,0.05)', position: 'relative' }}>
                                    <button onClick={() => setSelectedUserDetails(null)} style={{ position: 'absolute', top: '1rem', right: '1rem', background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}><X size={20} /></button>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem' }}>
                                        <div style={{ width: '60px', height: '60px', borderRadius: '50%', background: 'var(--bg-main)', boxShadow: 'var(--shadow-dark), var(--shadow-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', border: '2px solid #fff' }}>
                                            <img
                                                src={selectedUserDetails.photoURL || selectedUserDetails.userPhoto || selectedUserDetails.profilePic || selectedUserDetails.profileImage || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(selectedUserDetails.email || selectedUserDetails.id)}`}
                                                alt={`${selectedUserDetails.name || 'User'}'s profile picture`}
                                                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                                onError={(e) => { e.target.src = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(selectedUserDetails.email || selectedUserDetails.id)}`; }}
                                                loading="lazy"
                                            />
                                        </div>
                                        <div>
                                            <h2 style={{ fontSize: '1.25rem', fontWeight: '700', color: 'var(--primary)', lineHeight: 1.2, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '200px', display: 'inline-block' }}>{selectedUserDetails.name || 'Anonymous'}</span>
                                                {selectedUserDetails.verified && <VerifiedBadge size={14} />}
                                            </h2>
                                            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: '450', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '200px' }}>{selectedUserDetails.email}</p>
                                        </div>
                                    </div>
                                </div>

                                <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                                        <div style={{ background: 'var(--bg-main)', padding: '1rem', borderRadius: '12px', boxShadow: 'var(--shadow-inset)', textAlign: 'center' }}>
                                            <p style={{ fontSize: '1.2rem', fontWeight: '700', color: 'var(--primary)' }}>{selectedUserDetails.credits || 0}</p>
                                            <p style={{ fontSize: '0.6rem', fontWeight: '600', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Credits</p>
                                        </div>
                                        <div style={{ background: 'var(--bg-main)', padding: '1rem', borderRadius: '12px', boxShadow: 'var(--shadow-inset)', textAlign: 'center' }}>
                                            <p style={{ fontSize: '1.2rem', fontWeight: '700', color: '#6366f1' }}>{selectedUserDetails.noteCount || 0}</p>
                                            <p style={{ fontSize: '0.6rem', fontWeight: '600', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Uploads</p>
                                        </div>
                                    </div>

                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.85rem', background: 'var(--bg-main)', borderRadius: '10px' }}>
                                            <span style={{ fontSize: '0.75rem', fontWeight: '500', color: 'var(--text-muted)' }}>Status</span>
                                            <span style={{ fontSize: '0.75rem', fontWeight: '650', color: selectedUserDetails.reports >= 5 ? '#dc2626' : '#10b981' }}>
                                                {selectedUserDetails.reports >= 5 ? 'Suspended' : 'In Good Standing'}
                                            </span>
                                        </div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.85rem', background: 'var(--bg-main)', borderRadius: '10px' }}>
                                            <span style={{ fontSize: '0.75rem', fontWeight: '500', color: 'var(--text-muted)' }}>Joined</span>
                                            <span style={{ fontSize: '0.75rem', fontWeight: '650', color: 'var(--text-main)' }}>
                                                {(() => { const ms = toTimestampMs(selectedUserDetails.createdAt); return ms !== null ? new Date(ms).toLocaleDateString() : 'Unknown'; })()}
                                            </span>
                                        </div>
                                        {selectedUserDetails.adminNote && (
                                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', padding: '0.85rem', background: 'rgba(245, 158, 11, 0.1)', borderRadius: '10px', borderLeft: '3px solid #f59e0b' }}>
                                                <span style={{ fontSize: '0.65rem', fontWeight: '650', textTransform: 'uppercase', color: '#f59e0b' }}>Admin Note</span>
                                                <p style={{ fontSize: '0.75rem', fontWeight: '450', color: 'var(--text-main)', margin: 0 }}>{selectedUserDetails.adminNote}</p>
                                            </div>
                                        )}
                                    </div>

                                    <button onClick={() => setSelectedUserDetails(null)} className="btn-pill btn-dark" style={{ width: '100%', height: '48px', justifyContent: 'center', fontWeight: '600', borderRadius: '12px' }}>
                                        Close Details
                                    </button>
                                </div>
                            </motion.div>
                        </div>
                    )}
                </AnimatePresence>

                <AnimatePresence>
                    {targetedUser && (
                        <div style={{ position: 'fixed', inset: 0, background: 'rgba(255,255,255,0.7)', backdropFilter: 'blur(8px)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
                            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
                                className="soft-card" style={{ padding: '2rem', width: '100%', maxWidth: '400px', position: 'relative', boxShadow: '0 20px 40px rgba(0,0,0,0.2)', borderRadius: '20px' }}>
                                <button onClick={() => { setTargetedUser(null); setDirectMsg(''); }} style={{ position: 'absolute', top: '1rem', right: '1rem', background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}><X size={20} /></button>
                                <h2 style={{ fontSize: '1.25rem', fontWeight: '700', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}><MessageSquare size={18} color="var(--primary)" /> Direct Message</h2>
                                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '1.25rem', fontWeight: '450' }}>To: {targetedUser.name || targetedUser.email}</p>

                                <textarea
                                    value={directMsg}
                                    onChange={e => setDirectMsg(e.target.value)}
                                    placeholder="Write your message..."
                                    className="soft-input"
                                    style={{ ...inpStyle, width: '100%', minHeight: '100px', borderRadius: '12px', paddingTop: '1rem', resize: 'vertical', marginBottom: '1.25rem', fontSize: '0.85rem' }}
                                />

                                <div style={{ display: 'flex', gap: '0.75rem' }}>
                                    <button onClick={() => { setTargetedUser(null); setDirectMsg(''); }} className="btn-pill" style={{ flex: 1, padding: '0.75rem', background: 'var(--bg-main)', color: 'var(--text-muted)', fontWeight: '600', justifyContent: 'center', borderRadius: '12px' }}>Cancel</button>
                                    <button onClick={() => setShowDMConfirm(true)} disabled={!directMsg.trim()} className="btn-pill btn-dark" style={{ flex: 1, padding: '0.75rem', fontWeight: '600', justifyContent: 'center', borderRadius: '12px' }}>Send Message</button>
                                </div>
                            </motion.div>
                        </div>
                    )}
                </AnimatePresence>
                <ConfirmModal
                    isOpen={showDMConfirm}
                    title="Send Direct Message?"
                    message={`Are you sure you want to send this message to ${targetedUser?.name || targetedUser?.email}?`}
                    confirmText="Send Now"
                    onConfirm={handleDirectMessage}
                    onCancel={() => setShowDMConfirm(false)}
                    type="success"
                />

                <ConfirmModal
                    isOpen={!!noteToVerify}
                    title="Toggle Verification?"
                    message={`Are you sure you want to ${noteToVerify?.verified ? 'unverify' : 'verify'} "${noteToVerify?.title}"?`}
                    confirmText="Yes, Proceed"
                    onConfirm={handleConfirmVerify}
                    onCancel={() => setNoteToVerify(null)}
                    type="success"
                />

                <ConfirmModal
                    isOpen={!!userToBan}
                    title={userToBan?.reports >= 5 ? "Unban User?" : "Ban User?"}
                    message={userToBan?.reports >= 5
                        ? `Are you sure you want to unban ${userToBan?.name || userToBan?.email}?`
                        : `CRITICAL: Are you sure you want to ban ${userToBan?.name || userToBan?.email}? This blocks their access.`}
                    confirmText="Confirm"
                    onConfirm={() => handleToggleBan(userToBan)}
                    onCancel={() => setUserToBan(null)}
                />

                <ConfirmModal
                    isOpen={!!userToGift}
                    title="Gift Credits?"
                    message={`Send +10 free download credits to ${userToGift?.name || userToGift?.email}?`}
                    confirmText="Gift Now"
                    onConfirm={() => handleGiftCredits(userToGift)}
                    onCancel={() => setUserToGift(null)}
                    type="success"
                />

                <ConfirmModal
                    isOpen={showBroadcastConfirm}
                    title="Send Global Broadcast?"
                    message={`This will send a notification to ALL ${users.length} users. Proceed?`}
                    confirmText="Send Now"
                    onConfirm={handleGlobalBroadcast}
                    onCancel={() => setShowBroadcastConfirm(false)}
                />

                <ConfirmModal
                    isOpen={!!pendingToggleSetting}
                    title="Update Setting?"
                    message={`Are you sure you want to ${pendingToggleSetting?.value ? 'enable' : 'disable'} ${pendingToggleSetting?.label}?`}
                    confirmText="Update"
                    onConfirm={handleConfirmToggleSetting}
                    onCancel={() => setPendingToggleSetting(null)}
                    type="warning"
                />

                <ConfirmModal
                    isOpen={subjectToRemove !== null}
                    title="Remove Subject?"
                    message={`Are you sure you want to remove "${siteConfig.subjects?.[subjectToRemove]}" from the categories?`}
                    confirmText="Remove"
                    onConfirm={handleConfirmRemoveSubject}
                    onCancel={() => setSubjectToRemove(null)}
                />

                <ConfirmModal
                    isOpen={!!noteToDelete}
                    title="Delete from Database?"
                    message={`Permanently delete "${noteToDelete?.title}"? This cannot be undone.`}
                    confirmText="Delete Now"
                    onConfirm={handleConfirmDelete}
                    onCancel={() => setNoteToDelete(null)}
                />

                <ConfirmModal
                    isOpen={showWipeModal}
                    title="Wipe ALL Notes?"
                    message={`CRITICAL: This will permanently delete ALL ${notes.length} notes from Firestore. This action is irreversible.`}
                    confirmText="YES, DELETE ALL"
                    onConfirm={handleConfirmWipe}
                    onCancel={() => setShowWipeModal(false)}
                />

                <ConfirmModal
                    isOpen={showSaveModal}
                    title="Apply Changes?"
                    message="Are you sure you want to save and apply these site configurations live?"
                    confirmText="Apply Live"
                    onConfirm={() => { setShowSaveModal(false); saveSiteConfig(); }}
                    onCancel={() => setShowSaveModal(false)}
                    type="success"
                />

                <ConfirmModal
                    isOpen={!!pendingReset}
                    title="Reset to Defaults?"
                    message={`Are you sure you want to restore the default values for ${pendingReset === 'seo' ? 'Site Identity & SEO' : pendingReset === 'design' ? 'Global Design System' : pendingReset === 'subjects' ? 'Subject Taxonomy' : 'Platform Economics'}? Any unsaved custom changes in this section will be lost.`}
                    confirmText="Yes, Restore"
                    onConfirm={handleConfirmReset}
                    onCancel={() => setResetConfirm(null)}
                    type="warning"
                />

                <ConfirmModal
                    isOpen={!!appealToResolve}
                    title={appealResolveType === 'approve' ? 'Approve Appeal?' : 'Reject Appeal?'}
                    message={appealResolveType === 'approve' 
                        ? `Are you sure you want to REINSTATE ${appealToResolve?.userName}'s account? This will clear all their strikes.` 
                        : `Are you sure you want to REJECT this appeal? The user will remain suspended.`}
                    confirmText={appealResolveType === 'approve' ? 'Approve & Unban' : 'Reject Appeal'}
                    type={appealResolveType === 'approve' ? 'success' : 'warning'}
                    onConfirm={() => handleResolveAppeal(appealToResolve, appealResolveType === 'approve')}
                    onCancel={() => setAppealToResolve(null)}
                />

                {/* Toast */}
                <AnimatePresence>
                    {toast && (
                        <Toast key="toast" msg={toast.msg} type={toast.type} />
                    )}
                </AnimatePresence>
            </div> {/* Close admin-main-viewport */}
        </div> {/* Close admin-content-area */}

        <ConfirmModal 
            isOpen={logToDelete !== null}
            onCancel={() => setLogToDelete(null)}
            onConfirm={confirmDeleteLog}
            title="Delete Transmission Log"
            message="Are you sure you want to permanently remove this broadcast record from the history? This action cannot be undone."
            type="error"
        />

        {/* Live Modal Preview Overlay */}
        {showModalPreview && (
            <BroadcastModal 
                previewData={siteConfig.broadcast} 
                onPreviewClose={() => setShowModalPreview(false)} 
            />
        )}
    </div>
    );
};

/* ── Shared input styles ── */
const labelStyle = {
    fontSize: '0.7rem', fontWeight: '600', textTransform: 'uppercase',
    letterSpacing: '0.8px', color: 'var(--text-muted)', marginBottom: '0.4rem', display: 'block'
};
const inpStyle = {
    borderRadius: '12px', paddingLeft: '1rem', fontSize: '0.85rem', fontWeight: '500'
};

export default AdminPanel;
