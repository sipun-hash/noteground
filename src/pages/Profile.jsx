import SEO from '../components/SEO';
import React, { useEffect, useState, useMemo } from 'react';

import { useAuth } from '../context/AuthContext';
import { collection, query, where, getDocs, orderBy, deleteDoc, doc, updateDoc, setDoc, increment, runTransaction } from 'firebase/firestore';
import { updateProfile } from 'firebase/auth';
import { uploadToCloudinary } from '../services/cloudinary';
import { db } from '../services/firebase';
import { User, Trash2, Download, Clock, BookOpenCheck, Edit3, Award, ShieldCheck, MapPin, GraduationCap, Bookmark, Bell, Sparkles, Zap, AlertTriangle, Star, Flag, CheckCircle, Check, Eye, Loader2, ChevronRight, Search, ChevronLeft, UploadCloud, FileText, X, Archive, MoreVertical, BarChart3, ArrowRight, LogOut, Quote, Shield, Target, HardDrive, BookOpen, Settings } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { ConfirmModal, AlertModal } from '../components/Feedback';
import { NoteCardSkeleton } from '../components/Skeleton';
import VerifiedBadge from '../components/VerifiedBadge';
import { downloadFile } from '../services/download';
import { usePersistentState } from '../hooks/usePersistentState';
import DeleteAccountModal from '../components/DeleteAccountModal';
import { deleteNoteWithReconciliation } from '../services/noteActions';
import { syncPublicProfile } from '../services/publicProfile';
import { buildCloudinaryPageUrl, isCloudinaryPdfUrl, MAX_DISCOVERY_PAGES } from '../utils/cloudinaryPageUrls';
import { cacheService } from '../services/cacheService';
import { useNotesCache } from '../context/NotesContext';
import { isAdminUser } from '../utils/adminAuth';
import { useConfig } from '../context/ConfigContext';
import { listOfflineNotes, removeOfflineNote, clearOfflineLibrary, formatOfflineSize } from '../services/offlineLibrary';
import EditProfileView from '../components/EditProfileView';
import { resolveAvatarSrc } from '../utils/profileAvatars';
import { createFastTouchNavProps } from '../utils/mobileNav';
import { prefetchRoute } from '../routes/routeLoaders';

const Profile = () => {
    const config = useConfig();
    const { currentUser, userProfile, logout, loginWithGoogle, deleteUserAccount } = useAuth();
    const navigate = useNavigate();
    const notesCache = useNotesCache();

    // In-memory cache lookup for instant profile render
    const cacheKey = currentUser ? `profile:${currentUser.uid}` : null;
    const cachedProfileData = cacheKey ? cacheService.get(cacheKey) : null;

    const [allNotes, setAllNotes] = useState(cachedProfileData?.allNotes || []);
    const [loading, setLoading] = useState(!cachedProfileData);
    const [noteToDelete, setNoteToDelete] = useState(null);
    const [noteToEdit, setNoteToEdit] = useState(null);
    const [editNoteFile, setEditNoteFile] = useState(null);
    const [editPage, setEditPage] = useState(1);
    const [editMaxPage, setEditMaxPage] = useState(1);
    const [editIsDiscovering, setEditIsDiscovering] = useState(true);
    const [editPageLoading, setEditPageLoading] = useState(false);
    const [editDirection, setEditDirection] = useState(1);
    const [editFullscreen, setEditFullscreen] = useState(false);
    const [showLogoutModal, setShowLogoutModal] = useState(false);
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const [showManageAccount, setShowManageAccount] = useState(false);
    const [searchParams, setSearchParams] = useSearchParams();
    const location = useLocation();
    const [activeTab, setActiveTab] = useState(() => {
        const initialTab = location.hash ? location.hash.substring(1) : 'my_notes';
        if (initialTab === 'bounties' && typeof window !== 'undefined' && window.innerWidth <= 768) {
            return 'my_notes';
        }
        return initialTab;
    });
    const [activeMenuId, setActiveMenuId] = useState(null);

    useEffect(() => {
        prefetchRoute('/settings');
        prefetchRoute('/activity');
    }, []);

    // Close menu when clicking outside
    useEffect(() => {
        const handleClick = () => setActiveMenuId(null);
        window.addEventListener('click', handleClick);
        return () => window.removeEventListener('click', handleClick);
    }, []);

    useEffect(() => {
        if (location.hash) {
            const tabId = location.hash.substring(1);
            if (['my_notes', 'saved', 'history', 'offline', 'bounties', 'recent', 'recommended', 'reports'].includes(tabId)) {
                if (tabId === 'bounties' && window.innerWidth <= 768) {
                    navigate('/bounties');
                } else {
                    setActiveTab(tabId);
                }
            }
        }
    }, [location.hash, navigate]);

    const [editNoteForm, setEditNoteForm, clearNoteDraft] = usePersistentState('draft_edit_note', { title: '', subject: '', description: '' });
    const [savingNote, setSavingNote] = useState(false);
    const [userReports, setUserReports] = useState(cachedProfileData?.userReports || []);
    const [reportsAgainstMe, setReportsAgainstMe] = useState(cachedProfileData?.reportsAgainstMe || []);
    const [reportToWithdraw, setReportToWithdraw] = useState(null);
    const [reportToResolve, setReportToResolve] = useState(null);
    const [alertConfig, setAlertConfig] = useState({ isOpen: false, title: '', message: '', type: 'success' });
    const [userBounties, setUserBounties] = useState(cachedProfileData?.userBounties || []);
    const [bountyToCancel, setBountyToCancel] = useState(null);
    const [offlineLibrary, setOfflineLibrary] = useState({ items: [], totalBytes: 0 });

    // Profile Customization — initialize from URL so edit page shows instantly (no flash)
    const [isEditing, setIsEditing] = useState(() => {
        const params = new URLSearchParams(window.location.search);
        return params.get('modal') === 'edit_profile';
    });
    const [editForm, setEditForm, clearProfileDraft] = usePersistentState('draft_edit_profile', {
        displayName: '',
        bio: '',
        college: '',
        major: '',
        photoURL: ''
    });
    const [savingProfile, setSavingProfile] = useState(false);
    const [uploadingPhoto, setUploadingPhoto] = useState(false);

    // Initialize edit form when userProfile is available
    const [hasInitializedProfileForm, setHasInitializedProfileForm] = useState(false);
    useEffect(() => {
        if (userProfile && (!hasInitializedProfileForm || !isEditing)) {
            setEditForm(prev => ({
                displayName: prev.displayName || userProfile.name || currentUser?.displayName || '',
                bio: prev.bio || userProfile.bio || '',
                college: prev.college || userProfile.college || '',
                major: prev.major || userProfile.major || '',
                photoURL: prev.photoURL || userProfile.photoURL || currentUser?.photoURL || ''
            }));
            setHasInitializedProfileForm(true);
        }
    }, [userProfile, currentUser, isEditing, hasInitializedProfileForm]);

    const handleProfileSave = async (e) => {
        e.preventDefault();
        const cleanName = (editForm.displayName || '').trim();
        if (!cleanName) {
            setAlertConfig({
                isOpen: true,
                title: 'Name Required',
                message: 'Please enter a display name before saving your profile.',
                type: 'warning'
            });
            return;
        }
        setSavingProfile(true);
        try {
            const payload = {
                displayName: cleanName.slice(0, 80),
                bio: (editForm.bio || '').trim().slice(0, 500),
                college: (editForm.college || '').trim().slice(0, 120),
                major: (editForm.major || '').trim().slice(0, 120),
                photoURL: (editForm.photoURL || '').trim()
            };
            await updateProfile(currentUser, { displayName: payload.displayName, photoURL: payload.photoURL });
            await setDoc(doc(db, 'users', currentUser.uid), {
                uid: currentUser.uid,
                name: payload.displayName,
                email: currentUser.email,
                bio: payload.bio,
                college: payload.college,
                major: payload.major,
                photoURL: payload.photoURL,
                updatedAt: new Date()
            }, { merge: true });
            await syncPublicProfile(currentUser.uid, {
                name: payload.displayName,
                displayName: payload.displayName,
                bio: payload.bio,
                college: payload.college,
                major: payload.major,
                photoURL: payload.photoURL
            });
            setIsEditing(false);
            closeModals();
            clearProfileDraft();
        } catch (err) {
            console.error(err);
            setAlertConfig({
                isOpen: true,
                title: 'Could Not Save Profile',
                message: 'Please check your connection and try again.',
                type: 'error'
            });
        } finally {
            setSavingProfile(false);
        }
    };

    const handleAvatarChange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const allowedImageTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
        if (!allowedImageTypes.includes(file.type) || file.size > 5 * 1024 * 1024) {
            setAlertConfig({
                isOpen: true,
                title: 'Invalid Image',
                message: 'Please select a JPG, PNG, WebP, or GIF image under 5 MB.',
                type: 'warning'
            });
            return;
        }
        setUploadingPhoto(true);
        try {
            const { url } = await uploadToCloudinary(file);
            setEditForm(p => ({ ...p, photoURL: url }));
        } catch (err) { console.error(err); }
        finally { setUploadingPhoto(false); }
    };

    const handleSwitchAccount = async () => {
        try {
            await loginWithGoogle(true);
            window.location.reload();
        } catch (err) {
            console.error("Account switch failed:", err);
        }
    };

    useEffect(() => {
        const loadInitialData = async () => {
            if (!currentUser) return;
            if (!cachedProfileData) {
                setLoading(true);
            }
            try {
                const qNotes = query(collection(db, 'notes'), orderBy('createdAt', 'desc'));
                const snapNotes = await getDocs(qNotes);
                const loadedNotes = snapNotes.docs.map(d => ({ id: d.id, ...d.data() }));
                setAllNotes(loadedNotes);

                const [snapSubmitted, snapAgainstMe, snapBountiesRequested, snapBountiesFulfilled] = await Promise.all([
                    getDocs(query(collection(db, 'reports'), where('reporterId', '==', currentUser.uid))),
                    getDocs(query(collection(db, 'reports'), where('uploaderId', '==', currentUser.uid))),
                    getDocs(query(collection(db, 'requests'), where('requestedBy', '==', currentUser.uid))),
                    getDocs(query(collection(db, 'requests'), where('fulfilledBy', '==', currentUser.uid)))
                ]);

                const reportsSub = snapSubmitted.docs.map(d => ({ id: d.id, ...d.data() }));
                const reportsAgainst = snapAgainstMe.docs.map(d => ({ id: d.id, ...d.data() }));
                setUserReports(reportsSub);
                setReportsAgainstMe(reportsAgainst);

                const requestedList = snapBountiesRequested.docs.map(d => ({ id: d.id, ...d.data(), role: 'requester' }));
                const fulfilledList = snapBountiesFulfilled.docs.map(d => ({ id: d.id, ...d.data(), role: 'fulfiller' }));
                const combinedBounties = [...requestedList, ...fulfilledList].sort((a, b) => {
                    const dateA = a.createdAt?.toDate ? a.createdAt.toDate() : new Date(a.createdAt || 0);
                    const dateB = b.createdAt?.toDate ? b.createdAt.toDate() : new Date(b.createdAt || 0);
                    return dateB - dateA;
                });
                setUserBounties(combinedBounties);

                // Cache profile data with 2-minute TTL
                if (cacheKey) {
                    cacheService.set(cacheKey, {
                        allNotes: loadedNotes,
                        userReports: reportsSub,
                        reportsAgainstMe: reportsAgainst,
                        userBounties: combinedBounties
                    }, 2 * 60 * 1000);
                }
            } catch (err) {
                console.error("Error loading profile data:", err);
            } finally {
                setLoading(false);
            }
        };
        loadInitialData();
    }, [currentUser]);

    useEffect(() => {
        const modal = searchParams.get('modal');
        const id = searchParams.get('id');

        setShowLogoutModal(modal === 'logout');
        setShowDeleteModal(modal === 'delete_account');
        setIsEditing(modal === 'edit_profile');

        if (modal === 'delete_note' && id) {
            const note = allNotes.find(n => n.id === id);
            if (note) setNoteToDelete(note);
        } else if (modal !== 'delete_note') {
            setNoteToDelete(null);
        }

        if (modal === 'edit_note' && id) {
            const note = allNotes.find(n => n.id === id);
            if (note) {
                setNoteToEdit(note);
                setEditNoteForm({ title: note.title, subject: note.subject, description: note.description || '' });
                setEditPage(1);
                setEditNoteFile(null);
                if (note.pages) {
                    setEditMaxPage(note.pages);
                    setEditIsDiscovering(false);
                } else {
                    setEditIsDiscovering(true);
                }
            }
        } else if (modal !== 'edit_note') {
            setNoteToEdit(null);
            setEditNoteFile(null);
        }

        if (modal === 'withdraw_report' && id) {
            const report = userReports.find(r => r.id === id);
            if (report) setReportToWithdraw(report);
        } else if (modal !== 'withdraw_report') {
            setReportToWithdraw(null);
        }

        if (modal === 'resolve_report' && id) {
            const report = reportsAgainstMe.find(r => r.id === id);
            if (report) setReportToResolve(report);
        } else if (modal !== 'resolve_report') {
            setReportToResolve(null);
        }
    }, [searchParams, allNotes, userReports, reportsAgainstMe]);

    // Page Discovery for Edit Preview
    useEffect(() => {
        if (!noteToEdit?.fileURL || editNoteFile) return;

        if (noteToEdit.pages) {
            setEditMaxPage(noteToEdit.pages);
            setEditIsDiscovering(false);
            return;
        }

        if (!isCloudinaryPdfUrl(noteToEdit.fileURL)) {
            setEditMaxPage(1);
            setEditIsDiscovering(false);
            return;
        }

        let isMounted = true;
        const checkPage = (p) => {
            return new Promise(resolve => {
                const url = buildCloudinaryPageUrl(noteToEdit.fileURL, p, 'w_10,c_limit,q_10,f_auto');
                if (!url) {
                    resolve(false);
                    return;
                }
                const img = new Image();
                img.onload = () => resolve(true);
                img.onerror = () => resolve(false);
                img.src = url;
            });
        };

        const discoverPages = async () => {
            let currentBase = 1;
            const BATCH_SIZE = 5;
            while (isMounted && currentBase < MAX_DISCOVERY_PAGES) {
                const batch = Array.from({ length: BATCH_SIZE }, (_, i) => currentBase + i + 1)
                    .filter((p) => p <= MAX_DISCOVERY_PAGES);
                if (batch.length === 0) break;
                const results = await Promise.all(batch.map(p => checkPage(p)));
                if (!isMounted) break;
                const firstFalseIndex = results.indexOf(false);
                if (firstFalseIndex === -1) {
                    currentBase = batch[batch.length - 1];
                    setEditMaxPage(currentBase);
                } else {
                    currentBase += firstFalseIndex;
                    setEditMaxPage(currentBase);
                    setEditIsDiscovering(false);
                    break;
                }
            }
            if (isMounted) setEditIsDiscovering(false);
        };
        discoverPages();
        return () => { isMounted = false; };
    }, [noteToEdit?.fileURL, editNoteFile]);

    // Track Preview Image Loading
    useEffect(() => {
        if (noteToEdit) {
            setEditPageLoading(true);
        }
    }, [editPage, noteToEdit?.id]);

    const openModal = (name, id = null) => {
        const params = { modal: name };
        if (id) params.id = id;
        setSearchParams(params);
    };

    const closeModals = () => setSearchParams({});

    useEffect(() => {
        const shouldLock = !!noteToDelete || !!noteToEdit || showLogoutModal || showDeleteModal || !!reportToWithdraw || !!reportToResolve || isEditing;
        if (shouldLock) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = 'unset';
        }
        return () => {
            document.body.style.overflow = 'unset';
        };
    }, [noteToDelete, noteToEdit, showLogoutModal, reportToWithdraw, reportToResolve, isEditing]);

    useEffect(() => {
        let cancelled = false;
        listOfflineNotes()
            .then((data) => {
                if (!cancelled) setOfflineLibrary(data);
            })
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, [activeTab]);

    const handleRemoveOfflineItem = async (noteId) => {
        await removeOfflineNote(noteId);
        const updated = await listOfflineNotes();
        setOfflineLibrary(updated);
    };

    const handleClearOfflineItems = async () => {
        await clearOfflineLibrary();
        setOfflineLibrary({ items: [], totalBytes: 0 });
    };

    // Computed lists for dashboard
    const userNotes = allNotes.filter(n => n.uploadedBy === currentUser?.uid);
    const savedNotes = allNotes.filter(n => userProfile?.savedNotes?.includes(n.id));
    const downloadedNotes = allNotes.filter(n => userProfile?.downloadHistory?.includes(n.id));

    // Recent Notes
    const recentIds = JSON.parse(localStorage.getItem('recentNotes') || '[]');
    const recentNotes = recentIds.map(id => allNotes.find(n => n.id === id)).filter(Boolean);

    // Recommended (Search-Aware)
    const recommendedNotes = useMemo(() => {
        try {
            const savedSearches = localStorage.getItem('recentSearches');
            const recent = savedSearches ? JSON.parse(savedSearches) : [];
            const topTerms = recent.slice(0, 3).map(t => t.toLowerCase());

            const baseNotes = allNotes.filter(n => n.uploadedBy !== currentUser?.uid);
            
            if (topTerms.length > 0) {
                const matches = baseNotes.filter(n => 
                    topTerms.some(term => 
                        n.title?.toLowerCase().includes(term) || 
                        n.subject?.toLowerCase().includes(term)
                    )
                );
                
                if (matches.length > 0) {
                    const matchesWithFlag = matches.map(m => ({ ...m, personalized: true }));
                    const others = baseNotes.filter(n => !matches.some(m => m.id === n.id))
                                           .sort((a, b) => (b.downloadCount || 0) - (a.downloadCount || 0));
                    return [...matchesWithFlag, ...others].slice(0, 15);
                }
            }
            return baseNotes.sort((a, b) => (b.downloadCount || 0) - (a.downloadCount || 0)).slice(0, 12);
        } catch (err) {
            console.error("Recommendation error:", err);
            return [...allNotes].filter(n => n.uploadedBy !== currentUser?.uid)
                            .sort((a, b) => (b.downloadCount || 0) - (a.downloadCount || 0))
                            .slice(0, 10);
        }
    }, [allNotes, currentUser?.uid]);

    // Notifications


    const getTabContent = () => {
        switch (activeTab) {
            case 'my_notes': return userNotes;
            case 'saved': return savedNotes;
            case 'history': return downloadedNotes;
            case 'bounties': return userBounties;
            case 'recent': return recentNotes;
            case 'recommended': return recommendedNotes;
            case 'reports': return { submitted: userReports, received: reportsAgainstMe };
            default: return userNotes;
        }
    };

    const currentNotes = getTabContent();

    const badges = [];
    if (isAdminUser(currentUser)) badges.push({ icon: ShieldCheck, label: 'Support', clr: '#f59e0b' });

    // Use uploadCount from userProfile for instant badges
    const uploadCount = userProfile?.uploadCount || 0;
    if (uploadCount >= 1) badges.push({ icon: Award, label: 'Contributor', clr: '#10b981' });
    if (uploadCount >= 5) badges.push({ icon: Award, label: 'Top Shared', clr: '#6366f1' });
    if (uploadCount >= 10) badges.push({ icon: Award, label: 'Elite', clr: '#f43f5e' });

    const handleConfirmDelete = async () => {
        if (!noteToDelete) return;
        const note = noteToDelete;
        const id = note.id;
        const rewardAmount = note.rewardCredits ?? config?.creditsPerUpload ?? 5;
        setNoteToDelete(null);
        closeModals();
        try {
            await deleteNoteWithReconciliation(id, note, { defaultCreditReward: rewardAmount });
            setAllNotes(p => p.filter(n => n.id !== id));
            setAlertConfig({
                isOpen: true,
                title: 'Note Deleted',
                message: `"${note.title}" has been permanently removed. ${rewardAmount} download credits were deducted from your balance.`,
                type: 'info'
            });
        } catch (err) {
            console.error('Failed to delete note:', err);
            setAlertConfig({
                isOpen: true,
                title: 'Cannot Delete Note',
                message: err?.message || 'Failed to delete note. Please try again.',
                type: 'error'
            });
        }
    };

    const handleNoteUpdate = async (e) => {
        if (e) e.preventDefault();
        if (!noteToEdit) return;
        setSavingNote(true);
        try {
            let updateData = {
                title: editNoteForm.title,
                subject: editNoteForm.subject,
                description: editNoteForm.description,
                updatedAt: new Date()
            };

            if (editNoteFile) {
                const { url, publicId, pages } = await uploadToCloudinary(editNoteFile, { expectPdf: true });
                updateData.fileURL = url;
                updateData.publicId = publicId;
                updateData.pages = pages || 1;
                updateData.verified = false;
            }

            await updateDoc(doc(db, 'notes', noteToEdit.id), updateData);
            setAllNotes(p => p.map(n => n.id === noteToEdit.id ? { ...n, ...updateData } : n));
            setNoteToEdit(null);
            setEditNoteFile(null);
            clearNoteDraft();
            closeModals();
        } catch (err) { console.error(err); }
        finally { setSavingNote(false); }
    };

    const handleToggleArchive = async (note) => {
        const newArchivedState = !note.archived;
        try {
            await updateDoc(doc(db, 'notes', note.id), { archived: newArchivedState });
            setAllNotes(p => p.map(n => n.id === note.id ? { ...n, archived: newArchivedState } : n));
            
            setAlertConfig({ 
                isOpen: true, 
                title: newArchivedState ? 'Note Archived' : 'Note Restored', 
                message: newArchivedState 
                    ? 'This note is now hidden from the public feed.' 
                    : 'This note is now visible to everyone again.', 
                type: 'success' 
            });
        } catch (err) { 
            console.error(err); 
            setAlertConfig({ isOpen: true, title: 'Action Failed', message: 'Unable to update note status.', type: 'error' });
        }
    };

    const handleConfirmLogout = async () => {
        closeModals();
        await logout();
        navigate('/login');
    };

    const handleDeleteAccount = async (password = null) => {
        try {
            await deleteUserAccount(password);
            closeModals();
            navigate('/login');
        } catch (err) {
            // Error is handled inside the modal or re-thrown
            throw err;
        }
    };

    const handleWithdrawReport = async () => {
        if (!reportToWithdraw) return;
        const reportId = reportToWithdraw.id;
        
        try {
            // Delete the report document (admin reviews strikes directly; users cannot mutate other users' reports count)
            await deleteDoc(doc(db, 'reports', reportId));
            
            // Update local UI immediately
            setUserReports(p => p.filter(r => r.id !== reportId));

            setAlertConfig({ 
                isOpen: true, 
                title: 'Report Withdrawn', 
                message: 'Your report has been successfully cancelled and removed.', 
                type: 'success' 
            });
        } catch (err) {
            console.error("Withdrawal error:", err);
            setAlertConfig({ 
                isOpen: true, 
                title: 'Action Failed', 
                message: 'Unable to delete the report. You may not have permission to modify this document.', 
                type: 'error' 
            });
        }
        finally { closeModals(); }
    };

    const handleResolveReport = async () => {
        if (!reportToResolve) return;
        const noteId = reportToResolve.noteId;
        const reportId = reportToResolve.id;
        try {
            await deleteNoteWithReconciliation(noteId, null, { defaultCreditReward: config?.creditsPerUpload || 5 });
            await deleteDoc(doc(db, 'reports', reportId));
            setAllNotes(p => p.filter(n => n.id !== noteId));
            setReportsAgainstMe(p => p.filter(r => r.id !== reportId));
            setAlertConfig({ isOpen: true, title: 'Violation Resolved', message: 'The flagged note has been deleted, credits adjusted, and the report resolved.', type: 'success' });
        } catch (err) {
            console.error(err);
            setAlertConfig({ isOpen: true, title: 'Resolution Failed', message: 'Failed to delete note. Please try again later.', type: 'error' });
        }
        finally { closeModals(); }
    };

    const handleCancelBounty = async (bounty) => {
        if (!bounty || !currentUser) return;
        if (bounty.requestedBy !== currentUser.uid) return;
        
        setLoading(true);
        try {
            const reqRef = doc(db, 'requests', bounty.id);
            const userRef = doc(db, 'users', currentUser.uid);
            let refundedAmount = Number(bounty.bountyAmount || 0);

            await runTransaction(db, async (transaction) => {
                const reqSnap = await transaction.get(reqRef);
                if (!reqSnap.exists()) {
                    throw new Error('Request no longer exists or was already cancelled.');
                }
                const reqData = reqSnap.data();
                if (reqData.fulfilled) {
                    throw new Error('Cannot cancel a request that has already been fulfilled.');
                }
                refundedAmount = Number(reqData.bountyAmount || bounty.bountyAmount || 0);
                transaction.update(userRef, {
                    credits: increment(refundedAmount),
                    lastBountyActionId: reqRef.id,
                    lastCreditAction: `bounty_refund:${reqRef.id}`
                });
                transaction.delete(reqRef);
            });
            
            setUserBounties(p => p.filter(b => b.id !== bounty.id));
            setAlertConfig({
                isOpen: true,
                title: 'Bounty Cancelled',
                message: `Successfully cancelled the bounty request and refunded +${refundedAmount} credits to your account.`,
                type: 'success'
            });
        } catch (err) {
            console.error("Error canceling bounty:", err);
            setAlertConfig({
                isOpen: true,
                title: 'Cancellation Failed',
                message: err.message || 'Failed to cancel the bounty. Please try again later.',
                type: 'error'
            });
        } finally {
            setLoading(false);
        }
    };

    const totalDownloads = userNotes.reduce((a, n) => a + (n.downloadCount || 0), 0);

    return (
        <div className="container profile-page-container">
            <SEO title="My Profile – Notes Dashboard" description="View and manage your uploaded notes, saved bookmarks, download history, and recommended content on your Noteground personal dashboard." noindex={true} />
            <div className="profile-layout">
                {/* ── Left Sidebar: Profile & Stats ── */}
                <div className="profile-sidebar">
                    {/* ── Profile Header – Compact Bento Grid Card ── */}
                    <motion.div
                        initial={{ opacity: 0, y: 16 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="soft-card"
                        style={{ padding: '1.25rem', marginBottom: '1.25rem', position: 'relative' }}
                    >
                        {/* Top corner clearly labeled Settings action */}
                        <div style={{ position: 'absolute', top: '1rem', right: '1rem', zIndex: 5 }}>
                            <button
                                type="button"
                                {...createFastTouchNavProps(navigate, '/settings', () => navigate('/settings'))}
                                title="Account Settings"
                                aria-label="Account Settings"
                                className="profile-settings-trigger"
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '5px',
                                    padding: '5px 10px',
                                    borderRadius: '999px',
                                    background: '#ffffff',
                                    border: '1px solid rgba(15, 23, 42, 0.1)',
                                    color: 'var(--text-main)',
                                    fontSize: '0.68rem',
                                    fontWeight: '600',
                                    cursor: 'pointer',
                                    boxShadow: '0 2px 6px rgba(15, 23, 42, 0.06)',
                                    touchAction: 'manipulation',
                                    transition: 'transform 0.12s ease, background-color 0.12s ease, border-color 0.12s ease'
                                }}
                            >
                                <Settings size={13} strokeWidth={2} />
                                <span>Settings</span>
                            </button>
                        </div>
                        {/* 1. Header Section */}
                        <div className="profile-header-tile" style={{ marginBottom: '1.15rem', paddingTop: '0.25rem' }}>
                            <div style={{ position: 'relative', flexShrink: 0 }}>
                                <div style={{
                                    width: '76px', height: '76px',
                                    borderRadius: '50%', background: 'var(--bg-main)',
                                    boxShadow: 'var(--shadow-dark), var(--shadow-light)',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    overflow: 'hidden', border: '1.5px solid rgba(15, 23, 42, 0.75)'
                                }}>
                                    {(userProfile?.photoURL || currentUser?.photoURL) ? (
                                        <img src={resolveAvatarSrc(userProfile?.photoURL || currentUser?.photoURL)} alt={currentUser?.displayName ? `${currentUser.displayName}'s profile picture` : "User profile picture"} style={{ width: '100%', height: '100%', objectFit: 'cover' }} loading="lazy" />
                                    ) : (
                                        <User size={36} color="var(--primary)" strokeWidth={1.6} />
                                    )}
                                </div>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setIsEditing(true);
                                        openModal('edit_profile');
                                    }}
                                    title="Edit Profile"
                                    aria-label="Edit Profile"
                                    style={{ position: 'absolute', bottom: '0', right: '0', background: 'var(--primary)', color: '#fff', borderRadius: '50%', width: '25px', height: '25px', border: '2px solid var(--bg-main)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 3px 8px rgba(15, 23, 42, 0.15)', cursor: 'pointer', transition: 'transform 0.2s' }}
                                    onMouseOver={e => e.currentTarget.style.transform = 'scale(1.08)'}
                                    onMouseOut={e => e.currentTarget.style.transform = 'scale(1)'}>
                                    <Edit3 size={11} />
                                </button>
                            </div>
                            <div style={{ flex: 1, minWidth: 0, paddingRight: '4.5rem' }}>
                                <h1 style={{ fontSize: '1.05rem', fontWeight: '650', lineHeight: 1.2, color: 'var(--text-main)', marginBottom: '4px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                    {currentUser?.displayName || 'Student'}
                                </h1>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                    <p style={{ color: 'var(--text-muted)', fontSize: '0.68rem', fontWeight: '500', display: 'flex', alignItems: 'center', gap: '5px', opacity: 0.85, margin: 0 }}>
                                        {(() => {
                                            if (!currentUser?.email) return '';
                                            const [user, domain] = currentUser.email.split('@');
                                            return `${user.substring(0, Math.min(3, user.length))}***@${domain}`;
                                        })()}
                                        <span style={{ opacity: 0.35 }}>•</span>
                                        <span style={{ display: 'flex', alignItems: 'center', gap: '3px', opacity: 0.75 }}>
                                            <Clock size={10} /> {new Date(currentUser?.metadata?.creationTime).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}
                                        </span>
                                    </p>
                                    
                                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '4px' }}>
                                        {userProfile?.college && (
                                            <span style={{ fontSize: '0.63rem', fontWeight: '550', color: 'var(--primary)', background: 'white', border: '1px solid rgba(var(--primary-rgb, 16, 185, 129), 0.12)', padding: '2px 9px', borderRadius: '100px', display: 'flex', alignItems: 'center', gap: '4px', boxShadow: '0 2px 6px rgba(15, 23, 42, 0.05)' }}>
                                                <GraduationCap size={10} /> {userProfile.college}
                                            </span>
                                        )}
                                        {userProfile?.major && (
                                            <span style={{ fontSize: '0.63rem', fontWeight: '550', color: 'var(--primary)', background: 'white', border: '1px solid rgba(var(--primary-rgb, 16, 185, 129), 0.12)', padding: '2px 9px', borderRadius: '100px', display: 'flex', alignItems: 'center', gap: '4px', boxShadow: '0 2px 6px rgba(15, 23, 42, 0.05)' }}>
                                                <BookOpenCheck size={10} /> {userProfile.major}
                                            </span>
                                        )}
                                    </div>

                                    {userProfile?.bio && (
                                        <div style={{ 
                                            marginTop: '10px', padding: '10px 14px', 
                                            background: 'white', 
                                            borderRadius: '16px', 
                                            border: '1px solid rgba(239, 239, 239, 0.92)',
                                            boxShadow: `0 2px 8px rgba(15, 23, 42, 0.05)`,
                                            position: 'relative',
                                            overflow: 'hidden'
                                        }}>
                                            <div style={{ position: 'absolute', top: '-10px', left: '-10px', opacity: 0.05 }}>
                                                <Quote size={36} color="var(--primary)" fill="currentColor" />
                                            </div>
                                            <p style={{ 
                                                fontSize: '0.73rem', 
                                                fontWeight: '450', 
                                                color: 'var(--text-main)', 
                                                opacity: 0.85, 
                                                fontStyle: 'italic', 
                                                lineHeight: 1.45, 
                                                margin: 0,
                                                position: 'relative',
                                                zIndex: 1,
                                                paddingLeft: '4px'
                                            }}>
                                                "{userProfile.bio}"
                                            </p>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* 2. Badge Row */}
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '4px' }}>
                            {badges.length > 0 ? badges.map((b, i) => (
                                <div key={i} title={b.label} style={{
                                    background: `linear-gradient(135deg, ${b.clr}, ${b.clr}dd)`,
                                    color: '#fff',
                                    padding: '4px 10px',
                                    borderRadius: '50px',
                                    fontSize: '0.56rem',
                                    fontWeight: '650',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    boxShadow: `0 2px 6px ${b.clr}33, inset 0 1px 2px rgba(255,255,255,0.28)`,
                                    textTransform: 'uppercase',
                                    letterSpacing: '0.5px',
                                    border: '1px solid rgba(255, 255, 255, 0.85)'
                                }}>
                                    <b.icon size={10} strokeWidth={2.3} /> {b.label}
                                </div>
                            )) : (
                                <div style={{ background: 'linear-gradient(135deg, #10b981, #059669)', color: '#fff', padding: '4px 10px', borderRadius: '50px', fontSize: '0.56rem', fontWeight: '650', letterSpacing: '0.5px', display: 'flex', alignItems: 'center', gap: '4px', boxShadow: '0 3px 8px rgba(16, 185, 129, 0.25), inset 0 1px 2px rgba(255,255,255,0.28)' }}>
                                    <Award size={10} strokeWidth={2.3} /> CONTRIBUTOR
                                </div>
                            )}
                        </div>

                        {/* 3. Compact Stats Bar */}
                        <div style={{ 
                            marginTop: '14px', paddingTop: '14px', 
                            borderTop: '1.5px dashed rgba(0,0,0,0.06)', 
                            display: 'flex', gap: '10px',
                            justifyContent: 'flex-start'
                        }}>
                            <motion.div 
                                whileHover={{ y: -2, scale: 1.01 }}
                                style={{ 
                                    display: 'flex', alignItems: 'center', gap: '9px', 
                                    padding: '7px 12px', borderRadius: '14px',
                                    boxShadow: 'var(--shadow-dark), var(--shadow-light)',
                                    border: '1px solid rgba(255,255,255,0.6)'
                                }}
                            >
                                <div style={{ 
                                    background: 'rgba(var(--primary-rgb, 16, 185, 129), 0.12)', 
                                    width: '28px', height: '28px',
                                    borderRadius: '50%',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    boxShadow: 'inset 2px 2px 4px rgba(0,0,0,0.05)'
                                }}>
                                    <Sparkles size={14} color="var(--primary)" strokeWidth={2} />
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1 }}>
                                    <span style={{ fontSize: '0.95rem', fontWeight: '700', color: 'var(--text-main)', letterSpacing: '-0.3px' }}>{userNotes.length}</span>
                                    <span style={{ fontSize: '0.54rem', fontWeight: '600', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.6px', marginTop: '3px', opacity: 0.75 }}>Shared</span>
                                </div>
                            </motion.div>

                            <motion.div 
                                whileHover={{ y: -2, scale: 1.01 }}
                                style={{ 
                                    display: 'flex', alignItems: 'center', gap: '9px', 
                                    padding: '7px 12px', borderRadius: '14px',
                                    boxShadow: 'var(--shadow-dark), var(--shadow-light)',
                                    border: '1px solid rgba(255,255,255,0.6)'
                                }}
                            >
                                <div style={{ 
                                    background: 'rgba(245, 158, 11, 0.12)', 
                                    width: '28px', height: '28px',
                                    borderRadius: '50%',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    boxShadow: 'inset 2px 2px 4px rgba(0,0,0,0.05)'
                                }}>
                                    <Zap size={14} color="#f59e0b" strokeWidth={2} />
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1 }}>
                                    <span style={{ fontSize: '0.95rem', fontWeight: '700', color: 'var(--text-main)', letterSpacing: '-0.3px' }}>{totalDownloads}</span>
                                    <span style={{ fontSize: '0.54rem', fontWeight: '600', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.6px', marginTop: '3px', opacity: 0.75 }}>Downloads</span>
                                </div>
                            </motion.div>
                        </div>
                    </motion.div>


                    <button
                        type="button"
                        className="soft-card profile-perf-hub-btn"
                        {...createFastTouchNavProps(navigate, '/activity', () => navigate('/activity'))}
                        style={{
                            width: '100%',
                            textAlign: 'left',
                            marginTop: '1.25rem',
                            padding: '1.2rem',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '1.15rem',
                            cursor: 'pointer',
                            touchAction: 'manipulation',
                            border: '1px solid rgba(255,255,255,0.7)',
                            boxShadow: 'var(--shadow-dark), var(--shadow-light)',
                            transition: 'transform 0.12s ease'
                        }}
                    >
                        <div style={{ 
                            background: '#1a1a1a', 
                            width: '38px', height: '38px', 
                            borderRadius: '50%', 
                            color: '#fff', 
                            display: 'flex', alignItems: 'center', justifyContent: 'center', 
                            boxShadow: 'inset 2px 2px 5px rgba(255,255,255,0.1), 0 8px 16px rgba(0,0,0,0.12)', 
                            flexShrink: 0 
                        }}>
                            <BarChart3 size={17} strokeWidth={2} />
                        </div>
                        <div style={{ flex: 1 }}>
                            <h4 style={{ fontSize: '0.82rem', fontWeight: '650', margin: 0, color: 'var(--text-main)', letterSpacing: '-0.15px' }}>Performance Hub</h4>
                            <p style={{ fontSize: '0.58rem', fontWeight: '550', color: 'var(--text-muted)', margin: '2px 0 0 0', textTransform: 'uppercase', letterSpacing: '0.6px', opacity: 0.75 }}>View Insights & Targets</p>
                        </div>
                        <div style={{ 
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            color: 'black', 
                            opacity: 0.6,
                            transition: 'transform 0.12s ease'
                        }}
                        className="arrow-btn"
                        >
                            <ArrowRight size={15} strokeWidth={2.2} />
                        </div>
                    </button>
                </div>

                {/* ── Right Content: Tabs & Notes ── */}
                <div className="profile-main">
                    {/* ── Dashboard Tabs ── */}
                    <div className="profile-tabs-wrapper">
                        <div className="profile-tabs-container">
                            {[
                                { id: 'my_notes', label: 'My Notes', icon: BookOpenCheck },
                                { id: 'saved', label: 'Saved', icon: Bookmark },
                                { id: 'history', label: 'Downloads', icon: Download },
                                { id: 'offline', label: 'Offline Library', icon: HardDrive },
                                { id: 'bounties', label: 'Bounties', icon: Target },
                                { id: 'recent', label: 'Recent', icon: Clock },
                                { id: 'recommended', label: 'Recommended', icon: Award },
                                { id: 'reports', label: 'Reports', icon: Flag }
                            ].map(t => (
                                <button 
                                    key={t.id} 
                                    onClick={() => {
                                        if (t.id === 'bounties' && window.innerWidth <= 768) {
                                            navigate('/bounties');
                                        } else {
                                            setActiveTab(t.id);
                                        }
                                    }} 
                                    className={`profile-tab-btn ${activeTab === t.id ? 'active' : 'inactive'}`}
                                >
                                    <t.icon size={14} /> {t.label}
                                </button>
                            ))}
                        </div>
                    </div>


                    <div className="notes-grid">
                        {activeTab === 'bounties' ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', width: '100%', gridColumn: '1/-1' }}>
                                <div>
                                    <h3 style={{ fontSize: '0.84rem', fontWeight: '650', marginBottom: '0.85rem', display: 'flex', alignItems: 'center', gap: '7px', color: 'var(--primary)' }}>
                                        <Target size={18} /> My Note Bounties
                                    </h3>
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1.25rem' }}>
                                        {userBounties.length > 0 ? userBounties.map(bounty => (
                                            <div key={bounty.id} className="soft-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem', position: 'relative', overflow: 'hidden' }}>
                                                {/* Card Top */}
                                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                                                    <span style={{
                                                        background: bounty.role === 'requester' ? 'rgba(99, 102, 241, 0.08)' : 'rgba(16, 185, 129, 0.08)',
                                                        color: bounty.role === 'requester' ? 'var(--primary)' : '#10b981',
                                                        fontSize: '0.62rem', fontWeight: '900', padding: '2px 8px', borderRadius: '50px',
                                                        textTransform: 'uppercase', letterSpacing: '0.5px'
                                                    }}>
                                                        {bounty.role === 'requester' ? 'Requested' : 'Fulfilled By Me'}
                                                    </span>
                                                    <span style={{
                                                        display: 'flex', alignItems: 'center', gap: '3px',
                                                        background: 'rgba(245, 158, 11, 0.1)', color: '#d97706', fontSize: '0.68rem', fontWeight: '900',
                                                        padding: '2px 8px', borderRadius: '50px'
                                                    }}>
                                                        💰 {bounty.bountyAmount} Credits
                                                    </span>
                                                </div>

                                                {/* Card Title & Desc */}
                                                <div style={{ flex: 1 }}>
                                                    <h4 style={{ fontSize: '0.85rem', fontWeight: '900', color: 'var(--text-main)', margin: '0 0 4px 0', lineHeight: 1.3 }}>
                                                        {bounty.title}
                                                    </h4>
                                                    <span style={{ fontSize: '0.55rem', background: 'var(--bg-main)', padding: '2px 8px', borderRadius: '50px', textTransform: 'uppercase', fontWeight: '900', color: 'var(--text-muted)', border: '1px solid rgba(0,0,0,0.04)' }}>
                                                        {bounty.subject}
                                                    </span>
                                                    <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', margin: '8px 0 0 0', lineHeight: 1.4, fontWeight: '700' }}>
                                                        {bounty.description}
                                                    </p>
                                                </div>

                                                {/* Card Footer */}
                                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid rgba(0,0,0,0.04)', paddingTop: '0.75rem', marginTop: '0.5rem' }}>
                                                    <span style={{ fontSize: '0.62rem', color: 'var(--text-muted)', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '3px' }}>
                                                        <Clock size={11} /> {bounty.createdAt?.toDate ? bounty.createdAt.toDate().toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : 'Just now'}
                                                    </span>
                                                    <div>
                                                        {bounty.fulfilled ? (
                                                            <button 
                                                                onClick={() => navigate(bounty.noteSlug ? `/notes/${bounty.noteSlug}` : `/note/${bounty.noteId}`)}
                                                                className="btn-pill btn-dark" 
                                                                style={{ padding: '0.35rem 0.85rem', fontSize: '0.65rem', fontWeight: '900' }}
                                                            >
                                                                View Note
                                                            </button>
                                                        ) : (
                                                            bounty.role === 'requester' ? (
                                                                <button 
                                                                    onClick={() => setBountyToCancel(bounty)}
                                                                    style={{ 
                                                                        padding: '0.35rem 0.85rem', borderRadius: '50px', 
                                                                        background: '#fee2e2', color: '#ef4444', 
                                                                        fontSize: '0.65rem', fontWeight: '900', border: 'none', cursor: 'pointer' 
                                                                    }}
                                                                >
                                                                    Cancel Bounty
                                                                </button>
                                                            ) : (
                                                                <span style={{ fontSize: '0.65rem', fontWeight: '800', color: 'var(--text-muted)' }}>Open</span>
                                                            )
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        )) : (
                                            <div style={{ gridColumn: '1/-1', textAlign: 'center', padding: '3rem 1rem', background: 'white', borderRadius: '24px', boxShadow: 'var(--shadow-dark), var(--shadow-light)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
                                                <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: '700', margin: 0 }}>
                                                    No bounties found. Need a note? Stake some credits and request it!
                                                </p>
                                                <button onClick={() => navigate('/bounties')} className="btn-pill btn-dark" style={{ alignSelf: 'center', padding: '0.6rem 1.2rem', fontSize: '0.75rem' }}>
                                                    Visit Bounties Board
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        ) : activeTab === 'offline' ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem', width: '100%', gridColumn: '1/-1' }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
                                    <div>
                                        <h3 style={{ fontSize: '0.86rem', fontWeight: '650', margin: 0, display: 'flex', alignItems: 'center', gap: '7px', color: 'var(--primary)' }}>
                                            <HardDrive size={16} /> Offline Library
                                        </h3>
                                        <p style={{ margin: '0.2rem 0 0', fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                                            {offlineLibrary.items.length} {offlineLibrary.items.length === 1 ? 'note' : 'notes'} pinned · {formatOfflineSize(offlineLibrary.totalBytes)} stored on device
                                        </p>
                                    </div>
                                    {offlineLibrary.items.length > 0 && (
                                        <button
                                            type="button"
                                            onClick={handleClearOfflineItems}
                                            className="btn-pill"
                                            style={{ fontSize: '0.72rem', padding: '0.45rem 0.85rem', color: '#dc2626', background: '#fef2f2', border: '1px solid #fecaca' }}
                                        >
                                            <Trash2 size={13} /> Clear All
                                        </button>
                                    )}
                                </div>

                                {offlineLibrary.items.length > 0 ? (
                                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '1rem' }}>
                                        {offlineLibrary.items.map((item) => (
                                            <div key={item.id} className="soft-card" style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem', justifyContent: 'space-between' }}>
                                                <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start' }}>
                                                    {item.thumbnailDataUrl ? (
                                                        <img
                                                            src={item.thumbnailDataUrl}
                                                            alt={`${item.title} cover`}
                                                            style={{ width: '56px', height: '74px', objectFit: 'cover', borderRadius: '8px', border: '1px solid rgba(0,0,0,0.08)', flexShrink: 0, background: '#fff' }}
                                                        />
                                                    ) : (
                                                        <div style={{ width: '56px', height: '74px', borderRadius: '8px', background: 'var(--bg-main)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, color: 'var(--primary)' }}>
                                                            <FileText size={22} />
                                                        </div>
                                                    )}
                                                    <div style={{ minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                                                        <span style={{ fontSize: '0.62rem', fontWeight: 800, color: 'var(--primary)', textTransform: 'uppercase' }}>
                                                            {item.subject || 'Academic Note'}
                                                        </span>
                                                        <h4 style={{ margin: 0, fontSize: '0.84rem', fontWeight: 800, color: 'var(--text-main)', lineHeight: 1.3, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                                                            {item.title}
                                                        </h4>
                                                        <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                                                            {item.pages || 1} pages · {formatOfflineSize(item.sizeBytes)}
                                                        </span>
                                                    </div>
                                                </div>

                                                <div style={{ display: 'flex', gap: '0.5rem' }}>
                                                    <button
                                                        type="button"
                                                        onClick={() => navigate(`/workspace/pdf-viewer?offlineId=${encodeURIComponent(item.id)}`)}
                                                        className="btn-pill btn-dark"
                                                        style={{ flex: 1, justifyContent: 'center', padding: '0.55rem 0.75rem', fontSize: '0.74rem' }}
                                                    >
                                                        <BookOpen size={14} /> Read Offline
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRemoveOfflineItem(item.id)}
                                                        className="btn-pill"
                                                        aria-label={`Remove ${item.title} from offline storage`}
                                                        style={{ padding: '0.55rem 0.7rem', background: 'var(--bg-main)', color: '#dc2626' }}
                                                    >
                                                        <Trash2 size={14} />
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="soft-card" style={{ padding: '3rem 1.5rem', textAlign: 'center' }}>
                                        <HardDrive size={30} color="var(--text-muted)" style={{ margin: '0 auto 0.65rem' }} />
                                        <h4 style={{ margin: '0 0 0.35rem', fontWeight: 800, fontSize: '0.92rem' }}>No offline notes saved yet</h4>
                                        <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.78rem' }}>
                                            Open any unlocked or downloaded note and tap <strong>Save for Offline Reading</strong> to access it anytime without internet.
                                        </p>
                                    </div>
                                )}
                            </div>
                        ) : activeTab === 'reports' ? (
                            <div className="profile-reports-view">
                                {(() => {
                                    const strikeCount = reportsAgainstMe.length;
                                    const safetyTone = strikeCount >= 4
                                        ? {
                                            accent: '#dc2626',
                                            accentSoft: 'rgba(220, 38, 38, 0.1)',
                                            accentBorder: 'rgba(220, 38, 38, 0.22)',
                                            badgeBg: 'linear-gradient(135deg, #fef2f2 0%, #fee2e2 100%)',
                                            badgeColor: '#b91c1c',
                                            wellBg: 'linear-gradient(135deg, #fff5f5 0%, #fef2f2 55%, #ffe4e6 100%)',
                                            dotColor: '#dc2626',
                                            label: 'Critical risk'
                                        }
                                        : strikeCount >= 1
                                            ? {
                                                accent: '#d97706',
                                                accentSoft: 'rgba(245, 158, 11, 0.12)',
                                                accentBorder: 'rgba(245, 158, 11, 0.24)',
                                                badgeBg: 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)',
                                                badgeColor: '#b45309',
                                                wellBg: 'linear-gradient(135deg, #fffbeb 0%, #fef9c3 55%, #fef3c7 100%)',
                                                dotColor: '#f59e0b',
                                                label: 'Action needed'
                                            }
                                            : {
                                                accent: '#059669',
                                                accentSoft: 'rgba(16, 185, 129, 0.11)',
                                                accentBorder: 'rgba(124, 58, 237, 0.16)',
                                                badgeBg: 'linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%)',
                                                badgeColor: '#047857',
                                                wellBg: 'linear-gradient(135deg, #f5f3ff 0%, #ede9fe 52%, #ecfdf5 100%)',
                                                dotColor: '#10b981',
                                                label: 'Good standing'
                                            };

                                    const safetyMessage = strikeCount === 0
                                        ? 'Perfect! Your account is in good standing.'
                                        : strikeCount <= 2
                                            ? 'Account Warning: Please resolve the reports to avoid restriction.'
                                            : strikeCount <= 4
                                                ? 'Caution: High risk of account suspension. Take immediate action.'
                                                : 'Critical: Account threshold reached. Restriction is imminent.';

                                    return (
                                        <>
                                            {/* Section 1: My Submitted Reports */}
                                            <section className="profile-reports-card" aria-labelledby="submitted-reports-heading">
                                                <div className="profile-reports-card-header">
                                                    <div className="profile-reports-title-group">
                                                        <span className="profile-reports-icon-badge is-violet">
                                                            <ShieldCheck size={17} strokeWidth={2.1} />
                                                        </span>
                                                        <div>
                                                            <h3 id="submitted-reports-heading" className="profile-reports-heading">
                                                                My Submitted Reports
                                                            </h3>
                                                            <p className="profile-reports-subheading">
                                                                Track moderation flags you submitted on shared notes
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <span className="profile-reports-count-pill">
                                                        {userReports.length} {userReports.length === 1 ? 'report' : 'reports'}
                                                    </span>
                                                </div>

                                                {userReports.length > 0 ? (
                                                    <div className="profile-reports-list">
                                                        {userReports.map(report => (
                                                            <article key={report.id} className="profile-report-item is-submitted">
                                                                <div className="profile-report-item-main">
                                                                    <div className="profile-report-item-top">
                                                                        <h4 className="profile-report-note-title">
                                                                            {report.noteTitle || 'Untitled Note'}
                                                                        </h4>
                                                                        <span className="profile-report-date">
                                                                            <Clock size={12} />
                                                                            {report.timestamp ? new Date(report.timestamp).toLocaleDateString() : 'Recent'}
                                                                        </span>
                                                                    </div>
                                                                    <div className="profile-report-reason-chip is-violet">
                                                                        <Flag size={12} />
                                                                        <span>Reason: {report.reason || 'Policy review'}</span>
                                                                    </div>
                                                                </div>
                                                                <div className="profile-report-actions">
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => { setReportToWithdraw(report); openModal('withdraw_report', report.id); }}
                                                                        className="profile-report-btn is-danger-outline"
                                                                    >
                                                                        <Trash2 size={13} />
                                                                        Withdraw
                                                                    </button>
                                                                </div>
                                                            </article>
                                                        ))}
                                                    </div>
                                                ) : (
                                                    <div className="profile-reports-empty-well">
                                                        <span className="profile-reports-empty-icon is-violet">
                                                            <Flag size={18} strokeWidth={2} />
                                                        </span>
                                                        <div className="profile-reports-empty-copy">
                                                            <p className="profile-reports-empty-title">No reports submitted.</p>
                                                            <p className="profile-reports-empty-desc">
                                                                Notes you flag for review will appear here with quick withdraw options.
                                                            </p>
                                                        </div>
                                                    </div>
                                                )}
                                            </section>

                                            {/* Section 2: Reports Against My Content & Account Safety */}
                                            <section className="profile-reports-card" aria-labelledby="received-reports-heading">
                                                <div className="profile-reports-card-header">
                                                    <div className="profile-reports-title-group">
                                                        <span
                                                            className="profile-reports-icon-badge"
                                                            style={{
                                                                background: strikeCount > 0 ? 'linear-gradient(135deg, #fef2f2 0%, #fee2e2 100%)' : 'linear-gradient(135deg, #f5f3ff 0%, #ede9fe 100%)',
                                                                color: strikeCount > 0 ? '#dc2626' : '#6d28d9',
                                                                borderColor: strikeCount > 0 ? 'rgba(220, 38, 38, 0.2)' : 'rgba(124, 58, 237, 0.2)'
                                                            }}
                                                        >
                                                            <AlertTriangle size={17} strokeWidth={2.1} />
                                                        </span>
                                                        <div>
                                                            <h3 id="received-reports-heading" className="profile-reports-heading">
                                                                Reports Against My Content
                                                            </h3>
                                                            <p className="profile-reports-subheading">
                                                                Keep strikes below 5 to maintain full publishing privileges
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <div
                                                        className="profile-safety-pill"
                                                        style={{
                                                            background: safetyTone.badgeBg,
                                                            color: safetyTone.badgeColor,
                                                            borderColor: safetyTone.accentBorder
                                                        }}
                                                    >
                                                        <span>Account Safety: {strikeCount} / 5</span>
                                                    </div>
                                                </div>

                                                {/* Recessed Showcase Well for 5-Strike Safety Gauge */}
                                                <div
                                                    className="profile-safety-well"
                                                    style={{
                                                        background: safetyTone.wellBg,
                                                        borderColor: safetyTone.accentBorder
                                                    }}
                                                >
                                                    <div className="profile-safety-meter-row" role="progressbar" aria-valuenow={strikeCount} aria-valuemin={0} aria-valuemax={5}>
                                                        {[1, 2, 3, 4, 5].map(step => {
                                                            const isActive = strikeCount >= step;
                                                            const isCurrent = strikeCount === step;
                                                            return (
                                                                <div key={step} className="profile-safety-segment-wrap">
                                                                    {isCurrent && (
                                                                        <span className="profile-safety-marker">
                                                                            {step}/5
                                                                        </span>
                                                                    )}
                                                                    <div
                                                                        className={`profile-safety-segment${isActive ? ' is-active' : ''}`}
                                                                        style={{
                                                                            background: isActive
                                                                                ? 'linear-gradient(90deg, #ef4444 0%, #dc2626 100%)'
                                                                                : 'rgba(124, 58, 237, 0.1)',
                                                                            boxShadow: isActive
                                                                                ? '0 3px 10px rgba(220, 38, 38, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.3)'
                                                                                : 'inset 0 1px 3px rgba(15, 23, 42, 0.08)'
                                                                        }}
                                                                    />
                                                                </div>
                                                            );
                                                        })}
                                                    </div>

                                                    <div className="profile-safety-footer">
                                                        <div className="profile-safety-status">
                                                            <span
                                                                className="profile-safety-dot"
                                                                style={{
                                                                    background: safetyTone.dotColor,
                                                                    boxShadow: `0 0 0 4px ${safetyTone.accentSoft}`
                                                                }}
                                                            />
                                                            <span className="profile-safety-message">{safetyMessage}</span>
                                                        </div>
                                                        <button
                                                            type="button"
                                                            onClick={() => navigate('/guidelines')}
                                                            className="profile-guidelines-btn"
                                                        >
                                                            <ShieldCheck size={14} />
                                                            <span>Community Guidelines</span>
                                                        </button>
                                                    </div>
                                                </div>

                                                {strikeCount > 0 ? (
                                                    <div className="profile-reports-list" style={{ marginTop: '0.95rem' }}>
                                                        {reportsAgainstMe.map(report => (
                                                            <article key={report.id} className="profile-report-item is-received">
                                                                <div className="profile-report-item-main">
                                                                    <div className="profile-report-item-top">
                                                                        <h4 className="profile-report-note-title">
                                                                            {report.noteTitle || 'Reported Note'}
                                                                        </h4>
                                                                        <span className="profile-report-date">
                                                                            <Clock size={12} />
                                                                            {report.timestamp ? new Date(report.timestamp).toLocaleDateString() : 'Recent'}
                                                                        </span>
                                                                    </div>
                                                                    <div className="profile-report-reason-chip is-danger">
                                                                        <AlertTriangle size={12} />
                                                                        <span>Report Reason: {report.reason || 'Under review'}</span>
                                                                    </div>
                                                                </div>
                                                                <div className="profile-report-actions">
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => navigate(`/note/${report.noteId}`)}
                                                                        className="profile-report-btn is-violet-outline"
                                                                    >
                                                                        <Eye size={13} />
                                                                        View Detail
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => { setReportToResolve(report); openModal('resolve_report', report.id); }}
                                                                        className="profile-report-btn is-danger-solid"
                                                                    >
                                                                        <Trash2 size={13} />
                                                                        Resolve (Delete Note)
                                                                    </button>
                                                                </div>
                                                            </article>
                                                        ))}
                                                    </div>
                                                ) : (
                                                    <div className="profile-reports-empty-well is-good" style={{ marginTop: '0.95rem' }}>
                                                        <span className="profile-reports-empty-icon is-good">
                                                            <CheckCircle size={18} strokeWidth={2} />
                                                        </span>
                                                        <div className="profile-reports-empty-copy">
                                                            <p className="profile-reports-empty-title">
                                                                No reports against your content. Great job!
                                                            </p>
                                                            <p className="profile-reports-empty-desc">
                                                                All your uploaded notes currently comply with community standards.
                                                            </p>
                                                        </div>
                                                    </div>
                                                )}
                                            </section>
                                        </>
                                    );
                                })()}
                            </div>
                        ) : (
                            <AnimatePresence mode="wait">
                                {loading ? (
                                    <>
                                        {[...Array(6)].map((_, i) => (
                                            <NoteCardSkeleton key={i} compact={true} index={i} />
                                        ))}
                                    </>
                                ) : currentNotes.length > 0 ? (
                                    <motion.div key="results-grid" style={{ display: 'contents' }}>
                                        {currentNotes.map(note => (
                                            <motion.div key={note.id} layout
                                                initial={{ opacity: 0, scale: 0.85, y: 30 }}
                                                whileInView={{ opacity: 1, scale: 1, y: 0 }}
                                                viewport={{ once: true, amount: 0.2 }}
                                                transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                                                whileHover={{ y: -8, transition: { duration: 0.2 } }}
                                                whileTap={{ scale: 0.96 }}
                                                exit={{ opacity: 0, scale: 0.9 }}
                                                onClick={() => navigate(note.slug ? `/notes/${note.slug}` : `/note/${note.id}`)}
                                                className="soft-card"
                                                style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column', position: 'relative' }}
                                            >
                                            {/* Thumbnail */}
                                            <div className="recessed-container" style={{ position: 'relative', height: '130px', margin: '0.75rem 0.75rem 0', borderRadius: '16px', padding: '0.65rem', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: note.archived ? 0.6 : 1 }}>
                                                {note.archived && (
                                                    <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(4px)', zIndex: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: '4px' }}>
                                                        <Archive size={24} color="white" />
                                                        <span style={{ color: 'white', fontSize: '0.65rem', fontWeight: '900', textTransform: 'uppercase', letterSpacing: '1px' }}>Archived</span>
                                                    </div>
                                                )}
                                                <div className="paper-depth" style={{ position: 'relative', display: 'inline-block', transform: 'rotate(-0.5deg)', borderRadius: '0', boxShadow: 'none', overflow: 'hidden', border: '0.5px solid rgba(0, 0, 0, 0.12)' }}>
                                                    <img
                                                        src={note.fileURL.replace('.pdf', '.jpg').replace('/upload/', '/upload/w_500,h_500,c_limit,pg_1,q_auto,f_auto/')}
                                                        alt={note.title}
                                                        style={{ maxWidth: '100%', maxHeight: '110px', display: 'block', objectFit: 'contain' }} loading="lazy"
                                                    />
                                                </div>
                                            </div>

                                            <div style={{ padding: '0.5rem 0.75rem 0.65rem', flex: 1, display: 'flex', flexDirection: 'column', gap: '0.28rem' }}>
                                                <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center', justifyContent: 'space-between', minWidth: 0 }}>
                                                    <span style={{
                                                        background: 'var(--primary)', color: '#fff',
                                                        padding: '0.16rem 0.5rem', borderRadius: '50px',
                                                        fontSize: '0.52rem', fontWeight: '900', letterSpacing: '0.45px',
                                                        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                                                        minWidth: 0, flexShrink: 1, display: 'inline-block'
                                                    }}>
                                                        {note.subject?.toUpperCase()}
                                                    </span>
                                                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', flexShrink: 0 }}>
                                                        <VerifiedBadge verified={Boolean(note.verified)} size={11} />
                                                        {note.personalized && (
                                                            <span style={{
                                                                background: 'var(--accent-gradient)', color: '#fff',
                                                                padding: '0.16rem 0.45rem', borderRadius: '50px',
                                                                fontSize: '0.5rem', fontWeight: '900', display: 'flex', alignItems: 'center', gap: '3px',
                                                                boxShadow: '0 2px 6px rgba(99, 102, 241, 0.3)'
                                                            }}>
                                                                <Search size={9} strokeWidth={3} /> 
                                                                <span className="hide-mobile">FOR YOU</span>
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                                <h3 style={{
                                                    fontSize: '0.8rem', fontWeight: '600', lineHeight: 1.25,
                                                    display: '-webkit-box', WebkitLineClamp: 2,
                                                    WebkitBoxOrient: 'vertical', overflow: 'hidden',
                                                    margin: 0
                                                }}>
                                                    {note.title}
                                                </h3>
                                                <div style={{ marginTop: 'auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '0.35rem', borderTop: '1px solid rgba(0,0,0,0.04)' }}>
                                                    <span style={{ fontSize: '0.62rem', color: 'var(--text-muted)', fontWeight: '500', display: 'flex', alignItems: 'center', gap: '3px' }}>
                                                        <Clock size={11} /> {note.createdAt?.toDate ? note.createdAt.toDate().toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : 'Just now'}
                                                    </span>
                                                    <div style={{ display: 'flex', gap: '0.3rem', alignItems: 'center' }}>
                                                        {note.uploadedBy !== currentUser?.uid ? (
                                                            <button onClick={e => {
                                                                e.stopPropagation();
                                                                const isUnlocked = Boolean(
                                                                    isAdminUser(currentUser) ||
                                                                    userProfile?.downloadHistory?.includes(note.id)
                                                                );
                                                                if (isUnlocked) {
                                                                    downloadFile(note.fileURL, note.title);
                                                                } else {
                                                                    navigate(note.slug ? `/notes/${note.slug}` : `/note/${note.id}`);
                                                                }
                                                            }}
                                                                style={{ 
                                                                    padding: '0.32rem 0.85rem', 
                                                                    borderRadius: '50px', 
                                                                    background: '#2d3436', 
                                                                    color: '#fff', 
                                                                    fontSize: '0.72rem', 
                                                                    fontWeight: '650',
                                                                    border: 'none',
                                                                    cursor: 'pointer',
                                                                    display: 'flex',
                                                                    alignItems: 'center',
                                                                    gap: '5px',
                                                                    boxShadow: '0 4px 12px rgba(0,0,0,0.15)'
                                                                }}>
                                                                <Download size={14} /> Get
                                                            </button>
                                                        ) : (
                                                            <>
                                                                {/* Desktop Actions */}
                                                                <div className="hide-mobile" style={{ display: 'flex', gap: '0.3rem' }}>
                                                                    <button onClick={e => { e.stopPropagation(); downloadFile(note.fileURL, note.title); }}
                                                                        style={{ padding: '0.35rem', borderRadius: '9px', boxShadow: 'inset 4px 4px 8px #d1d5d9, inset -4px -4px 8px #ffffff', color: 'var(--text-muted)', transition: 'all 0.2s' }}
                                                                        onMouseOver={e => e.currentTarget.style.boxShadow = 'var(--shadow-inset)'}
                                                                        onMouseOut={e => e.currentTarget.style.boxShadow = 'inset 4px 4px 8px #d1d5d9, inset -4px -4px 8px #ffffff'}>
                                                                        <Download size={14} />
                                                                    </button>
                                                                    <button onClick={e => {
                                                                        e.stopPropagation();
                                                                        setNoteToEdit(note);
                                                                        setEditNoteForm({ title: note.title, subject: note.subject, description: note.description || '' });
                                                                        openModal('edit_note', note.id);
                                                                    }}
                                                                        style={{ padding: '0.35rem', borderRadius: '9px', boxShadow: 'inset 4px 4px 8px #d1d5d9, inset -4px -4px 8px #ffffff', color: 'var(--primary)', transition: 'all 0.2s' }}
                                                                        onMouseOver={e => e.currentTarget.style.boxShadow = 'var(--shadow-inset)'}
                                                                        onMouseOut={e => e.currentTarget.style.boxShadow = 'inset 4px 4px 8px #d1d5d9, inset -4px -4px 8px #ffffff'}>
                                                                        <Edit3 size={14} />
                                                                    </button>
                                                                    <button onClick={e => { e.stopPropagation(); setNoteToDelete(note); openModal('delete_note'); }}
                                                                        style={{ padding: '0.35rem', borderRadius: '9px', boxShadow: 'inset 4px 4px 8px #d1d5d9, inset -4px -4px 8px #ffffff', color: '#dc2626', transition: 'all 0.2s' }}
                                                                        onMouseOver={e => e.currentTarget.style.boxShadow = 'var(--shadow-inset)'}
                                                                        onMouseOut={e => e.currentTarget.style.boxShadow = 'inset 4px 4px 8px #d1d5d9, inset -4px -4px 8px #ffffff'}>
                                                                        <Trash2 size={14} />
                                                                    </button>
                                                                    <button onClick={e => { e.stopPropagation(); handleToggleArchive(note); }}
                                                                        title={note.archived ? "Unarchive Note" : "Archive Note"}
                                                                        style={{ padding: '0.35rem', borderRadius: '9px', boxShadow: 'inset 4px 4px 8px #d1d5d9, inset -4px -4px 8px #ffffff', color: note.archived ? '#10b981' : '#636e72', transition: 'all 0.2s' }}
                                                                        onMouseOver={e => e.currentTarget.style.boxShadow = 'var(--shadow-inset)'}
                                                                        onMouseOut={e => e.currentTarget.style.boxShadow = 'inset 4px 4px 8px #d1d5d9, inset -4px -4px 8px #ffffff'}>
                                                                        <Archive size={14} />
                                                                    </button>
                                                                </div>

                                                                {/* Mobile 3-Dot Action Menu */}
                                                                <div className="show-mobile" style={{ position: 'relative' }}>
                                                                    <button 
                                                                        onClick={e => { e.stopPropagation(); setActiveMenuId(activeMenuId === note.id ? null : note.id); }}
                                                                        style={{ padding: '0.4rem', borderRadius: '9px', boxShadow: 'inset 4px 4px 8px #d1d5d9, inset -4px -4px 8px #ffffff', color: 'var(--text-muted)', background: 'none', border: 'none' }}
                                                                    >
                                                                        <MoreVertical size={16} />
                                                                    </button>
                                                                    
                                                                    <AnimatePresence>
                                                                        {activeMenuId === note.id && (
                                                                            <motion.div
                                                                                initial={{ opacity: 0, scale: 0.9, y: 10 }}
                                                                                animate={{ opacity: 1, scale: 1, y: 0 }}
                                                                                exit={{ opacity: 0, scale: 0.9, y: 10 }}
                                                                                style={{ 
                                                                                    position: 'absolute', bottom: '100%', right: 0, marginBottom: '12px',
                                                                                    background: 'white', borderRadius: '24px', padding: '8px',
                                                                                    boxShadow: '0 20px 40px rgba(0,0,0,0.12), 0 0 0 1px rgba(0,0,0,0.04)',
                                                                                    zIndex: 50, minWidth: '170px'
                                                                                }}
                                                                            >
                                                                                {[
                                                                                    { icon: Download, label: 'Get Note', color: 'var(--text-main)', onClick: () => downloadFile(note.fileURL, note.title), isPrimary: true },
                                                                                    { icon: Edit3, label: 'Edit Info', color: 'var(--text-main)', onClick: () => { setNoteToEdit(note); setEditNoteForm({ title: note.title, subject: note.subject, description: note.description || '' }); openModal('edit_note', note.id); } },
                                                                                    { icon: Archive, label: note.archived ? 'Unarchive' : 'Archive', color: 'var(--text-main)', onClick: () => handleToggleArchive(note) },
                                                                                    { icon: Trash2, label: 'Delete', color: '#dc2626', onClick: () => { setNoteToDelete(note); openModal('delete_note'); } },
                                                                                ].map((opt, i) => (
                                                                                    <button 
                                                                                        key={i} 
                                                                                        onClick={e => { e.stopPropagation(); opt.onClick(); setActiveMenuId(null); }}
                                                                                        style={{ 
                                                                                            width: '100%', padding: '0.6rem', display: 'flex', alignItems: 'center', gap: '12px',
                                                                                            background: i === 0 ? 'rgba(0,0,0,0.02)' : 'none', border: 'none', borderRadius: '18px', 
                                                                                            color: opt.color, fontSize: '0.8rem', fontWeight: '800', textAlign: 'left', cursor: 'pointer',
                                                                                            transition: 'all 0.2s', marginBottom: i < 3 ? '4px' : '0'
                                                                                        }}
                                                                                        onMouseOver={e => e.currentTarget.style.background = 'rgba(0,0,0,0.04)'}
                                                                                        onMouseOut={e => e.currentTarget.style.background = i === 0 ? 'rgba(0,0,0,0.02)' : 'none'}
                                                                                    >
                                                                                        <div style={{ 
                                                                                            width: '32px', height: '32px', borderRadius: '50%', 
                                                                                            background: opt.isPrimary ? '#2d3436' : 'var(--bg-main)',
                                                                                            color: opt.isPrimary ? '#fff' : opt.color,
                                                                                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                                                            boxShadow: opt.isPrimary 
                                                                                                ? 'inset 2px 2px 5px rgba(0,0,0,0.5), inset -2px -2px 5px rgba(255,255,255,0.05)' 
                                                                                                : 'var(--shadow-inset)',
                                                                                            flexShrink: 0
                                                                                        }}>
                                                                                            <opt.icon size={14} strokeWidth={2.5} style={{ opacity: 0.9 }} />
                                                                                        </div>
                                                                                        {opt.label}
                                                                                    </button>
                                                                                ))}
                                                                            </motion.div>
                                                                        )}
                                                                    </AnimatePresence>
                                                                </div>
                                                            </>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        </motion.div>
                                    ))}
                                    </motion.div>
                                ) : (
                                    <div style={{
                                        gridColumn: '1/-1', textAlign: 'center', padding: '2.25rem 1rem',
                                        background: 'white', borderRadius: '20px',
                                        boxShadow: 'var(--shadow-inset)'
                                    }}>
                                        <h3 style={{ fontWeight: '650', fontSize: '0.95rem', margin: 0 }}>No notes found</h3>
                                        <p style={{ color: 'var(--text-muted)', margin: '0.35rem 0 1.1rem', fontSize: '0.76rem', fontWeight: '450' }}>
                                            This section is currently empty.
                                        </p>
                                        {activeTab === 'my_notes' && (
                                            <button onClick={() => navigate('/upload')} className="btn-pill btn-dark" style={{ fontSize: '0.78rem', fontWeight: '600', padding: '0.52rem 1.25rem' }}>
                                                Upload Now
                                            </button>
                                        )}
                                    </div>
                                )}
                            </AnimatePresence>
                        )}
                    </div>
                </div>
            </div>

            <ConfirmModal
                isOpen={!!noteToDelete}
                title="Delete Note?"
                message={`Are you sure you want to permanently delete "${noteToDelete?.title}"? Note: ${noteToDelete?.rewardCredits ?? config?.creditsPerUpload ?? 5} download credits awarded for this contribution will be deducted from your account balance.`}
                confirmText="Delete Note"
                onConfirm={handleConfirmDelete}
                onCancel={closeModals}
                type="error"
            />

            <ConfirmModal
                isOpen={showLogoutModal}
                title="Log Out?"
                message="Are you sure you want to log out of your account?"
                confirmText="Log Out"
                onConfirm={handleConfirmLogout}
                onCancel={closeModals}
            />

            <ConfirmModal
                isOpen={!!reportToWithdraw}
                title="Withdraw Report?"
                message={`Are you sure you want to withdraw your report for "${reportToWithdraw?.noteTitle}"? This action cannot be undone.`}
                confirmText="Withdraw"
                onConfirm={handleWithdrawReport}
                onCancel={closeModals}
            />

            <ConfirmModal
                isOpen={!!reportToResolve}
                title="Resolve Report?"
                message={`To resolve this report, your note "${reportToResolve?.noteTitle}" will be permanently deleted. This cannot be undone.`}
                confirmText="Delete Note"
                onConfirm={handleResolveReport}
                onCancel={closeModals}
            />

            {/* ── Full-Screen Edit Note View ── */}
            <AnimatePresence>
                {noteToEdit && (
                    <motion.div
                        initial={{ opacity: 0, y: 30 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 30 }}
                        style={{
                            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                            zIndex: 10000, background: '#ffffff', overflowY: 'auto',
                            display: 'flex', flexDirection: 'column',
                            fontFamily: "'Outfit', sans-serif"
                        }}
                        className="edit-page-root"
                    >
                        <style>{`
                            @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700;800;900&display=swap');

                            /* ── NoteDetails-matching token system ── */
                            .edit-page-root {
                                --nd-bg:          #ffffff;
                                --nd-surface:     #ffffff;
                                --nd-primary:     #2d3436;
                                --nd-text:        #2d3436;
                                --nd-muted:       #636e72;
                                --nd-shadow-dark:  6px  6px 12px rgba(163,177,198,0.5),  3px  3px 6px rgba(163,177,198,0.3);
                                --nd-shadow-light: -6px -6px 12px rgba(255,255,255,0.85), -3px -3px 6px rgba(255,255,255,0.5);
                                --nd-shadow-inset: inset 4px 4px 8px rgba(163,177,198,0.4), inset -4px -4px 8px rgba(255,255,255,0.85);
                                --nd-radius-card: 22px;
                                --nd-radius-pill: 14px;
                            }

                            .edit-header {
                                position: sticky; top: 0; z-index: 100;
                                background: rgba(255,255,255,0.92);
                                backdrop-filter: blur(12px);
                                padding: 0.85rem 2rem;
                                display: flex; align-items: center; justify-content: space-between;
                                border-bottom: 1px solid rgba(163,177,198,0.15);
                            }
                            .edit-grid {
                                display: grid; grid-template-columns: 1fr 520px;
                                height: calc(100vh - 65px);
                                overflow: hidden;
                            }
                            .edit-preview-col {
                                background: var(--nd-bg);
                                display: flex; align-items: center; justify-content: center;
                                padding: 3rem; position: relative;
                                border-right: 1px solid rgba(163,177,198,0.12);
                                overflow: hidden;
                            }
                            .edit-form-col {
                                padding: 2rem; overflow-y: auto;
                                background: var(--nd-bg);
                                display: flex; flex-direction: column; gap: 1.5rem;
                            }

                            /* Matches .soft-card from index.css */
                            .neu-card {
                                background: var(--nd-surface);
                                border-radius: var(--nd-radius-card);
                                padding: 1.5rem;
                                box-shadow: var(--nd-shadow-dark), var(--nd-shadow-light);
                                border: 3px solid rgba(255,255,255,0.15);
                            }

                            .edit-section-header {
                                display: flex; align-items: center; gap: 10px;
                                font-size: 0.68rem; font-weight: 700; color: var(--nd-muted);
                                text-transform: uppercase; letter-spacing: 1.5px;
                                margin-bottom: 1.25rem;
                            }
                            .input-row {
                                display: grid; grid-template-columns: 1fr 1fr; gap: 1rem;
                                margin-bottom: 1rem;
                            }
                            .edit-field {
                                display: flex; flex-direction: column; gap: 0.45rem;
                            }
                            .edit-label {
                                font-size: 0.65rem; font-weight: 600; color: var(--nd-muted);
                                margin-left: 4px; text-transform: uppercase; letter-spacing: 0.5px;
                            }

                            /* Matches .soft-input from index.css */
                            .edit-input {
                                width: 100%; padding: 0.8rem 1.1rem;
                                border-radius: var(--nd-radius-pill);
                                background: var(--nd-surface);
                                border: none; outline: none;
                                box-shadow: var(--nd-shadow-inset);
                                font-weight: 500; font-size: 0.875rem;
                                color: var(--nd-text); transition: box-shadow 0.3s ease;
                                font-family: 'Outfit', sans-serif;
                            }
                            .edit-input:focus {
                                box-shadow: inset 6px 6px 12px rgba(163,177,198,0.6), inset -6px -6px 12px rgba(255,255,255,1);
                            }
                            .edit-input::placeholder { color: #b2bec3; }

                            /* Dropzone: recessed container matching .recessed-container */
                            .neu-dropzone {
                                border: none;
                                border-radius: 20px; padding: 1.5rem;
                                text-align: center; cursor: pointer;
                                transition: box-shadow 0.3s ease;
                                background: var(--nd-bg);
                                box-shadow: var(--nd-shadow-inset);
                                display: flex; flex-direction: column; align-items: center; gap: 8px;
                            }
                            .neu-dropzone:hover {
                                box-shadow: inset 6px 6px 12px rgba(163,177,198,0.6), inset -6px -6px 12px rgba(255,255,255,1);
                            }

                            /* Back button: same as .btn-pill */
                            .neu-btn-primary {
                                background: var(--nd-surface);
                                border: none; border-radius: var(--nd-radius-pill);
                                padding: 0.6rem 1.2rem;
                                font-weight: 700; font-size: 0.8rem;
                                color: var(--nd-text);
                                cursor: pointer; transition: all 0.2s;
                                box-shadow: none;
                                font-family: 'Outfit', sans-serif;
                                display: flex; align-items: center; gap: 6px;
                            }
                            .neu-btn-primary:hover { opacity: 0.8; background: #fafafa; }

                            /* Save button: same as .btn-pill.btn-dark */
                            .neu-btn-accent {
                                background: var(--nd-primary);
                                border: none; border-radius: 100px;
                                padding: 0.65rem 1.75rem;
                                font-weight: 700; font-size: 0.85rem; color: #fff;
                                cursor: pointer; transition: all 0.2s;
                                box-shadow: 0 4px 14px rgba(45,52,54,0.2);
                                font-family: 'Outfit', sans-serif;
                            }
                            .neu-btn-accent:hover {
                                background: #1a1f20;
                                box-shadow: 0 6px 20px rgba(45,52,54,0.3);
                            }

                            /* Matches .preview-arrow from NoteDetails */
                            .neu-arrow-btn {
                                background: #1a1a1a; border: none; border-radius: 50%;
                                width: 42px; height: 42px;
                                display: flex; align-items: center; justify-content: center;
                                cursor: pointer; transition: all 0.2s;
                                box-shadow: 0 4px 14px rgba(0,0,0,0.25);
                                color: #ffffff;
                            }
                            .neu-arrow-btn:hover { background: #000000; box-shadow: 0 6px 18px rgba(0,0,0,0.35); }
                            .neu-arrow-btn:active { transform: scale(0.93); }

                            @keyframes preview-shimmer {
                                0% { background-position: -200% 0; }
                                100% { background-position: 200% 0; }
                            }

                            .preview-skeleton {
                                background: linear-gradient(90deg, #f0f0f0 25%, #e0e0e0 50%, #f0f0f0 75%);
                                background-size: 200% 100%;
                                animation: preview-shimmer 2s infinite linear;
                                border-radius: 12px;
                            }

                                @media (max-width: 1024px) {
                                    .edit-grid { grid-template-columns: 1fr; height: auto; overflow: visible; }
                                    .edit-preview-col { padding: 1.5rem 1rem; border-right: none; border-bottom: 1px solid rgba(163,177,198,0.12); }
                                    .edit-form-col { padding: 1rem 0.4rem; }
                                    .edit-header { padding: 0.65rem 1rem; }
                                    .edit-header h2 { font-size: 0.85rem !important; }
                                    .neu-arrow-btn, .fs-nav-btn { display: none !important; }
                                }
                        `}</style>

                        <div className="edit-header">
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                <button onClick={closeModals} className="neu-btn-primary back-btn" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <ChevronLeft size={15} /> Back
                                </button>
                                <h2 style={{ fontSize: '0.9rem', fontWeight: '600', margin: 0, color: '#2d3436', letterSpacing: '-0.1px' }}>Edit Note Details</h2>
                            </div>
                            <button onClick={handleNoteUpdate} disabled={savingNote} className="neu-btn-accent save-btn">
                                {savingNote ? 'Updating...' : 'Save Changes'}
                            </button>
                        </div>

                        <div className="edit-grid">
                            <div className="edit-preview-col">
                                {editNoteFile ? (
                                    <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} style={{ textAlign: 'center' }}>
                                        <div style={{ width: '80px', height: '80px', borderRadius: '24px', background: 'rgba(16, 185, 129, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.5rem', boxShadow: '0 15px 30px rgba(16, 185, 129, 0.1)' }}>
                                            <FileText size={40} color="#10b981" />
                                        </div>
                                        <h3 style={{ fontWeight: '950', fontSize: '1.25rem', color: '#1e293b', marginBottom: '0.4rem' }}>New PDF Selected</h3>
                                        <p style={{ color: '#64748b', fontSize: '0.85rem', fontWeight: '600' }}>{editNoteFile.name}</p>
                                        <div style={{ marginTop: '1.25rem', background: '#ecfdf5', color: '#059669', padding: '0.5rem 1rem', borderRadius: '50px', fontSize: '0.75rem', fontWeight: '800', display: 'inline-block' }}>Ready to replace</div>
                                    </motion.div>
                                ) : (
                                    <div style={{ position: 'relative', maxWidth: '420px', width: '100%' }}>
                                        {/* Left Arrow */}
                                        <button
                                            onClick={() => { if (editPage > 1) { setEditDirection(-1); setEditPageLoading(true); setEditPage(p => p - 1); } }}
                                            disabled={editPage <= 1}
                                            className="neu-arrow-btn"
                                            style={{
                                                position: 'absolute', left: '-5.5rem', top: '50%', transform: 'translateY(-50%)',
                                                zIndex: 5, opacity: editPage <= 1 ? 0.3 : 1, transition: 'opacity 0.2s'
                                            }}
                                        ><ChevronLeft size={20} /></button>

                                        {/* Right Arrow */}
                                        <button
                                            onClick={() => { if (editPage < editMaxPage) { setEditDirection(1); setEditPageLoading(true); setEditPage(p => p + 1); } }}
                                            disabled={editPage >= editMaxPage}
                                            className="neu-arrow-btn"
                                            style={{
                                                position: 'absolute', right: '-5.5rem', top: '50%', transform: 'translateY(-50%)',
                                                zIndex: 5, opacity: editPage >= editMaxPage ? 0.3 : 1, transition: 'opacity 0.2s'
                                            }}
                                        ><ChevronRight size={20} /></button>

                                        {editIsDiscovering && editMaxPage === 1 ? (
                                            <div style={{ width: '100%', aspectRatio: '1/1.4', background: '#fff', borderRadius: '12px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '1rem', boxShadow: '0 20px 50px rgba(0,0,0,0.04)' }}>
                                                <Loader2 size={32} className="animate-spin" color="var(--primary)" />
                                                <span style={{ fontSize: '0.75rem', fontWeight: '900', color: '#64748b', letterSpacing: '0.5px' }}>PREVIEWING...</span>
                                            </div>
                                        ) : (
                                            <div style={{ position: 'relative', width: '100%', aspectRatio: '1/1.4' }}>
                                                {/* Stable Skeleton Overlay */}
                                                <AnimatePresence>
                                                    {editPageLoading && (
                                                        <motion.div
                                                            initial={{ opacity: 0 }}
                                                            animate={{ opacity: 1 }}
                                                            exit={{ opacity: 0 }}
                                                            className="preview-skeleton"
                                                            style={{ position: 'absolute', inset: 0, zIndex: 1, borderRadius: '4px' }}
                                                        />
                                                    )}
                                                </AnimatePresence>

                                                <AnimatePresence mode="wait">
                                                    <motion.div
                                                        key={editPage}
                                                        initial={{ opacity: 0, x: editDirection * 60 }}
                                                        animate={{ opacity: 1, x: 0 }}
                                                        exit={{ opacity: 0, x: editDirection * -60 }}
                                                        transition={{ duration: 0.3, ease: 'easeOut' }}
                                                        style={{ 
                                                            position: 'absolute', inset: 0, zIndex: 1,
                                                            borderRadius: '0', overflow: 'hidden', 
                                                            boxShadow: 'none', 
                                                            border: '1px solid rgba(0,0,0,0.05)', 
                                                            touchAction: 'pan-y', cursor: 'zoom-in',
                                                            visibility: editPageLoading ? 'hidden' : 'visible'
                                                        }}
                                                        onTouchStart={e => { e.currentTarget._touchX = e.touches[0].clientX; e.currentTarget._touchY = e.touches[0].clientY; e.currentTarget._touchTime = Date.now(); }}
                                                        onTouchEnd={e => {
                                                            const dx = e.changedTouches[0].clientX - (e.currentTarget._touchX || 0);
                                                            const dy = e.changedTouches[0].clientY - (e.currentTarget._touchY || 0);
                                                            const dt = Date.now() - (e.currentTarget._touchTime || 0);
                                                            if (Math.abs(dx) > 40) {
                                                                if (dx < 0 && editPage < editMaxPage) { setEditDirection(1); setEditPageLoading(true); setEditPage(p => p + 1); }
                                                                if (dx > 0 && editPage > 1) { setEditDirection(-1); setEditPageLoading(true); setEditPage(p => p - 1); }
                                                            } else if (dt < 250 && Math.abs(dx) < 10 && Math.abs(dy) < 10) {
                                                                setEditFullscreen(true);
                                                            }
                                                        }}
                                                        onClick={() => {
                                                            if (!('ontouchstart' in window)) setEditFullscreen(true);
                                                        }}
                                                    >
                                                        <img
                                                            src={noteToEdit.fileURL.replace('.pdf', '.jpg').replace('/upload/', `/upload/w_900,c_limit,pg_${editPage},q_auto,f_auto/`)}
                                                            alt={`${noteToEdit?.title || 'Note'} - Page ${editPage} (Edit Preview)`} 
                                                            onLoad={() => setEditPageLoading(false)}
                                                            onError={() => setEditPageLoading(false)}
                                                            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                                                            loading="lazy"
                                                        />
                                                    </motion.div>
                                                </AnimatePresence>
                                            </div>
                                        )}
                                        <div style={{ marginTop: '1rem', textAlign: 'center' }}>
                                            <span style={{ background: '#fff', padding: '0.35rem 0.85rem', borderRadius: '50px', fontSize: '0.7rem', fontWeight: '900', color: '#64748b', boxShadow: '0 4px 10px rgba(0,0,0,0.06)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                                PAGE {editPage} OF {editMaxPage} {editIsDiscovering && <Loader2 size={8} className="animate-spin" />}
                                            </span>
                                        </div>
                                    </div>
                                )}
                            </div>

                            <div className="edit-form-col">

                                {/* General Info Card */}
                                <div className="neu-card">
                                    <div className="edit-section-header"><BookOpenCheck size={15} color="#2d3436" /> General Information</div>
                                    <div className="input-row">
                                        <div className="edit-field">
                                            <label className="edit-label">Note Title</label>
                                            <input className="edit-input" value={editNoteForm.title} onChange={e => setEditNoteForm(p => ({ ...p, title: e.target.value }))} placeholder="Title" />
                                        </div>
                                        <div className="edit-field">
                                            <label className="edit-label">Subject</label>
                                            <input className="edit-input" value={editNoteForm.subject} onChange={e => setEditNoteForm(p => ({ ...p, subject: e.target.value }))} placeholder="Subject" />
                                        </div>
                                    </div>
                                    <div className="edit-field">
                                        <label className="edit-label">Description</label>
                                        <textarea className="edit-input" style={{ minHeight: '100px', resize: 'none' }} value={editNoteForm.description} onChange={e => setEditNoteForm(p => ({ ...p, description: e.target.value }))} placeholder="Add a description..." />
                                    </div>
                                </div>

                                <div className="neu-card">
                                    <div className="edit-section-header"><UploadCloud size={15} color="#2d3436" /> Document</div>
                                    <div 
                                        className="neu-dropzone" 
                                        onClick={() => document.getElementById('edit-file-input').click()}
                                        style={{
                                            border: editNoteFile ? '2px solid #10b981' : 'none',
                                            background: editNoteFile ? 'rgba(16, 185, 129, 0.02)' : 'var(--nd-bg)',
                                            transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)'
                                        }}
                                    >
                                        {editNoteFile ? (
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', textAlign: 'left', width: '100%' }}>
                                                <motion.div 
                                                    initial={{ scale: 0.8, opacity: 0 }}
                                                    animate={{ scale: 1, opacity: 1 }}
                                                    style={{ width: '56px', height: '56px', borderRadius: '18px', background: '#10b981', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 8px 20px rgba(16, 185, 129, 0.3)', flexShrink: 0 }}
                                                >
                                                    <FileText size={28} color="#fff" />
                                                </motion.div>
                                                <div style={{ flex: 1, minWidth: 0 }}>
                                                    <p style={{ fontSize: '0.95rem', fontWeight: '950', margin: '0 0 2px 0', color: '#1e293b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{editNoteFile.name}</p>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                        <span style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: '700', background: 'rgba(0,0,0,0.05)', padding: '2px 8px', borderRadius: '4px' }}>
                                                            {(editNoteFile.size / (1024 * 1024)).toFixed(2)} MB
                                                        </span>
                                                        <span style={{ fontSize: '0.72rem', color: '#10b981', fontWeight: '900', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                                            <CheckCircle size={12} /> READY
                                                        </span>
                                                    </div>
                                                </div>
                                                <button 
                                                    onClick={e => { e.stopPropagation(); setEditNoteFile(null); }} 
                                                    style={{ padding: '0.6rem', borderRadius: '14px', background: '#fff', color: '#ef4444', border: '1px solid #fee2e2', cursor: 'pointer', boxShadow: '0 4px 12px rgba(0,0,0,0.05)', transition: 'all 0.2s' }}
                                                    onMouseOver={e => e.currentTarget.style.transform = 'scale(1.1)'}
                                                    onMouseOut={e => e.currentTarget.style.transform = 'scale(1)'}
                                                >
                                                    <X size={20} strokeWidth={3} />
                                                </button>
                                            </div>
                                        ) : (
                                            <motion.div 
                                                initial={{ opacity: 0, y: 10 }}
                                                animate={{ opacity: 1, y: 0 }}
                                                style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}
                                            >
                                                <div style={{ width: '60px', height: '60px', borderRadius: '50%', background: 'var(--nd-surface)', boxShadow: 'var(--nd-shadow-dark), var(--nd-shadow-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1rem' }}>
                                                    <UploadCloud size={30} color="var(--nd-primary)" />
                                                </div>
                                                <p style={{ fontSize: '1rem', fontWeight: '950', color: '#1e293b', margin: '0 0 6px 0', letterSpacing: '-0.2px' }}>Replace PDF Document</p>
                                                <p style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: '600' }}>Drop a file here or <span style={{ color: 'var(--nd-primary)', fontWeight: '800', textDecoration: 'underline' }}>browse</span></p>
                                                <div style={{ marginTop: '0.75rem', fontSize: '0.65rem', fontWeight: '700', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '1px' }}>Maximum Size: 50MB</div>
                                            </motion.div>
                                        )}
                                        <input id="edit-file-input" type="file" accept=".pdf" style={{ display: 'none' }} onChange={e => setEditNoteFile(e.target.files[0])} />
                                    </div>
                                </div>

                                <div className="neu-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
                                    <div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#ef4444', marginBottom: '4px' }}>
                                            <AlertTriangle size={16} />
                                            <span style={{ fontWeight: '700', fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '1px' }}>Delete permanently</span>
                                        </div>
                                        <p style={{ fontSize: '0.75rem', color: '#94a3b8', fontWeight: '500', margin: 0 }}>Permanently remove this note.</p>
                                    </div>
                                    <button onClick={() => { setNoteToDelete(noteToEdit); closeModals(); }} style={{ background: '#fff1f2', border: '1px solid #fecdd3', padding: '0.65rem 1.25rem', borderRadius: '50px', fontSize: '0.75rem', fontWeight: '700', color: '#ef4444', cursor: 'pointer', whiteSpace: 'nowrap' }}>Delete Note</button>
                                </div>
                            </div>
                        </div>
                        {/* ── Fullscreen Lightbox ── */}
                        <AnimatePresence>
                            {editFullscreen && noteToEdit && (
                                <motion.div
                                    initial={{ opacity: 0 }}
                                    animate={{ opacity: 1 }}
                                    exit={{ opacity: 0 }}
                                    onClick={() => setEditFullscreen(false)}
                                    style={{
                                        position: 'fixed', inset: 0, zIndex: 99999,
                                        background: 'rgba(0,0,0,0.92)',
                                        display: 'flex', flexDirection: 'column',
                                        alignItems: 'center', justifyContent: 'center',
                                    }}
                                >
                                    <button onClick={() => setEditFullscreen(false)} style={{ position: 'absolute', top: '1rem', right: '1rem', width: '44px', height: '44px', borderRadius: '50%', background: '#1a1a1a', border: 'none', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 4px 14px rgba(0,0,0,0.4)', transition: 'background 0.2s' }}><X size={20} /></button>

                                    <button onClick={e => { e.stopPropagation(); if (editPage > 1) { setEditDirection(-1); setEditPageLoading(true); setEditPage(p => p - 1); } }} disabled={editPage <= 1} className="fs-nav-btn" style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', width: '44px', height: '44px', borderRadius: '50%', background: '#1a1a1a', border: 'none', color: '#fff', cursor: editPage <= 1 ? 'default' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: editPage <= 1 ? 0.3 : 1, transition: 'all 0.2s', boxShadow: '0 4px 14px rgba(0,0,0,0.4)' }}><ChevronLeft size={22} /></button>

                                    <button onClick={e => { e.stopPropagation(); if (editPage < editMaxPage) { setEditDirection(1); setEditPageLoading(true); setEditPage(p => p + 1); } }} disabled={editPage >= editMaxPage} className="fs-nav-btn" style={{ position: 'absolute', right: '1rem', top: '50%', transform: 'translateY(-50%)', width: '44px', height: '44px', borderRadius: '50%', background: '#1a1a1a', border: 'none', color: '#fff', cursor: editPage >= editMaxPage ? 'default' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: editPage >= editMaxPage ? 0.3 : 1, transition: 'all 0.2s', boxShadow: '0 4px 14px rgba(0,0,0,0.4)' }}><ChevronRight size={22} /></button>

                                    <motion.img
                                        key={editPage}
                                        initial={{ opacity: 0, scale: 0.97 }}
                                        animate={{ opacity: 1, scale: 1 }}
                                        onClick={e => e.stopPropagation()}
                                        src={noteToEdit.fileURL.replace('.pdf', '.jpg').replace('/upload/', `/upload/w_900,c_limit,pg_${editPage},q_auto,f_auto/`)}
                                        alt=""
                                        onTouchStart={e => { e.currentTarget._touchX = e.touches[0].clientX; }}
                                        onTouchEnd={e => {
                                            const dx = e.changedTouches[0].clientX - (e.currentTarget._touchX || 0);
                                            if (Math.abs(dx) > 40) {
                                                if (dx < 0 && editPage < editMaxPage) { setEditDirection(1); setEditPage(p => p + 1); }
                                                if (dx > 0 && editPage > 1) { setEditDirection(-1); setEditPage(p => p - 1); }
                                            }
                                        }}
                                        style={{ maxWidth: '90vw', maxHeight: '88vh', width: 'auto', height: 'auto', boxShadow: '0 30px 80px rgba(0,0,0,0.5)', touchAction: 'pan-y' }}
                                    />

                                    <div style={{ position: 'absolute', bottom: '1.5rem', left: '50%', transform: 'translateX(-50%)' }}>
                                        <span style={{ background: 'rgba(255,255,255,0.1)', backdropFilter: 'blur(10px)', color: '#fff', padding: '0.4rem 1rem', borderRadius: '50px', fontSize: '0.75rem', fontWeight: '800', border: '1px solid rgba(255,255,255,0.15)', letterSpacing: '1px' }}>
                                            PAGE {editPage} OF {editMaxPage}
                                        </span>
                                    </div>
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* ── Redesigned Edit Profile View with Avatar Picker ── */}
            {isEditing && (
                <EditProfileView
                    editForm={editForm}
                    setEditForm={setEditForm}
                    savingProfile={savingProfile}
                    uploadingPhoto={uploadingPhoto}
                    onAvatarUpload={handleAvatarChange}
                    onSave={handleProfileSave}
                    onDiscard={() => { setIsEditing(false); closeModals(); }}
                />
            )}

            <AlertModal
                isOpen={alertConfig.isOpen}
                title={alertConfig.title}
                message={alertConfig.message}
                type={alertConfig.type}
                onConfirm={() => setAlertConfig({ ...alertConfig, isOpen: false })}
            />
            <ConfirmModal
                isOpen={!!bountyToCancel}
                title="Cancel Bounty Request?"
                message={`Are you sure you want to cancel the bounty "${bountyToCancel?.title}"? You will be refunded ${bountyToCancel?.bountyAmount} credits immediately.`}
                onConfirm={() => {
                    handleCancelBounty(bountyToCancel);
                    setBountyToCancel(null);
                }}
                onCancel={() => setBountyToCancel(null)}
                confirmText="Cancel Bounty"
                cancelText="Keep Bounty"
                type="warning"
            />
            <DeleteAccountModal
                isOpen={showDeleteModal}
                onCancel={closeModals}
                onConfirm={handleDeleteAccount}
                isGoogleUser={currentUser?.providerData?.some(p => p.providerId === 'google.com')}
            />
        </div>
    );
};

/* ── Form Styles ── */
const labelStyle = { fontSize: '0.7rem', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.8px', color: 'var(--text-muted)', marginBottom: '0.4rem', display: 'block' };
const inpStyle = { width: '100%', borderRadius: '14px', paddingLeft: '1rem', fontSize: '0.9rem' };


export default Profile;

/* ── Mobile Modal Overrides ── */
const mobileModalStyles = `
.profile-perf-hub-btn:active,
.profile-settings-trigger:active {
  transform: scale(0.98);
}

@media (hover: hover) {
  .profile-perf-hub-btn:hover {
    transform: translateY(-2px);
  }
  .profile-settings-trigger:hover {
    border-color: rgba(79, 70, 229, 0.35) !important;
    background: #f8fafc !important;
  }
}

@media (max-width: 640px) {
  .profile-edit-modal {
    padding: 1.25rem !important;
  }
  .profile-edit-modal .modal-title {
    font-size: 1.15rem !important;
    margin-bottom: 1rem !important;
  }
  .profile-edit-modal label {
    font-size: 0.6rem !important;
    margin-bottom: 0.2rem !important;
  }
  .profile-edit-modal .soft-input {
    padding: 0.65rem 0.85rem !important;
    font-size: 0.8rem !important;
    border-radius: 12px !important;
  }
  .profile-edit-modal textarea {
    min-height: 60px !important;
  }
  .profile-edit-modal .modal-footer {
    gap: 0.5rem !important;
    margin-top: 0.5rem !important;
  }
  .profile-edit-modal .btn-pill {
    padding: 0.6rem !important;
    font-size: 0.75rem !important;
    border-radius: 10px !important;
  }
}

.avatar-upload-container:hover .avatar-overlay {
  opacity: 1 !important;
}

.avatar-upload-container:hover {
  transform: scale(1.05);
  box-shadow: var(--shadow-inset) !important;
}

.animate-spin {
  animation: spin 1s linear infinite;
}

.profile-reports-view {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  width: 100%;
  grid-column: 1 / -1;
}

.profile-reports-card {
  background: linear-gradient(180deg, #ffffff 0%, #faf8ff 100%);
  border: 1px solid rgba(124, 58, 237, 0.13);
  border-radius: 22px;
  padding: 1.25rem 1.35rem;
  box-shadow: 0 10px 26px -12px rgba(124, 58, 237, 0.14), inset 0 1px 0 #ffffff;
}

.profile-reports-card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.9rem;
  flex-wrap: wrap;
  margin-bottom: 1rem;
}

.profile-reports-title-group {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-width: 0;
}

.profile-reports-icon-badge {
  width: 38px;
  height: 38px;
  border-radius: 12px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  border: 1px solid rgba(124, 58, 237, 0.18);
  box-shadow: 0 4px 10px -4px rgba(124, 58, 237, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.85);
}

.profile-reports-icon-badge.is-violet {
  background: linear-gradient(135deg, #f5f3ff 0%, #ede9fe 100%);
  color: #6d28d9;
}

.profile-reports-heading {
  margin: 0;
  font-size: 0.96rem;
  font-weight: 600;
  color: #1e1b4b;
  letter-spacing: -0.01em;
}

.profile-reports-subheading {
  margin: 0.15rem 0 0;
  font-size: 0.74rem;
  font-weight: 500;
  color: #64748b;
}

.profile-reports-count-pill,
.profile-safety-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.36rem 0.8rem;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 600;
  white-space: nowrap;
  border: 1px solid rgba(124, 58, 237, 0.16);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.85), 0 3px 8px -4px rgba(15, 23, 42, 0.08);
}

.profile-reports-count-pill {
  background: linear-gradient(135deg, #f5f3ff 0%, #ede9fe 100%);
  color: #6d28d9;
}

.profile-safety-well {
  border-radius: 18px;
  padding: 1.05rem 1.15rem;
  border: 1.5px solid rgba(124, 58, 237, 0.16);
  box-shadow: inset 0 4px 10px rgba(124, 58, 237, 0.08), inset 0 -4px 10px rgba(255, 255, 255, 0.88);
}

.profile-safety-meter-row {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 0.45rem;
  align-items: center;
  margin-bottom: 0.85rem;
}

.profile-safety-segment-wrap {
  position: relative;
}

.profile-safety-segment {
  height: 9px;
  border-radius: 999px;
  transition: background 0.35s ease, box-shadow 0.35s ease;
}

.profile-safety-marker {
  position: absolute;
  top: -22px;
  left: 50%;
  transform: translateX(-50%);
  background: #dc2626;
  color: #ffffff;
  font-size: 0.62rem;
  font-weight: 600;
  padding: 2px 7px;
  border-radius: 999px;
  white-space: nowrap;
  box-shadow: 0 3px 8px rgba(220, 38, 38, 0.3);
}

.profile-safety-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.profile-safety-status {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  min-width: 0;
  flex: 1 1 220px;
}

.profile-safety-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  flex-shrink: 0;
}

.profile-safety-message {
  font-size: 0.8rem;
  font-weight: 550;
  color: #1e293b;
  line-height: 1.4;
}

.profile-guidelines-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  padding: 0.48rem 0.95rem;
  border-radius: 999px;
  border: 1px solid rgba(124, 58, 237, 0.24);
  background: linear-gradient(180deg, #ffffff 0%, #f5f3ff 100%);
  color: #6d28d9;
  font-size: 0.73rem;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  box-shadow: 0 4px 12px -4px rgba(124, 58, 237, 0.2), inset 0 1px 0 #ffffff;
  transition: transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease;
}

.profile-guidelines-btn:hover {
  transform: translateY(-1px);
  border-color: rgba(124, 58, 237, 0.4);
  box-shadow: 0 6px 14px -4px rgba(124, 58, 237, 0.28), inset 0 1px 0 #ffffff;
}

.profile-reports-list {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.profile-report-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.95rem 1.05rem;
  border-radius: 16px;
  background: #ffffff;
  border: 1px solid rgba(124, 58, 237, 0.12);
  box-shadow: 0 4px 14px -8px rgba(15, 23, 42, 0.12), inset 0 1px 0 #ffffff;
}

.profile-report-item.is-received {
  border-color: rgba(220, 38, 38, 0.18);
  background: linear-gradient(180deg, #ffffff 0%, #fffafb 100%);
}

.profile-report-item-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.profile-report-item-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.profile-report-note-title {
  margin: 0;
  font-size: 0.86rem;
  font-weight: 600;
  color: #0f172a;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 100%;
}

.profile-report-date {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  font-size: 0.71rem;
  font-weight: 500;
  color: #64748b;
  white-space: nowrap;
}

.profile-report-reason-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.38rem;
  align-self: flex-start;
  padding: 0.28rem 0.65rem;
  border-radius: 10px;
  font-size: 0.73rem;
  font-weight: 550;
  max-width: 100%;
  word-break: break-word;
}

.profile-report-reason-chip.is-violet {
  background: rgba(124, 58, 237, 0.08);
  color: #5b21b6;
}

.profile-report-reason-chip.is-danger {
  background: rgba(220, 38, 38, 0.08);
  color: #b91c1c;
}

.profile-report-actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-shrink: 0;
  flex-wrap: wrap;
}

.profile-report-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.35rem;
  padding: 0.45rem 0.85rem;
  border-radius: 999px;
  font-size: 0.73rem;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: transform 0.15s ease, box-shadow 0.15s ease, background 0.15s ease;
}

.profile-report-btn:hover {
  transform: translateY(-1px);
}

.profile-report-btn.is-violet-outline {
  background: linear-gradient(180deg, #ffffff 0%, #f5f3ff 100%);
  color: #6d28d9;
  border: 1px solid rgba(124, 58, 237, 0.22);
}

.profile-report-btn.is-danger-outline {
  background: #fef2f2;
  color: #dc2626;
  border: 1px solid rgba(220, 38, 38, 0.2);
}

.profile-report-btn.is-danger-solid {
  background: linear-gradient(135deg, #ef4444 0%, #dc2626 100%);
  color: #ffffff;
  border: none;
  box-shadow: 0 4px 12px -4px rgba(220, 38, 38, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.24);
}

.profile-reports-empty-well {
  display: flex;
  align-items: center;
  gap: 0.85rem;
  padding: 0.95rem 1.05rem;
  border-radius: 16px;
  background: linear-gradient(135deg, #f5f3ff 0%, #ede9fe 65%, #f8fafc 100%);
  border: 1px solid rgba(124, 58, 237, 0.14);
  box-shadow: inset 0 3px 8px rgba(124, 58, 237, 0.06), inset 0 -3px 8px rgba(255, 255, 255, 0.85);
}

.profile-reports-empty-well.is-good {
  background: linear-gradient(135deg, #ecfdf5 0%, #f0fdf4 65%, #f8fafc 100%);
  border-color: rgba(16, 185, 129, 0.2);
  box-shadow: inset 0 3px 8px rgba(16, 185, 129, 0.06), inset 0 -3px 8px rgba(255, 255, 255, 0.85);
}

.profile-reports-empty-icon {
  width: 36px;
  height: 36px;
  border-radius: 11px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  background: #ffffff;
  box-shadow: 0 3px 8px -3px rgba(15, 23, 42, 0.1);
}

.profile-reports-empty-icon.is-violet {
  color: #7c3aed;
}

.profile-reports-empty-icon.is-good {
  color: #059669;
}

.profile-reports-empty-copy {
  min-width: 0;
}

.profile-reports-empty-title {
  margin: 0;
  font-size: 0.83rem;
  font-weight: 600;
  color: #1e293b;
}

.profile-reports-empty-desc {
  margin: 0.12rem 0 0;
  font-size: 0.73rem;
  font-weight: 500;
  color: #64748b;
  line-height: 1.4;
}

.profile-perf-hub-btn:active,
.profile-settings-trigger:active {
  transform: scale(0.98);
}

@media (hover: hover) {
  .profile-perf-hub-btn:hover {
    transform: translateY(-2px);
  }
  .profile-settings-trigger:hover {
    border-color: rgba(79, 70, 229, 0.35) !important;
    background: #f8fafc !important;
  }
}

@media (max-width: 640px) {
  .profile-reports-card {
    padding: 1rem;
    border-radius: 18px;
  }

  .profile-safety-well {
    padding: 0.9rem;
    border-radius: 15px;
  }

  .profile-guidelines-btn {
    width: 100%;
  }

  .profile-report-item {
    flex-direction: column;
    align-items: stretch;
    gap: 0.75rem;
    padding: 0.85rem;
  }

  .profile-report-actions {
    width: 100%;
    justify-content: flex-end;
  }

  .profile-reports-empty-well {
    align-items: flex-start;
    padding: 0.85rem;
  }
}
`;

if (typeof document !== 'undefined') {
    const style = document.createElement('style');
    style.innerHTML = mobileModalStyles;
    document.head.appendChild(style);
}
